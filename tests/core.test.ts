import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import { boxIou, nms, traceNms } from '../src/nms.ts'
import { project, median, residuals, type SpliceResult, type Truth } from '../src/splice-core.ts'
import { analyze, grayscale, image, sobelAt, type Pixels } from '../src/vision.ts'

function gray(values: number[], width: number): Pixels {
  return image(width, values.length / width, Uint8ClampedArray.from(
    values.flatMap(value => [value, value, value, 255]),
  ))
}
const values = (pixels: Pixels) => [...pixels.data].filter((_, index) => index % 4 === 0)

test('RGB weights and gamma = 1 satisfy the hand calculation', () => {
  assert.equal(grayscale(255, 0, 0), 76)
  const result = analyze('tone', gray([0, 64, 128, 255], 2), { method: 'weighted', gamma: 1 })
  assert.deepEqual(values(result.stages[2]), [0, 64, 128, 255])
})

test('3×3 mean, Gaussian and median use the actual neighborhood', () => {
  const input = gray([16, 0, 0, 0, 144, 0, 0, 0, 0], 3)
  assert.equal(values(analyze('filter', input, { filter: 'mean' }).stages[1])[4], 18)
  assert.equal(values(analyze('filter', input, { filter: 'gaussian' }).stages[1])[4], 37)
  assert.equal(values(analyze('filter', input, { filter: 'median' }).stages[1])[4], 0)
})

test('90° clockwise rotation and opening an isolated foreground point', () => {
  const result = analyze('geometry', gray([1, 2, 3, 4], 2), { angle: 90, zoom: 1, interpolation: 'nearest' })
  assert.deepEqual(values(result.stages[1]), [3, 1, 4, 2])
  const mask = analyze('threshold', gray([255,255,255,255,0,255,255,255,255], 3),
    { threshold: 128, mode: 'global', morphology: 'open' })
  assert.equal(values(mask.stages[2]).reduce((a, b) => a + b), 0)
})

test('fixed three-box IoU and threshold cases match the proposal', () => {
  const boxes = [
    { id: 'P', label: '自行车', bounds: [10, 10, 110, 110] as const, score: .92 },
    { id: 'Q', label: '自行车', bounds: [30, 10, 130, 110] as const, score: .79 },
    { id: 'R', label: '自行车', bounds: [155, 10, 235, 90] as const, score: .61 },
  ]
  assert.equal(boxIou(boxes[0], boxes[1]).iou, 2 / 3)
  assert.deepEqual(nms(boxes, .60, .50).map(box => box.id), ['P', 'R'])
  assert.deepEqual(nms(boxes, .60, .75).map(box => box.id), ['P', 'Q', 'R'])
  assert.deepEqual(nms(boxes, .80, .50).map(box => box.id), ['P'])
  assert.deepEqual(nms(boxes, .60, 2 / 3).map(box => box.id), ['P', 'Q', 'R'])
  assert.deepEqual(traceNms(boxes, .60, .50).map(({ box, reason, by }) => [box.id, reason, by?.id]),
    [['P', 'keep', undefined], ['Q', 'overlap', 'P'], ['R', 'keep', undefined]])
  assert.equal(traceNms(boxes, .80, .50)[1].reason, 'score')
})

test('Sobel separates horizontal and vertical intensity changes', () => {
  const x = gray([10, 20, 30, 10, 20, 30, 10, 20, 30], 3)
  const y = gray([30, 30, 30, 20, 20, 20, 10, 10, 10], 3)
  assert.deepEqual(sobelAt(x, { x: 1, y: 1 }), { gx: 80, gy: 0 })
  assert.deepEqual(sobelAt(y, { x: 1, y: 1 }), { gx: 0, gy: -80 })
})

test('truth transforms 12 independent points and Python replay meets the median target', () => {
  const truth: Truth = JSON.parse(readFileSync(new URL('../public/samples/synthetic-truth.json', import.meta.url), 'utf8'))
  const offline: SpliceResult = JSON.parse(readFileSync(new URL('../public/samples/synthetic-replay.json', import.meta.url), 'utf8'))
  assert.equal(truth.points.length, 12)
  for (const { a, b } of truth.points) {
    const p = project(truth.BtoA.flat(), b[0], b[1])
    assert.ok(Math.hypot(a[0] - p.x, a[1] - p.y) < 1e-8)
  }
  const errors = residuals(offline, truth).map(point => point.error)
  assert.equal(errors.length, 12)
  assert.ok(median(errors)! <= 3)
})
