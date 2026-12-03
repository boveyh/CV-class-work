import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { forward, inputGradients, type DigitModel } from '../src/cnn.ts'

const model: DigitModel = JSON.parse(readFileSync(new URL('../public/samples/digit-model.json', import.meta.url), 'utf8'))

test('the browser CNN matches exported PyTorch logits and layer dimensions', () => {
  for (const sample of model.samples) {
    const run = forward(sample.pixels, model)
    assert.deepEqual(run.layers.map(layer => [layer.planes.length, layer.height, layer.width]), [
      [1, 8, 8], [6, 8, 8], [6, 8, 8], [6, 4, 4], [1, 1, 10],
    ])
    assert.equal(run.prediction, sample.digit)
    assert.ok(Math.abs(run.probabilities.reduce((a, b) => a + b) - 1) < 1e-9)
    assert.ok(run.logits.every((value, i) => Math.abs(value - sample.logits[i]) < 2e-5))
  }
})

test('the input gradient of a selected logit agrees with finite differences', () => {
  const pixels = Array.from({ length: 64 }, (_, index) => ((index * 29 + 13) % 101) / 102)
  const run = forward(pixels, model)
  const digit = 3
  const gradients = inputGradients(run, model, digit)
  const epsilon = 1e-6
  assert.equal(gradients[4].planes[0][digit], 1)
  for (const index of [3, 12, 23, 29, 42, 61]) {
    const before = [...pixels], after = [...pixels]
    before[index] -= epsilon
    after[index] += epsilon
    const numeric = (forward(after, model).logits[digit] - forward(before, model).logits[digit]) / (2 * epsilon)
    assert.ok(Math.abs(numeric - gradients[0].planes[0][index]) < 1e-6)
  }
})
