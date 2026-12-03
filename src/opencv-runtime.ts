import module from '@techstark/opencv-js'

export type CV = typeof import('@techstark/opencv-js')

export async function waitUntilReady() {
  const cv = module as CV & { onRuntimeInitialized: () => void; onAbort: (reason: unknown) => void }
  if (!cv.Mat) {
    await new Promise<void>((resolve, reject) => {
      cv.onRuntimeInitialized = resolve
      cv.onAbort = reason => reject(new Error(String(reason)))
    })
  }
  if (!cv.ORB || !cv.BFMatcher || !cv.findHomography || !cv.warpPerspective) {
    throw new Error('当前构建缺少 ORB、BFMatcher 或单应性接口')
  }
  // Returning the Emscripten object directly would resolve its self-returning then() again.
  return { cv }
}
