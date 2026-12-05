import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { CnnScene, tensorColor } from './cnn-scene.tsx'
import { extent, forward, inputGradients, inputPatch, layerHints, layerNames, poolWindow, sourceCells,
  type Cell, type CnnRun, type DigitModel, type Tensor } from './cnn.ts'
import { format, sampleJson } from './ui.tsx'
import './cnn.css'

const brushSize = 19
const padSize = 160
const blank = () => Array<number>(64).fill(0)
const probability = (value: number) => value > .999 ? '>99.9%' : value > 0 && value < .001 ? '<0.1%' : format(value * 100, 1) + '%'

function sampleDrawing(canvas: HTMLCanvasElement) {
  const data = canvas.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, padSize, padSize).data
  let left = padSize, top = padSize, right = -1, bottom = -1
  for (let y = 0; y < padSize; y++) for (let x = 0; x < padSize; x++) {
    if (data[(y * padSize + x) * 4 + 3] < 35) continue
    left = Math.min(left, x); right = Math.max(right, x)
    top = Math.min(top, y); bottom = Math.max(bottom, y)
  }
  if (right < 0) return blank()
  const width = right - left + 1, height = bottom - top + 1
  const tile = document.createElement('canvas')
  tile.width = tile.height = 32
  const ctx = tile.getContext('2d', { willReadFrequently: true })!
  const scale = 29 / Math.max(width, height)
  const w = width * scale, h = height * scale
  ctx.drawImage(canvas, left, top, width, height, (32 - w) / 2, (32 - h) / 2, w, h)
  const pixels = ctx.getImageData(0, 0, 32, 32).data
  return Array.from({ length: 64 }, (_, i) => {
    let alpha = 0
    const ox = i % 8 * 4, oy = Math.floor(i / 8) * 4
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) alpha += pixels[((oy + y) * 32 + ox + x) * 4 + 3]
    return alpha / (16 * 255)
  })
}

function DigitEntry({ source, onDraw }: { source: number[]; onDraw: (pixels: number[]) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const previous = useRef<{ x: number; y: number; id: number } | undefined>(undefined)
  const drawn = useRef(false)
  useEffect(() => {
    const ctx = canvas.current!.getContext('2d', { willReadFrequently: true })!
    ctx.clearRect(0, 0, padSize, padSize)
    source.forEach((value, index) => {
      ctx.fillStyle = 'rgba(255,255,255,' + value + ')'
      ctx.fillRect(index % 8 * 20, Math.floor(index / 8) * 20, 20, 20)
    })
    drawn.current = false
  }, [source])
  const coordinates = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const rect = event.currentTarget.getBoundingClientRect()
    return { x: (event.clientX - rect.left) * padSize / rect.width, y: (event.clientY - rect.top) * padSize / rect.height }
  }
  const draw = (event: ReactPointerEvent<HTMLCanvasElement>, start: boolean) => {
    const from = previous.current
    if (!start && from?.id !== event.pointerId) return
    const ctx = event.currentTarget.getContext('2d', { willReadFrequently: true })!
    if (start && !drawn.current) {
      ctx.clearRect(0, 0, padSize, padSize)
      drawn.current = true
    }
    const point = coordinates(event)
    if (start) event.currentTarget.setPointerCapture(event.pointerId)
    ctx.fillStyle = ctx.strokeStyle = '#ffffff'
    ctx.lineWidth = brushSize
    ctx.lineCap = 'round'
    ctx.beginPath()
    if (start || !from) {
      ctx.arc(point.x, point.y, brushSize / 2, 0, Math.PI * 2)
      ctx.fill()
    } else {
      ctx.moveTo(from.x, from.y)
      ctx.lineTo(point.x, point.y)
      ctx.stroke()
    }
    previous.current = { ...point, id: event.pointerId }
  }
  const finish = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (previous.current?.id !== event.pointerId) return
    previous.current = undefined
    onDraw(sampleDrawing(event.currentTarget))
  }
  return <canvas className="digit-pad" ref={canvas} width={padSize} height={padSize}
    aria-label="可手写数字的画布" onPointerDown={event => {
      if (event.isPrimary && event.button === 0) draw(event, true)
    }} onPointerMove={event => draw(event, false)} onPointerUp={finish} onPointerCancel={finish} />
}

function CellExplanation({ cell, run, model, backward, digit }: {
  cell: Cell; run: CnnRun; model: DigitModel; backward: boolean; digit: number
}) {
  const { layer, channel, index } = cell
  if (backward) return <p>当前值是数字 {digit} 的分类分数对这个格子的导数。暖色表示增加该格会降低分数，绿色表示会提高分数。</p>
  if (layer === 0) return <p>这个数值是归一化像素亮度。越接近 1，画布中对应笔画越亮。</p>
  if (layer === 1) {
    const input = inputPatch(run.layers[0].planes[0], index)
    const coefficients = model.kernels[channel]
    return <>
      <p>取以该位置为中心的 3×3 像素。越界位置以零填充，逐项乘核系数，再加偏置。</p>
      <div className="cell-products" aria-label="九项卷积乘积">
        {input.map((value, i) => <span key={i}>{format(value, 2)} × {format(coefficients[i], 2)}</span>)}
      </div>
      <p className="mono">偏置 {format(model.convBias[channel], 3)} · 输出 {format(run.layers[layer].planes[channel][index], 3)}</p>
    </>
  }
  if (layer === 2) return <p className="mono">max(0, {format(run.layers[1].planes[channel][index], 3)}) = {format(run.layers[2].planes[channel][index], 3)}</p>
  if (layer === 3) {
    const values = poolWindow(index).map(i => run.layers[2].planes[channel][i])
    return <p className="mono">max({values.map(value => format(value, 2)).join(', ')}) = {format(Math.max(...values), 2)}</p>
  }
  return <p className="mono">数字 {index} · 分数 {format(run.logits[index], 3)} · Softmax {probability(run.probabilities[index])}</p>
}

function TensorInspector({ layers, cell, run, model, backward, digit, onPick }: {
  layers: Tensor[]; cell: Cell; run: CnnRun; model: DigitModel; backward: boolean; digit: number; onPick: (cell: Cell) => void
}) {
  const layer = layers[cell.layer]
  const plane = layer.planes[cell.channel]
  const max = extent(layer)
  return <section className="cnn-card tensor-inspector">
    <div className="cnn-card-heading"><h2>{layerNames[cell.layer]}层格子</h2><span className="mono">{layer.planes.length}×{layer.height}×{layer.width}</span></div>
    <div className="tensor-layout">
      <div>
        {layer.planes.length > 1 && <label className="control"><span>特征图通道</span>
          <select value={cell.channel} onChange={event => onPick({ ...cell, channel: Number(event.target.value) })}>
            {layer.planes.map((_, i) => <option key={i} value={i}>通道 {i + 1}</option>)}
          </select>
        </label>}
        <div className={`tensor-grid${plane.length === 10 ? ' output-grid' : ''}`} style={{ '--columns': layer.width } as React.CSSProperties}>
          {plane.map((value, index) => {
            const label = cell.layer === 4 ? '分类 ' + index : '第 ' + (Math.floor(index / layer.width) + 1)
              + ' 行第 ' + (index % layer.width + 1) + ' 列'
            return <button key={index} aria-pressed={cell.index === index} aria-label={label + '，数值 ' + format(value, 3)}
              title={label + ' · ' + format(value, 3)} style={{
                '--cell': '#' + tensorColor(value, max, !backward && cell.layer === 0).getHexString(),
              } as React.CSSProperties} onClick={() => onPick({ ...cell, index })}>{cell.layer === 4 ? index : ''}</button>
          })}
        </div>
      </div>
      <div className="cell-explanation" aria-live="polite">
        <h3>{cell.layer === 4 ? '数字 ' + cell.index : (cell.index % layer.width + 1) + ' 列 · ' + (Math.floor(cell.index / layer.width) + 1) + ' 行'}</h3>
        <div className="cell-value mono">{format(plane[cell.index], 4)}</div>
        <CellExplanation cell={cell} run={run} model={model} backward={backward} digit={digit} />
      </div>
    </div>
  </section>
}

function CnnWorkspace({ model, initialLayer }: { model: DigitModel; initialLayer: number }) {
  const [source, setSource] = useState(() => model.samples[3].pixels)
  const [pixels, setPixels] = useState(source)
  const [cell, setCell] = useState<Cell>({ layer: initialLayer, channel: 0, index: initialLayer === 4 ? 3 : initialLayer === 3 ? 6 : 28 })
  const [backward, setBackward] = useState(false)
  const [target, setTarget] = useState<number>()
  const [playing, setPlaying] = useState(false)
  const run = useMemo(() => forward(pixels, model), [pixels, model])
  const digit = target ?? run.prediction
  const layers = useMemo(() => backward ? inputGradients(run, model, digit) : run.layers, [backward, run, model, digit])
  const sources = useMemo(() => backward ? [] : sourceCells(cell), [cell, backward])
  const hasInk = pixels.some(value => value > .01)
  const setInput = (next: number[]) => {
    setPixels(next); setTarget(undefined); setPlaying(false)
  }
  const selectLayer = (layer: number) => {
    const span = layers[layer]
    const index = layer === 4 ? digit : Math.floor((span.height - 1) / 2) * span.width + Math.floor(span.width / 2)
    setCell({ layer, channel: 0, index })
  }
  const changeDirection = (next: boolean) => {
    setPlaying(false)
    setBackward(next)
    selectLayer(next ? 4 : 0)
  }
  useEffect(() => {
    if (!playing) return
    const timeout = window.setTimeout(() => {
      const next = cell.layer + (backward ? -1 : 1)
      if (next < 0 || next > 4) { setPlaying(false); return }
      const span = layers[next]
      const index = next === 4 ? digit : Math.floor((span.height - 1) / 2) * span.width + Math.floor(span.width / 2)
      setCell({ layer: next, channel: 0, index })
    }, 880)
    return () => window.clearTimeout(timeout)
  }, [backward, cell.layer, digit, layers, playing])
  return <>
    <div className="cnn-workbench">
      <aside className="cnn-card cnn-input">
        <h2>手写输入</h2>
        <DigitEntry source={source} onDraw={setInput} />
        <p>画一个数字，也可以载入真实手写样例。</p>
        <div className="digit-actions">
          <label><span className="sr-only">手写数字示例</span><select value={model.samples.find(sample => sample.pixels === pixels)?.digit ?? ''}
            onChange={event => {
              const next = model.samples[Number(event.target.value)]?.pixels
              if (next) { setSource([...next]); setInput(next) }
            }}>
            <option value="" disabled>选择示例</option>
            {model.samples.map(sample => <option key={sample.digit} value={sample.digit}>示例 {sample.digit}</option>)}
          </select></label>
          <button onClick={() => { const next = blank(); setSource(next); setInput(next) }}>清空</button>
        </div>
        <h3>分类结果</h3>
        <div className="digit-result" role="status">
          {hasInk ? <><b>{run.prediction}</b><span>概率 {probability(run.probabilities[run.prediction])}</span></> : '等待输入'}
        </div>
        {hasInk && <div className="prob-bars" aria-label="十个数字的分类概率">
          {run.probabilities.map((value, i) => <div key={i}>
            <span>{i}</span><meter min={0} max={1} value={value} aria-label={'分类 ' + i + ' 的概率'} />
            <span>{probability(value)}</span>
          </div>)}
        </div>}
      </aside>
      <div className="cnn-card cnn-stage">
        <div className="cnn-card-heading cnn-stage-heading">
          <h2>网络 3D 视图</h2>
          <div className="cnn-commands">
            <div className="actions" role="group" aria-label="数据展示方向">
              <button aria-pressed={!backward} onClick={() => changeDirection(false)}>前向激活</button>
              <button aria-pressed={backward} onClick={() => changeDirection(true)}>反向梯度</button>
            </div>
            {backward && <label>目标数字 <select aria-label="梯度目标数字" value={digit} onChange={event => {
              const next = Number(event.target.value)
              setTarget(next)
              if (cell.layer === 4) setCell({ ...cell, index: next })
            }}>{model.samples.map(item => <option key={item.digit}>{item.digit}</option>)}</select></label>}
            <div className="actions" role="group" aria-label="传播播放">
              <button disabled={cell.layer === 0} onClick={() => { setPlaying(false); selectLayer(cell.layer - 1) }}>上一层</button>
              <button className="primary" onClick={() => {
                if (playing) { setPlaying(false); return }
                if (backward ? cell.layer === 0 : cell.layer === 4) selectLayer(backward ? 4 : 0)
                setPlaying(true)
              }}>{playing ? '暂停传播' : '播放传播'}</button>
              <button disabled={cell.layer === 4} onClick={() => { setPlaying(false); selectLayer(cell.layer + 1) }}>下一层</button>
            </div>
          </div>
        </div>
        <CnnScene layers={layers} cell={cell} backward={backward} sources={sources}
          onPick={next => { setPlaying(false); setCell(next) }} />
        {sources.length > 0 && <p className="cnn-source-note">
          <strong>绿框：来自{layerNames[sources[0].layer]}层的 {sources.length} 个格子</strong>
          <span>橙框：当前选中的输出</span>
        </p>}
        <div className="cnn-flow">
          <div className="tensor-legend">
            <span><i />负值</span><span><i />零</span><span><i />正值</span>
            <small>{backward ? '显示梯度，各层分别按幅值着色。' : '输入层为灰度，其余各层按数值着色。'}</small>
          </div>
          <div className="cnn-stage-steps" aria-label="网络层次">
            {layerNames.map((name, i) => <button key={name} aria-current={cell.layer === i ? 'step' : undefined}
              onClick={() => { setPlaying(false); selectLayer(i) }}><span className="mono">{i + 1}</span>{name}</button>)}
          </div>
          <p className="cnn-hint">{backward
            ? '橙色标记从输出走向输入。网格显示所选数字的分类分数对每层的梯度，模型参数固定。'
            : layerHints[cell.layer]}</p>
        </div>
      </div>
    </div>
    <TensorInspector layers={layers} cell={cell} run={run} model={model} backward={backward} digit={digit}
      onPick={next => { setPlaying(false); setCell(next) }} />
    <details className="cnn-card model-notes"><summary>模型和样例来源</summary>
      <p>这是使用 UCI 手写数字数据训练的小型 CNN。官方训练集 {model.stats.trainCount} 张，官方测试集 {model.stats.testCount} 张，识别正确 {model.stats.testCorrect} 张（{format(model.stats.testCorrect / model.stats.testCount * 100, 1)}%）。自由手写的预处理和原始数据不同，结果可能偏离。</p>
      <p>浏览器据本地权重计算各层。反向模式计算固定网络的分类分数梯度，用于观察哪些像素影响预测。</p>
      <a href="https://doi.org/10.24432/C50P49">UCI Optical Recognition of Handwritten Digits</a>
    </details>
  </>
}

export function CnnLab({ requestedLayer }: { requestedLayer?: string | null }) {
  const [model, setModel] = useState<DigitModel>()
  const [error, setError] = useState(false)
  const requested = Number(requestedLayer)
  const initialLayer = Number.isInteger(requested) && requested >= 0 && requested <= 4 ? requested : 0
  useEffect(() => {
    let current = true
    sampleJson<DigitModel>('digit-model.json').then(data => { if (current) setModel(data) })
      .catch(() => { if (current) setError(true) })
    return () => { current = false }
  }, [])
  return <main className="shell lab-page cnn-page">
    <header className="lab-heading">
      <a className="back-link" href="#/paths">学习路线 / 图像分类</a>
      <h1>CNN 三维网格实验</h1>
      <p>输入一个手写数字，旋转网格查看卷积、激活、池化和分类。点选某格，可核对它的具体数值与计算来源。</p>
    </header>
    {error ? <p className="error" role="alert">无法载入本地模型，请刷新页面重试。</p>
      : model ? <CnnWorkspace model={model} initialLayer={initialLayer} /> : <div className="canvas-placeholder" role="status">加载 CNN 模型与三维场景…</div>}
  </main>
}
