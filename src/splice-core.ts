import type { Pixels, Point } from './vision.ts'

export type Match = { a: number[]; b: number[]; inlier: boolean }
export type SpliceResult = {
  keyA: number[][]
  keyB: number[][]
  candidates: number
  matches: Match[]
  inliers: number
  homography: number[] | null
  offset: number[] | null
  size?: number[]
  failure: string
  warp?: Pixels | string
  blend?: Pixels | string
  elapsed?: number
  startup?: number
}
export type Truth = {
  BtoA: number[][]
  points: { a: number[]; b: number[]; master: number[] }[]
}

export function project(h: number[], x: number, y: number): Point {
  const scale = h[6] * x + h[7] * y + h[8]
  return { x: (h[0] * x + h[1] * y + h[2]) / scale, y: (h[3] * x + h[4] * y + h[5]) / scale }
}

export function residuals(result: SpliceResult, truth?: Truth) {
  if (!result.homography) return []
  const points = truth?.points ?? result.matches.filter(match => match.inlier)
  return points.map(({ a, b }) => {
    const to = project(result.homography!, b[0], b[1])
    return { from: { x: a[0], y: a[1] }, to, error: Math.hypot(to.x - a[0], to.y - a[1]) }
  })
}

export function median(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b)
  if (!sorted.length) return null
  return (sorted[Math.floor((sorted.length - 1) / 2)] + sorted[Math.floor(sorted.length / 2)]) / 2
}

export function bounds(h: number[], a: Pixels, b: Pixels) {
  const corners = [[0, 0], [b.width - 1, 0], [b.width - 1, b.height - 1], [0, b.height - 1]]
  const denominators = corners.map(([x, y]) => h[6] * x + h[7] * y + h[8])
  if (!denominators.every(d => d > 1e-8) && !denominators.every(d => d < -1e-8)) return null
  const mapped = corners.map(([x, y]) => project(h, x, y))
  const minX = Math.floor(Math.min(0, ...mapped.map(p => p.x)))
  const minY = Math.floor(Math.min(0, ...mapped.map(p => p.y)))
  const width = Math.ceil(Math.max(a.width - 1, ...mapped.map(p => p.x))) - minX + 1
  const height = Math.ceil(Math.max(a.height - 1, ...mapped.map(p => p.y))) - minY + 1
  const area = Math.abs(mapped.reduce((sum, p, i) => {
    const next = mapped[(i + 1) % mapped.length]
    return sum + p.x * next.y - p.y * next.x
  }, 0)) / 2
  if (!Number.isFinite(area) || width > 2600 || height > 2600 || area < .15 * b.width * b.height) return null
  return { width, height, x: -minX, y: -minY }
}
