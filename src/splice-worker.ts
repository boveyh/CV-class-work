import { bounds, type SpliceResult } from './splice-core.ts'
import type { CV } from './opencv-runtime.ts'
import { image, type Pixels } from './vision.ts'

type Request = { id: number; sample: string; a: Pixels; b: Pixels; ratio: number; ransac: number }
let engine: Promise<{ cv: CV }> | undefined
let initializationMs = 0

function load() {
  return engine ??= (async () => {
    const start = performance.now()
    const { waitUntilReady } = await import('./opencv-runtime.ts')
    const runtime = await waitUntilReady()
    initializationMs = performance.now() - start
    return runtime
  })()
}

function detect(cv: CV, pixels: Pixels) {
  const src = cv.matFromArray(pixels.height, pixels.width, cv.CV_8UC4, pixels.data)
  const gray = new cv.Mat()
  const descriptors = new cv.Mat()
  const keys = new cv.KeyPointVector()
  const mask = new cv.Mat()
  const orb = new cv.ORB(1800, 1.2, 8, 31, 0, 2, 0, 31, 12)
  try {
    cv.cvtColor(src, gray, cv.COLOR_RGBA2GRAY)
    orb.detectAndCompute(gray, mask, keys, descriptors)
    const points = Array.from({ length: keys.size() }, (_, i) => {
      const { pt } = keys.get(i)
      return [pt.x, pt.y]
    })
    return { points, descriptors }
  } catch (error) {
    descriptors.delete()
    throw error
  } finally {
    orb.delete()
    src.delete()
    gray.delete()
    keys.delete()
    mask.delete()
  }
}

function blend(cv: CV, a: Pixels, b: Pixels, h: number[], extent: NonNullable<ReturnType<typeof bounds>>) {
  const { x, y, width, height } = extent
  const src = cv.matFromArray(b.height, b.width, cv.CV_8UC4, b.data)
  const dst = new cv.Mat()
  const mapping = cv.matFromArray(3, 3, cv.CV_64F, [
    h[0] + x * h[6], h[1] + x * h[7], h[2] + x * h[8],
    h[3] + y * h[6], h[4] + y * h[7], h[5] + y * h[8], ...h.slice(6),
  ])
  try {
    cv.warpPerspective(src, dst, mapping, new cv.Size(width, height), cv.INTER_LINEAR, cv.BORDER_CONSTANT, new cv.Scalar(0, 0, 0, 0))
    const warp = image(width, height, new Uint8ClampedArray(dst.data))
    const combined = image(width, height, new Uint8ClampedArray(warp.data))
    for (let row = 0; row < a.height; row++) {
      for (let col = 0; col < a.width; col++) {
        const target = 4 * ((row + y) * width + col + x)
        const source = 4 * (row * a.width + col)
        const mix = combined.data[target + 3] / 510
        for (let k = 0; k < 3; k++) combined.data[target + k] = a.data[source + k] * (1 - mix) + combined.data[target + k] * mix
        combined.data[target + 3] = 255
      }
    }
    return { warp, blend: combined, offset: [x, y] }
  } finally {
    src.delete()
    dst.delete()
    mapping.delete()
  }
}

let cache: { sample: string; a: ReturnType<typeof detect>; b: ReturnType<typeof detect> } | undefined

function compute(cv: CV, request: Request): SpliceResult {
  const start = performance.now()
  if (cache?.sample !== request.sample) {
    cache?.a.descriptors.delete()
    cache?.b.descriptors.delete()
    cache = undefined
    const a = detect(cv, request.a)
    try {
      cache = { sample: request.sample, a, b: detect(cv, request.b) }
    } catch (error) {
      a.descriptors.delete()
      throw error
    }
  }
  const { a, b } = cache
  const result: SpliceResult = {
    keyA: a.points, keyB: b.points, candidates: 0, matches: [], inliers: 0,
    homography: null, offset: null, failure: '', startup: initializationMs,
  }
  const finish = (failure = '') => ({ ...result, failure, elapsed: performance.now() - start })
  if (a.descriptors.rows < 2 || b.descriptors.rows < 1) return finish('描述子不足，无法对每个特征查找两个近邻。')
  const matcher = new cv.BFMatcher(cv.NORM_HAMMING, false)
  const pairs = new cv.DMatchVectorVector()
  const matchMask = new cv.Mat()
  try {
    matcher.knnMatch(b.descriptors, a.descriptors, pairs, 2)
    for (let i = 0; i < pairs.size(); i++) {
      const pair = pairs.get(i)
      try {
        if (pair.size() < 2) continue
        result.candidates++
        const best = pair.get(0)
        if (best.distance < request.ratio * pair.get(1).distance) {
          result.matches.push({ a: a.points[best.trainIdx], b: b.points[best.queryIdx], inlier: false })
        }
      } finally {
        pair.delete()
      }
    }
    if (result.matches.length < 4) return finish('比值筛选后不足 4 条对应，无法估计单应性。')
    const from = cv.matFromArray(result.matches.length, 1, cv.CV_32FC2, result.matches.flatMap(match => match.b))
    const to = cv.matFromArray(result.matches.length, 1, cv.CV_32FC2, result.matches.flatMap(match => match.a))
    let matrix: ReturnType<CV['findHomography']> | undefined
    try {
      matrix = cv.findHomography(from, to, cv.RANSAC, request.ransac, matchMask, 2000, .995)
      const occupied = new Set<string>()
      result.matches.forEach((match, i) => {
        match.inlier = matchMask.data[i] === 1
        if (match.inlier) {
          result.inliers++
          occupied.add(match.a.map(value => Math.floor(value / 12)).join(','))
        }
      })
      if (matrix.empty() || result.inliers < 12 || result.inliers / result.matches.length < .28 || occupied.size < 8) {
        return finish('RANSAC 内点数量、比例或空间分布不足，停止拼接。')
      }
      const homography = Array.from(matrix.data64F)
      const extent = bounds(homography, request.a, request.b)
      if (!extent) return finish('投影范围或四边形异常，停止拼接。')
      Object.assign(result, blend(cv, request.a, request.b, homography, extent), { homography })
      return finish()
    } finally {
      matrix?.delete()
      from.delete()
      to.delete()
    }
  } finally {
    matcher.delete()
    pairs.delete()
    matchMask.delete()
  }
}

self.onmessage = async ({ data }: MessageEvent<Request>) => {
  try {
    const { cv } = await load()
    const result = compute(cv, data)
    const transfers = [result.warp, result.blend].flatMap(p => p && typeof p !== 'string' ? [p.data.buffer] : [])
    self.postMessage({ id: data.id, result }, { transfer: transfers })
  } catch (error) {
    self.postMessage({ id: data.id, error: String(error) })
  }
}
