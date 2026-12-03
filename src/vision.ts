export type Point = { x: number; y: number }
export type Pixels = { width: number; height: number; data: Uint8ClampedArray }
export type Lab = 'tone' | 'filter' | 'geometry' | 'threshold'
export type Parameters = Record<string, string | number>
export type Analysis = { stages: Pixels[]; elapsed: number }

export const kernels = {
  mean: [1, 1, 1, 1, 1, 1, 1, 1, 1],
  gaussian: [1, 2, 1, 2, 4, 2, 1, 2, 1],
}
export const palette = ['#F5F2EB', '#DCE5E4', '#AABFBE', '#688B8D', '#2B4E50']
const differenceColors = palette.map(color => [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16)))

export function image(width: number, height: number, data = new Uint8ClampedArray(width * height * 4)): Pixels {
  return { width, height, data }
}

export function grayscale(r: number, g: number, b: number) {
  return Math.round(.299 * r + .587 * g + .114 * b)
}

export function rgbAt(input: Pixels, x: number, y: number) {
  const i = 4 * (clamp(y, 0, input.height - 1) * input.width + clamp(x, 0, input.width - 1))
  return [input.data[i], input.data[i + 1], input.data[i + 2]]
}

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value))
export const gammaAt = (value: number, gamma: number) => Math.round(255 * (value / 255) ** gamma)

function grayPixels(input: Pixels, method: string | number = 'weighted') {
  const output = image(input.width, input.height)
  const channel = ['red', 'green', 'blue'].indexOf(String(method))
  for (let i = 0; i < input.data.length; i += 4) {
    const [r, g, b] = [input.data[i], input.data[i + 1], input.data[i + 2]]
    const value = channel >= 0 ? input.data[i + channel]
      : method === 'equal' ? Math.round((r + g + b) / 3) : grayscale(r, g, b)
    output.data[i] = output.data[i + 1] = output.data[i + 2] = value
    output.data[i + 3] = 255
  }
  return output
}

export function neighborhood(input: Pixels, point: Point) {
  return Array.from({ length: 9 }, (_, i) => {
    const [r, g, b] = rgbAt(input, point.x + i % 3 - 1, point.y + Math.floor(i / 3) - 1)
    return grayscale(r, g, b)
  })
}

export const sobelX = [-1, 0, 1, -2, 0, 2, -1, 0, 1]
export const sobelY = [-1, -2, -1, 0, 0, 0, 1, 2, 1]

export function sobelAt(gray: Pixels, point: Point) {
  const { width, height, data } = gray
  const left = Math.max(0, point.x - 1)
  const right = Math.min(width - 1, point.x + 1)
  const top = Math.max(0, point.y - 1) * width
  const mid = point.y * width
  const bottom = Math.min(height - 1, point.y + 1) * width
  const tl = data[4 * (top + left)], tc = data[4 * (top + point.x)], tr = data[4 * (top + right)]
  const ml = data[4 * (mid + left)], mr = data[4 * (mid + right)]
  const bl = data[4 * (bottom + left)], bc = data[4 * (bottom + point.x)], br = data[4 * (bottom + right)]
  return { gx: tr - tl + 2 * (mr - ml) + br - bl, gy: bl - tl + 2 * (bc - tc) + br - tr }
}

export function sobelPreview(gray: Pixels) {
  const output = image(gray.width, gray.height)
  for (let y = 0; y < gray.height; y++) {
    for (let x = 0; x < gray.width; x++) {
      const { gx, gy } = sobelAt(gray, { x, y })
      const strength = Math.min(1, Math.hypot(gx, gy) / 450)
      const i = 4 * (y * gray.width + x)
      output.data[i] = 13 + strength * 147
      output.data[i + 1] = 32 + strength * 181
      output.data[i + 2] = 24 + strength * 138
      output.data[i + 3] = 255
    }
  }
  return output
}

function convolve(input: Pixels, filter: string | number) {
  const { width, height, data } = input
  const output = image(width, height)
  const weights = filter === 'gaussian' ? kernels.gaussian : kernels.mean
  const divisor = filter === 'gaussian' ? 16 : 9
  const samples = new Uint8Array(9)
  for (let y = 0; y < height; y++) {
    const top = Math.max(0, y - 1) * width
    const bottom = Math.min(height - 1, y + 1) * width
    const middle = y * width
    for (let x = 0; x < width; x++) {
      const left = Math.max(0, x - 1)
      const right = Math.min(width - 1, x + 1)
      samples[0] = data[4 * (top + left)]
      samples[1] = data[4 * (top + x)]
      samples[2] = data[4 * (top + right)]
      samples[3] = data[4 * (middle + left)]
      samples[4] = data[4 * (middle + x)]
      samples[5] = data[4 * (middle + right)]
      samples[6] = data[4 * (bottom + left)]
      samples[7] = data[4 * (bottom + x)]
      samples[8] = data[4 * (bottom + right)]
      const value = filter === 'median' ? samples.sort()[4]
        : Math.round(samples.reduce((sum, sample, i) => sum + sample * weights[i], 0) / divisor)
      const offset = 4 * (middle + x)
      output.data[offset] = output.data[offset + 1] = output.data[offset + 2] = value
      output.data[offset + 3] = 255
    }
  }
  return output
}

export function inversePoint(input: Pick<Pixels, 'width' | 'height'>, point: Point, params: Parameters) {
  const angle = Number(params.angle) * Math.PI / 180
  const zoom = Number(params.zoom)
  const cx = (input.width - 1) / 2
  const cy = (input.height - 1) / 2
  const x = (point.x - cx) / zoom
  const y = (point.y - cy) / zoom
  return { x: cx + x * Math.cos(angle) + y * Math.sin(angle), y: cy - x * Math.sin(angle) + y * Math.cos(angle) }
}

export function sampleWeights(point: Point, nearest: boolean) {
  if (nearest) return [{ x: Math.round(point.x), y: Math.round(point.y), weight: 1 }]
  const x = Math.floor(point.x)
  const y = Math.floor(point.y)
  const u = point.x - x
  const v = point.y - y
  return [
    { x, y, weight: (1 - u) * (1 - v) },
    { x: x + 1, y, weight: u * (1 - v) },
    { x, y: y + 1, weight: (1 - u) * v },
    { x: x + 1, y: y + 1, weight: u * v },
  ]
}

function transform(input: Pixels, params: Parameters) {
  const { width, height, data } = input
  const output = image(width, height)
  const nearest = params.interpolation === 'nearest'
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const offset = 4 * (y * width + x)
      const weights = sampleWeights(inversePoint(input, { x, y }, params), nearest)
      for (let channel = 0; channel < 3; channel++) {
        output.data[offset + channel] = Math.round(weights.reduce((sum, p) => {
          const inside = p.x >= 0 && p.x < width && p.y >= 0 && p.y < height
          return sum + p.weight * (inside ? data[4 * (p.y * width + p.x) + channel] : 24)
        }, 0))
      }
      output.data[offset + 3] = 255
    }
  }
  return output
}

function threshold(input: Pixels, params: Parameters) {
  const { width, height, data } = input
  const output = image(width, height)
  const stride = width + 1
  const integral = new Float64Array(stride * (height + 1))
  if (params.mode === 'local') {
    for (let y = 1; y <= height; y++) {
      let sum = 0
      for (let x = 1; x <= width; x++) {
        sum += data[4 * ((y - 1) * width + x - 1)]
        integral[y * stride + x] = sum + integral[(y - 1) * stride + x]
      }
    }
  }
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let limit = Number(params.threshold)
      if (params.mode === 'local') {
        const [l, r] = [Math.max(0, x - 10), Math.min(width, x + 11)]
        const [t, b] = [Math.max(0, y - 10), Math.min(height, y + 11)]
        const total = integral[b * stride + r] - integral[t * stride + r]
          - integral[b * stride + l] + integral[t * stride + l]
        limit = total / ((r - l) * (b - t)) - 8
      }
      const i = 4 * (y * width + x)
      output.data[i] = output.data[i + 1] = output.data[i + 2] = data[i] < limit ? 255 : 0
      output.data[i + 3] = 255
    }
  }
  return output
}

function morphology(input: Pixels, dilate: boolean) {
  const { width, height, data } = input
  const output = image(width, height)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let value = dilate ? 0 : 255
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx, ny = y + dy
          const sample = nx >= 0 && nx < width && ny >= 0 && ny < height ? data[4 * (ny * width + nx)] : 0
          value = dilate ? Math.max(value, sample) : Math.min(value, sample)
        }
      }
      const i = 4 * (y * width + x)
      output.data[i] = output.data[i + 1] = output.data[i + 2] = value
      output.data[i + 3] = 255
    }
  }
  return output
}

export function analyze(lab: Lab, input: Pixels, params: Parameters): Analysis {
  const start = performance.now()
  let stages: Pixels[]
  if (lab === 'tone') {
    const gray = grayPixels(input, params.method)
    const gamma = image(input.width, input.height)
    const lut = Array.from({ length: 256 }, (_, i) => gammaAt(i, Number(params.gamma)))
    for (let i = 0; i < gray.data.length; i += 4) {
      gamma.data[i] = gamma.data[i + 1] = gamma.data[i + 2] = lut[gray.data[i]]
      gamma.data[i + 3] = 255
    }
    stages = [input, gray, gamma]
  } else if (lab === 'filter') {
    const gray = grayPixels(input)
    stages = [gray, convolve(gray, params.filter)]
  } else if (lab === 'geometry') {
    stages = [input, transform(input, params)]
  } else {
    const gray = grayPixels(input)
    const mask = threshold(gray, params)
    const operation = params.morphology
    const result = operation === 'open' ? morphology(morphology(mask, false), true)
      : operation === 'erode' || operation === 'dilate' ? morphology(mask, operation === 'dilate') : mask
    stages = [gray, mask, result]
  }
  return { stages, elapsed: performance.now() - start }
}

export function histogram(pixels: Pixels) {
  const bins = Array<number>(256).fill(0)
  for (let i = 0; i < pixels.data.length; i += 4) {
    bins[grayscale(pixels.data[i], pixels.data[i + 1], pixels.data[i + 2])]++
  }
  return bins
}

export function difference(a: Pixels, b: Pixels) {
  const pixels = image(a.width, a.height)
  let count = 0, total = 0, max = 0
  for (let i = 0; i < a.data.length; i += 4) {
    const delta = Math.abs(a.data[i] - b.data[i])
    const color = differenceColors[delta === 0 ? 0 : delta < 16 ? 1 : delta < 32 ? 2 : delta < 64 ? 3 : 4]
    pixels.data[i] = color[0]
    pixels.data[i + 1] = color[1]
    pixels.data[i + 2] = color[2]
    pixels.data[i + 3] = 255
    if (delta) count++
    total += delta
    max = Math.max(max, delta)
  }
  return { pixels, count, max, mean: total / (a.width * a.height) }
}
