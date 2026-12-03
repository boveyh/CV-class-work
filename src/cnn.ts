export type DigitModel = {
  kernels: number[][]
  convBias: number[]
  weights: number[][]
  bias: number[]
  samples: { digit: number; index: number; pixels: number[]; logits: number[] }[]
  stats: { trainCount: number; testCount: number; testCorrect: number }
}

export type Tensor = { width: number; height: number; planes: number[][] }
export type Cell = { layer: number; channel: number; index: number }
export type CnnRun = {
  layers: Tensor[]
  winners: number[][]
  logits: number[]
  probabilities: number[]
  prediction: number
}

export const layerNames = ['输入', '卷积', 'ReLU', '最大池化', '分类'] as const
export const layerCodes = ['INPUT', 'CONV', 'ReLU', 'POOL', 'CLASS'] as const
export const layerHints = [
  '输入是一张 8×8 灰度图。每个格子的数值介于 0 和 1。',
  '六个 3×3 卷积核在同一张图上滑动。每个位置用九项加权和加偏置。',
  'ReLU 保留正响应，把负值和零压到零。',
  '每个 2×2 区域只保留最大值。边长减半，通道数保持为 6。',
  '把 96 个池化值展开，用全连接层得到十个分数，再通过 Softmax 转成概率。',
] as const

const dot = (values: number[], weights: number[]) => values.reduce((sum, value, i) => sum + value * weights[i], 0)

function patchIndex(center: number, position: number) {
  const x = center % 8 + position % 3 - 1
  const y = Math.floor(center / 8) + Math.floor(position / 3) - 1
  return x >= 0 && x < 8 && y >= 0 && y < 8 ? y * 8 + x : -1
}

export function inputPatch(values: number[], index: number) {
  return Array.from({ length: 9 }, (_, i) => values[patchIndex(index, i)] ?? 0)
}

export function poolWindow(index: number) {
  const topLeft = Math.floor(index / 4) * 16 + (index % 4) * 2
  return [topLeft, topLeft + 1, topLeft + 8, topLeft + 9]
}

export function sourceCells(cell: Cell): Cell[] {
  if (cell.layer === 1) {
    return Array.from({ length: 9 }, (_, i) => patchIndex(cell.index, i))
      .filter(index => index >= 0).map(index => ({ layer: 0, channel: 0, index }))
  }
  if (cell.layer === 2) return [{ ...cell, layer: 1 }]
  if (cell.layer === 3) return poolWindow(cell.index).map(index => ({ ...cell, layer: 2, index }))
  return []
}

function tensor(width: number, height: number, ...planes: number[][]): Tensor {
  return { width, height, planes }
}

export function extent(layer: Tensor) {
  return Math.max(.00001, ...layer.planes.flatMap(plane => plane.map(Math.abs)))
}

export function forward(input: number[], model: DigitModel): CnnRun {
  const patches = input.map((_, index) => inputPatch(input, index))
  const variations = model.kernels.map((kernel, channel) => patches.map(patch => dot(patch, kernel) + model.convBias[channel]))
  const activated = variations.map(plane => plane.map(value => Math.max(0, value)))
  const winners = activated.map(plane => Array.from({ length: 16 }, (_, index) => poolWindow(index)
    .reduce((best, candidate) => plane[candidate] > plane[best] ? candidate : best)))
  const pooled = winners.map((indices, channel) => indices.map(i => activated[channel][i]))
  const features = pooled.flat()
  const logits = model.weights.map((weights, digit) => dot(features, weights) + model.bias[digit])
  const peak = Math.max(...logits)
  const exp = logits.map(value => Math.exp(value - peak))
  const sum = exp.reduce((a, b) => a + b, 0)
  const probabilities = exp.map(value => value / sum)
  return {
    layers: [tensor(8, 8, input), tensor(8, 8, ...variations), tensor(8, 8, ...activated),
      tensor(4, 4, ...pooled), tensor(10, 1, probabilities)],
    winners, logits, probabilities, prediction: logits.indexOf(peak),
  }
}

export function inputGradients(run: CnnRun, model: DigitModel, digit: number) {
  const input = Array<number>(64).fill(0)
  const pooled = run.winners.map((_, channel) => model.weights[digit].slice(channel * 16, (channel + 1) * 16))
  const activated = run.winners.map((indices, channel) => {
    const plane = Array<number>(64).fill(0)
    indices.forEach((pixel, i) => { plane[pixel] += pooled[channel][i] })
    return plane
  })
  const convolved = activated.map((plane, channel) => plane.map((value, index) =>
    run.layers[1].planes[channel][index] > 0 ? value : 0))
  convolved.forEach((plane, channel) => plane.forEach((value, index) => {
    model.kernels[channel].forEach((weight, position) => {
      const pixel = patchIndex(index, position)
      if (pixel >= 0) input[pixel] += value * weight
    })
  }))
  const output = run.logits.map((_, index) => index === digit ? 1 : 0)
  return [tensor(8, 8, input), tensor(8, 8, ...convolved), tensor(8, 8, ...activated),
    tensor(4, 4, ...pooled), tensor(10, 1, output)]
}
