import { useEffect, useMemo, useRef, useState } from 'react'
import { KernelTrace } from './kernel-trace.tsx'
import { examples } from './learning.ts'
import { LessonGuide } from './lesson-guide.tsx'
import { labs, labOrder } from './labs.ts'
import { ABTabs, Panel, PixelsView, StageBar, format, readImage } from './ui.tsx'
import { difference, gammaAt, grayscale, histogram, inversePoint, neighborhood,
  palette, rgbAt, sampleWeights, type Analysis, type Lab, type Parameters, type Pixels, type Point } from './vision.ts'
import { useTaskWorker } from './worker-client.ts'

type Snapshot = {
  input: Pixels
  baseline: Parameters
  variation: Parameters
  locked: boolean
}

const optionLabel = (lab: Lab, key: string, value: string | number) => {
  const control = labs[lab].controls.find(item => item.key === key)
  if (!control) return String(value)
  return 'options' in control ? control.options.find(option => option[0] === value)?.[1] : value + (control.unit ?? '')
}

function Plot({ pixels, sourceValue, outputValue, gamma }: {
  pixels: Pixels; sourceValue: number; outputValue: number; gamma?: number
}) {
  const bins = useMemo(() => histogram(pixels), [pixels])
  const tallest = Math.max(1, ...bins)
  const line = (index: number) => 78 - 70 * Math.sqrt(bins[index] / tallest)
  const gammaPoints = gamma === undefined ? '' : Array.from({ length: 256 }, (_, i) =>
    i + ',' + (78 - gammaAt(i, gamma) / 255 * 70)).join(' ')
  return <div className="plots">
    <figure><figcaption>当前阶段直方图</figcaption>
      <svg viewBox="0 0 256 84" role="img" aria-label={'灰度分布，当前灰度 ' + outputValue}>
        <path d="M0 78H256" className="chart-axis" />
        {bins.map((_, i) => <line key={i} x1={i} x2={i} y1={78} y2={line(i)} className="hist-bin" />)}
        <line x1={outputValue} x2={outputValue} y1={2} y2={78} className="chart-active" />
      </svg><div className="scale"><span>0</span><span>{outputValue}</span><span>255</span></div>
    </figure>
    {gamma !== undefined && <figure><figcaption>Gamma 映射 · 输入 → 输出</figcaption>
      <svg viewBox="0 0 256 84" role="img" aria-label={'Gamma 曲线，当前输入灰度 ' + sourceValue}>
        <path d="M0 78L255 8" className="chart-axis" strokeDasharray="4 4" />
        <polyline points={gammaPoints} className="gamma-line" />
        <circle cx={sourceValue} cy={78 - gammaAt(sourceValue, gamma) / 255 * 70} r={5} className="gamma-point" />
      </svg><div className="scale"><span>0</span><span>{sourceValue} → {gammaAt(sourceValue, gamma)}</span><span>255</span></div>
    </figure>}
  </div>
}

function Sampling({ point, input, params }: { point: Point; input: Pixels; params: Parameters }) {
  const source = inversePoint(input, point, params)
  const weights = sampleWeights(source, params.interpolation === 'nearest')
  const inside = (p: Point) => p.x >= 0 && p.y >= 0 && p.x < input.width && p.y < input.height
  const offset = Math.hypot(source.x - point.x, source.y - point.y)
  const grid = Array.from({ length: 15 }, (_, i) => ({
    x: input.width * (.18 + .16 * (i % 5)), y: input.height * (.22 + .28 * Math.floor(i / 5)),
  }))
  return <div className="sampling">
    <svg viewBox={'0 0 ' + input.width + ' ' + input.height} role="img" aria-label="稀疏网格从输出点指向原图采样点">
      <defs><marker id="sample-arrow" markerWidth="5" markerHeight="5" refX="4" refY="2.5" orient="auto"><path d="M0 0L5 2.5L0 5Z" fill="#aa471d"/></marker></defs>
      {grid.map((p, i) => {
        const target = inversePoint(input, p, params)
        return <line key={i} x1={p.x} y1={p.y} x2={target.x} y2={target.y}
          stroke="#688b8d" markerEnd="url(#sample-arrow)" vectorEffect="non-scaling-stroke" />
      })}
      <line x1={point.x} y1={point.y} x2={source.x} y2={source.y} stroke="#aa471d" strokeWidth="1.5"
        vectorEffect="non-scaling-stroke" markerEnd="url(#sample-arrow)" />
      <circle cx={point.x} cy={point.y} r={6} fill="#aa471d" />
      {weights.map(p => <circle key={p.x + '/' + p.y} cx={p.x} cy={p.y} r={8} fill="none" stroke="#244b47" />)}
    </svg>
    <p className="mono">偏移 {format(offset)} px · ({format(source.x)}, {format(source.y)})</p>
    <ul className="weights">{weights.map(p => {
      const color = inside(p) ? rgbAt(input, p.x, p.y) : [24, 24, 24]
      return <li key={p.x + '/' + p.y}><i className="sample-swatch" style={{ background: 'rgb(' + color.join(',') + ')' }} />
        ({p.x}, {p.y}) × {format(p.weight, 3)}{inside(p) ? '' : ' · 边界填充'}
      </li>
    })}</ul>
  </div>
}

function Observations({ lab, input, point, baseline, variation, a, b, pending }: {
  lab: Lab; input: Pixels; point: Point; baseline: Parameters; variation: Parameters
  a?: Pixels; b?: Pixels; pending: boolean
}) {
  const [r, g, blue] = rgbAt(input, point.x, point.y)
  const aValue = a ? rgbAt(a, point.x, point.y).join(' / ') : '—'
  const bValue = b && !pending ? rgbAt(b, point.x, point.y).join(' / ') : '待更新'
  const gray = grayscale(r, g, blue)
  const toneChannel = ['red', 'green', 'blue'].indexOf(String(variation.method))
  const sourceGray = toneChannel >= 0 ? [r, g, blue][toneChannel]
    : variation.method === 'equal' ? Math.round((r + g + blue) / 3) : gray
  return <section className="observations">
    <h2>观察记录</h2>
    <dl className="readings">
      <div><dt>选点坐标</dt><dd>({point.x}, {point.y}) px</dd></div>
      <div><dt>A 像素</dt><dd>{aValue}</dd></div>
      <div><dt>B 像素</dt><dd>{bValue}</dd></div>
      {lab === 'tone' && <>
        <div><dt>输入 RGB</dt><dd>{r} / {g} / {blue}</dd></div>
        <div><dt>等权 / 加权灰度</dt><dd>{Math.round((r + g + blue) / 3)} / {gray}</dd></div>
      </>}
    </dl>
    {lab === 'geometry' && <Sampling input={input} point={point} params={variation} />}
    {lab === 'threshold' && <div className="threshold-scale">
      <p>{variation.mode === 'local' ? 'B · 局部窗口均值 − 8' : 'B · 全局灰度阈值 ' + variation.threshold}</p>
      <div className="gradient">{variation.mode === 'global' && <span style={{ left: Number(variation.threshold) / 255 * 100 + '%' }} />}</div>
      <div className="scale"><span>0</span><span>255</span></div>
    </div>}
    {(!pending ? b : a) && (lab === 'tone' || lab === 'filter') &&
      <Plot pixels={(!pending ? b : a)!} sourceValue={sourceGray}
        outputValue={grayscale(...rgbAt((!pending ? b : a)!, point.x, point.y) as [number, number, number])}
        gamma={lab === 'tone' ? Number(pending ? baseline.gamma : variation.gamma) : undefined} />}
  </section>
}

function Experiment({ lab, snapshot, initialStep, onSnapshot, actions }: {
  lab: Lab; snapshot: Snapshot; initialStep: number; onSnapshot: (snapshot: Snapshot) => void
  actions?: (submit: () => Pixels | undefined, pending: boolean) => React.ReactNode
}) {
  const info = labs[lab]
  const { input, baseline, variation, locked } = snapshot
  const [step, setStep] = useState(initialStep)
  const [side, setSide] = useState<'a' | 'b'>('a')
  const [point, setPoint] = useState({ x: Math.floor(input.width / 2), y: Math.floor(input.height / 2) })
  const [zoom, setZoom] = useState(1)
  const [error, setError] = useState('')
  const [a, setA] = useState<{ params: Parameters; analysis: Analysis }>()
  const [b, setB] = useState<{ params: Parameters; analysis: Analysis }>()
  const [undo, setUndo] = useState<Parameters[]>([])
  const [redo, setRedo] = useState<Parameters[]>([])
  const execute = useTaskWorker<Analysis>(() => new Worker(new URL('./vision-worker.ts', import.meta.url), { type: 'module' }))
  const changed = info.controls.find(control => variation[control.key] !== baseline[control.key])
  const liveA = a?.params === baseline ? a.analysis : undefined
  const liveB = changed ? (b?.params === variation ? b.analysis : undefined) : liveA
  const pending = !liveB && !error
  useEffect(() => {
    setError('')
    let current = true
    execute({ lab, input, params: baseline }).then(analysis => {
      if (current) setA({ params: baseline, analysis })
    }).catch(err => { if (current) setError(String(err)) })
    return () => { current = false }
  }, [baseline, execute, input, lab])
  useEffect(() => {
    setError('')
    if (!changed) {
      setB(undefined)
      return
    }
    let current = true
    const timer = window.setTimeout(() => {
      execute({ lab, input, params: variation }).then(analysis => {
        if (current) setB({ params: variation, analysis })
      }).catch(err => { if (current) setError(String(err)) })
    }, 70)
    return () => { current = false; window.clearTimeout(timer) }
  }, [variation, changed, execute, input, lab])
  const aImage = liveA?.stages[step]
  const currentBImage = liveB?.stages[step]
  const bImage = currentBImage ?? b?.analysis.stages[step] ?? aImage
  const canDiff = (lab !== 'geometry' && !(lab === 'tone' && step === 0))
    && !(lab === 'tone' && changed?.key === 'method' && [baseline.method, variation.method].some(mode => ['red', 'green', 'blue'].includes(String(mode))))
  const diff = useMemo(() => canDiff && aImage && currentBImage ? difference(aImage, currentBImage) : undefined,
    [canDiff, aImage, currentBImage])
  const setVariation = (next: Parameters) => {
    if (info.controls.every(control => next[control.key] === variation[control.key])) return
    setUndo(history => [...history.slice(-29), variation])
    setRedo([])
    onSnapshot({ ...snapshot, variation: next })
  }
  const edit = (key: string, value: string | number) => {
    if (locked) setVariation({ ...baseline, [key]: value })
    else {
      const params = { ...baseline, [key]: value }
      onSnapshot({ ...snapshot, baseline: params, variation: params })
    }
  }
  const unlockOrLock = () => {
    setUndo([])
    setRedo([])
    onSnapshot({ ...snapshot, locked: !locked, variation: baseline })
  }
  const travel = (backward: boolean) => {
    const entry = (backward ? undo : redo).at(-1)
    if (!entry) return
    if (backward) {
      setUndo(undo.slice(0, -1))
      setRedo([...redo, variation])
    } else {
      setRedo(redo.slice(0, -1))
      setUndo([...undo, variation])
    }
    onSnapshot({ ...snapshot, variation: entry })
  }
  const sample = examples[lab]
  const focusSection = (event: React.MouseEvent<HTMLAnchorElement>, id: string) => {
    event.preventDefault()
    const section = document.getElementById(id)
    section?.scrollIntoView({ block: 'nearest' })
    section?.focus({ preventScroll: true })
  }
  return <>
    <LessonGuide lesson={lab} action={<div className="guide-actions">
      <button className="primary" onClick={() => {
        setVariation({ ...baseline, [sample.key]: sample.value })
        setStep(info.stages.length - 1)
        setSide('b')
        window.requestAnimationFrame(() => document.getElementById('lab-canvas')?.scrollIntoView({ block: 'nearest' }))
      }} disabled={!locked}>{sample.label}</button>
      <a href="#lab-controls" onClick={event => focusSection(event, 'lab-controls')}>打开参数面板</a>
      {lab === 'filter' && <a href="#kernel-workspace" onClick={event => focusSection(event, 'kernel-workspace')}>查看逐项计算</a>}
    </div>} />
    <div className="workbench">
      <div className="visual-column">
        <div className="canvas-toolbar">
          <ABTabs side={side} setSide={setSide} />
          <span className="mono image-size">{input.width} × {input.height} px</span>
          <label>查看倍率 <select value={zoom} onChange={event => setZoom(Number(event.target.value))}>
            <option value={1}>1×</option><option value={2}>2×</option><option value={4}>4×</option>
          </select></label>
        </div>
        <div className="ab-views" data-mobile-side={side} id="lab-canvas">
          <Panel label={locked ? 'A · 基线已锁定' : 'A · 基线可编辑'} side="a">
            <PixelsView pixels={aImage} point={point} onPoint={setPoint} label="A 组图像，可用方向键选点" neighborhood={lab === 'filter'} zoom={zoom} />
          </Panel>
          <Panel label="B · 改动" side="b" status={pending ? (bImage ? '计算中 · 上一次结果' : '计算中') : error ? '计算失败' : undefined}>
            <PixelsView pixels={bImage} point={point} onPoint={setPoint} label="B 组图像，可用方向键选点" neighborhood={lab === 'filter'} zoom={zoom} />
          </Panel>
        </div>
        <StageBar stages={info.stages} step={step} onStep={setStep} />
        {lab === 'filter' && <div className="kernel-workspace" id="kernel-workspace" tabIndex={-1}>
          <KernelTrace key={point.x + ',' + point.y + variation.filter} point={point}
            values={neighborhood(input, point)} filter={String(variation.filter)} />
        </div>}
        {canDiff && <section className="difference">
          <div className="section-label">|A − B| · 像素差值</div>
          {diff ? <div className="diff-body"><PixelsView pixels={diff.pixels} label="同阶段像素差值分布" />
            <div><div className="legend">{palette.map((color, i) => <span key={color}>
              <i style={{ background: color }} />{['0', '1–15', '16–31', '32–63', '64–255'][i]}
            </span>)}</div><p className="mono">变化 {diff.count} px · 均值 {format(diff.mean, 2)} · 最大 {diff.max}</p></div>
          </div> : <div className="delta-placeholder" role="status" style={{
            '--delta-ratio': input.width + '/' + input.height,
          } as React.CSSProperties}>{error ? '差值不可用' : '待更新'}</div>}
        </section>}
      </div>
      <aside className="inspector">
        <section className="parameters" id="lab-controls" tabIndex={-1}>
          <h2>{locked ? '调整 B 参数' : '编辑 A 基线'}</h2>
          <div className="actions compact">
            <button onClick={unlockOrLock}>{locked ? '解锁 A' : '锁定 A'}</button>
            <button onClick={() => setVariation(baseline)} disabled={!changed}>重置 B</button>
            <button onClick={() => travel(true)} disabled={!undo.length}>撤销</button>
            <button onClick={() => travel(false)} disabled={!redo.length}>重做</button>
          </div>
          <p className="small">{locked ? '一次改一项。重置 B 后可再换一个变量对比。' : '编辑 A 参数，再锁定基线开始对比。'}</p>
          {info.controls.map(control => {
            const value = variation[control.key]
            const disabled = Boolean(changed && changed !== control)
              || control.key === 'threshold' && variation.mode === 'local'
            return <label className="control" key={control.key}>
              <span>{control.label}{!('options' in control) && <output>{value}{control.unit}</output>}</span>
              {'options' in control
                ? <select disabled={disabled} value={value} onChange={event => edit(control.key, event.target.value)}>
                  {control.options.map(([key, text]) => <option key={key} value={key}>{text}</option>)}
                </select>
                : <input type="range" aria-label={control.label} min={control.min} max={control.max} step={control.step} value={value}
                  disabled={disabled} onChange={event => edit(control.key, Number(event.target.value))} />}
            </label>
          })}
          <div className="parameter-log" aria-live="polite">
            {changed ? <><b>{changed.label}</b><br />{optionLabel(lab, changed.key, baseline[changed.key])} → {optionLabel(lab, changed.key, variation[changed.key])}</> : '当前 A / B 参数相同'}
            {liveB && <div className="mono">B 算法耗时 {format(liveB.elapsed)} ms</div>}
          </div>
          {changed && step < info.stages.length - 1 &&
            <button className="inspect-output" onClick={() => { setStep(info.stages.length - 1); setSide('b') }}>查看 B 最终输出</button>}
          {error && <p className="error" role="alert">{error}</p>}
        </section>
        <Observations lab={lab} input={input} point={point} baseline={baseline} variation={variation}
          a={aImage} b={bImage} pending={!liveB} />
      </aside>
    </div>
    {actions?.(() => liveB?.stages.at(-1), !liveB)}
  </>
}

function fresh(lab: Lab, input: Pixels): Snapshot {
  return { input, baseline: labs[lab].defaults, variation: labs[lab].defaults, locked: true }
}

export function Workbench({ lab: initialLab, route, initialTheme }: { lab: Lab; route: boolean; initialTheme?: string | null }) {
  const [record, setRecord] = useState<Snapshot[]>([])
  const [operation, setOperation] = useState(0)
  const [revision, setRevision] = useState(0)
  const [lastStage, setLastStage] = useState(false)
  const [theme, setTheme] = useState(initialTheme === 'light' ? 'light' : 'color')
  const [issue, setIssue] = useState('')
  const [original, setOriginal] = useState<Pixels>()
  const heading = useRef<HTMLDivElement>(null)
  const lab = route ? labOrder[operation] : initialLab
  const info = labs[lab]
  const file = route ? 'handout.jpg' : lab === 'tone' && theme === 'light' ? 'sign-dark.jpg' : info.sample
  const snapshot = record[operation]
  const visit = (index: number) => {
    setLastStage(true)
    setOperation(index)
    heading.current?.scrollIntoView({ block: 'start' })
  }
  useEffect(() => {
    let current = true
    setIssue('')
    setRecord([])
    readImage(file).then(input => {
      if (!current) return
      setOriginal(input)
      setRecord([fresh(initialLab, input)])
    }).catch(err => { if (current) setIssue(String(err)) })
    return () => { current = false }
  }, [file, initialLab])
  const redo = () => {
    if (!snapshot) return
    setRecord(prev => [...prev.slice(0, operation), fresh(lab, snapshot.input)])
    setLastStage(false)
    setRevision(value => value + 1)
  }
  const advance = (output: Pixels) => {
    setRecord(prev => [...prev.slice(0, operation + 1), fresh(labOrder[operation + 1], output)])
    setLastStage(false)
    setOperation(operation + 1)
    heading.current?.scrollIntoView({ block: 'start' })
  }
  return <main className="shell lab-page">
    <div className="lab-heading" ref={heading}>
      <a className="back-link" href="#/paths">{route ? '学习路线 / 从照片恢复字迹' : '学习路线 / 实时实验'}</a>
      <h1>{info.title}</h1><p>{info.summary}</p>
    </div>
    {route && <ol className="route-steps">{labOrder.map((stepLab, index) => <li key={stepLab}
      aria-current={operation === index ? 'step' : undefined} className={operation > index ? 'complete' : ''}>
      {operation > index
        ? <button onClick={() => visit(index)}>{index + 1} {['灰度与亮度', '去噪', '旋正', '提取字迹'][index]}</button>
        : <><span>{index + 1}</span>{['灰度与亮度', '去噪', '旋正', '提取字迹'][index]}</>}
    </li>)}</ol>}
    {lab === 'tone' && !route && <div className="actions topic-switch">
      <button aria-pressed={theme === 'color'} onClick={() => setTheme('color')}>像素与颜色</button>
      <button aria-pressed={theme === 'light'} onClick={() => setTheme('light')}>亮度与对比度</button>
    </div>}
    {issue ? <p className="error" role="alert">{issue}</p> : !snapshot
      ? <div className="canvas-placeholder" role="status">正在读取样例…</div>
      : <Experiment key={file + '/' + operation + '/' + revision} lab={lab} snapshot={snapshot}
        initialStep={lastStage ? info.stages.length - 1 : 0}
        onSnapshot={next => setRecord(prev => [...prev.slice(0, operation), next, ...prev.slice(operation + 1)])}
        actions={(submit, pending) => <div className="actions lesson-actions">
          {route && <button disabled={operation === 0} onClick={() => visit(operation - 1)}>返回上一步</button>}
          <button onClick={redo}>重做本步</button>
          {route && <button onClick={() => {
            if (!original) return
            setRecord([fresh(labOrder[0], original)]); setOperation(0); setLastStage(false); setRevision(value => value + 1)
          }}>重启案例</button>}
          {route && operation < labOrder.length - 1 && <>
            <button onClick={() => advance(snapshot.input)}>下一步 · 沿用输入</button>
            <button className="primary" disabled={pending} onClick={() => {
              const output = submit()
              if (output) advance(output)
            }}>使用 B 结果进入下一步 →</button>
          </>}
          {route && operation === labOrder.length - 1 && !pending && <span className="lesson-complete">讲义路线已到最后一项</span>}
        </div>}
      />}
  </main>
}
