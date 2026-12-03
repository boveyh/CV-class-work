import { useEffect, useId, useMemo, useState } from 'react'
import { LessonGuide } from './lesson-guide.tsx'
import { median, project, residuals, type SpliceResult, type Truth } from './splice-core.ts'
import { ABTabs, Panel, PixelsView, StageBar, asset, format, readImage, sampleJson } from './ui.tsx'
import type { Pixels } from './vision.ts'
import { useTaskWorker } from './worker-client.ts'

const samples = {
  'campus-01': ['校园真图', '中国海洋大学鱼山校区科学馆的两张独立实拍。'],
  synthetic: ['受控合成图', '已知单应性与 12 个独立检查点。'],
  repeat: ['重复窗格难例', '复制实拍窗格生成重复纹理，观察错配与冗余内点。'],
  'no-overlap': ['无重叠失败例', '科学馆与黄岛校区雕塑，没有共同场景。'],
} as const
type Sample = keyof typeof samples
const stages = [
  { label: '双图输入', hint: '找到视图 I 和 II 的共同区域。' },
  { label: 'ORB 关键点', hint: '标出具有局部变化、可计算二值描述子的点。' },
  { label: '近邻筛选', hint: '最近邻距离与次近邻距离的比值越小，候选越容易与其他候选区分。' },
  { label: 'RANSAC 内点', hint: '实线是内点，较淡虚线是外点。内点数量和空间分布都影响模型可信度。' },
  { label: '单应投影', hint: '青色网格展示视图 II 到视图 I 的投影。橙色箭头展示残差。' },
  { label: '融合结果', hint: '视图 I 与投影后的视图 II 在重叠区等权融合。' },
]
const base = { ratio: .75, ransac: 3 }
type Params = typeof base

function SpliceScene({ inputs, result, step, truth, sample, label, showOutliers, showGrid }: {
  inputs: [Pixels, Pixels]; result?: SpliceResult; step: number; truth?: Truth; sample: Sample; label: string
  showOutliers: boolean; showGrid: boolean
}) {
  const [a, b] = inputs
  const arrow = useId()
  const [visibleLimit, setVisibleLimit] = useState(false)
  const frame = step === 4 ? result?.warp : step === 5 ? result?.blend : undefined
  const markers = useMemo(() => result ? residuals(result, truth) : [], [result, truth])
  const grid = useMemo(() => {
    const h = result?.homography
    if (!h) return []
    return Array.from({ length: 12 }, (_, index) => {
      const t = (index % 6) / 5
      return index < 6 ? [project(h, (b.width - 1) * t, 0), project(h, (b.width - 1) * t, b.height - 1)]
        : [project(h, 0, (b.height - 1) * t), project(h, b.width - 1, (b.height - 1) * t)]
    })
  }, [result, b])
  if (frame) {
    const offset = result?.offset ?? [0, 0]
    const [width, height] = typeof frame === 'string' ? result?.size ?? [] : [frame.width, frame.height]
    const displayed = markers.slice(0, truth || visibleLimit ? 12 : 5)
    return <div className="projection">
      {typeof frame === 'string' ? <img src={asset(frame)} alt={label} /> : <PixelsView pixels={frame} label={label} />}
      {step === 4 && width && height && <>
        <svg viewBox={'0 0 ' + width + ' ' + height}
          className="projection-overlay" aria-label="单应投影网格和残差矢量" role="img">
          <defs><marker id={arrow} markerWidth="3.33" markerHeight="3.33" refX="3.33" refY="1.665" orient="auto">
            <path d="M0 0L3.33 1.665L0 3.33Z" fill="#ff985f" />
          </marker></defs>
          <g transform={'translate(' + offset.join(' ') + ')'}>
            {showGrid && grid.map(([p, q], index) => <line key={index} x1={p.x} y1={p.y} x2={q.x} y2={q.y}
              className="warp-grid" style={{ '--reveal-delay': index * 22 + 'ms' } as React.CSSProperties} />)}
            {displayed.map(({ from, to }, index) =>
              <g key={index}><line x1={from.x} y1={from.y} x2={to.x} y2={to.y} className="residual-line" markerEnd={'url(#' + arrow + ')'} />
                <circle cx={from.x} cy={from.y} r="3" fill="#ff985f" /></g>)}
          </g>
        </svg>
        {displayed.map(({ to, error }, index) => <span className="residual-label" key={index} style={{
          left: (to.x + offset[0]) / width * 100 + '%', top: (to.y + offset[1]) / height * 100 + '%',
        }}>{format(error)} px</span>)}
        <button className="projection-toggle" onClick={() => setVisibleLimit(!visibleLimit)}
          hidden={Boolean(truth) || markers.length <= 5}>{visibleLimit ? '显示 5 个矢量' : '显示 12 个矢量'}</button>
      </>}
    </div>
  }
  if (step >= 4 && result?.failure) return <div className="canvas-placeholder failure-canvas"><b>拼接已停止</b><span>{result.failure}</span></div>
  if (step >= 4) return <div className="canvas-placeholder">等待投影结果</div>
  const paths = result?.matches ?? []
  return <div className="pair-scene" style={{ aspectRatio: (a.width + b.width) + '/' + Math.max(a.height, b.height) }}>
    <div className="pair-image" style={{ flex: a.width }}><img src={asset(sample + '-a.jpg')} alt="参考图 I" /><span>I · 参考图</span></div>
    <div className="pair-image" style={{ flex: b.width }}><img src={asset(sample + '-b.jpg')} alt="视图 II" /><span>II · 待变换</span></div>
    {step > 0 && result && <svg key={step} viewBox={'0 0 ' + (a.width + b.width) + ' ' + Math.max(a.height, b.height)} role="img"
      aria-label={step === 1 ? 'ORB 关键点分布' : '跨图匹配连线'}>
      {step === 1 ? <>
        {result.keyA.filter((_, i) => i % 4 === 0).map(([x, y], i) => <circle key={'a' + i} cx={x} cy={y} r="3.5" className="keypoint" />)}
        {result.keyB.filter((_, i) => i % 4 === 0).map(([x, y], i) => <circle key={'b' + i} cx={x + a.width} cy={y} r="3.5" className="keypoint" />)}
      </> : paths.filter((match, i) => (step !== 3 || showOutliers || match.inlier)
        && i % Math.max(1, Math.ceil(paths.length / 115)) === 0).map((match, i) =>
        <line key={i} x1={match.a[0]} y1={match.a[1]} x2={a.width + match.b[0]} y2={match.b[1]}
          style={{ '--reveal-delay': Math.min(i * 14, 450) + 'ms' } as React.CSSProperties}
          className={step === 2 ? 'candidate-line' : match.inlier ? 'inlier-line' : 'outlier-line'} />)}
    </svg>}
  </div>
}

function Metrics({ result, truth }: { result?: SpliceResult; truth?: Truth }) {
  const points = useMemo(() => result ? residuals(result, truth) : [], [result, truth])
  const central = median(points.map(point => point.error))
  return <section className="observations">
    <h2>匹配证据</h2>
    <dl className="readings">
      <div><dt>关键点 I / II</dt><dd>{result ? result.keyA.length + ' / ' + result.keyB.length : '—'}</dd></div>
      <div><dt>两近邻候选</dt><dd>{result?.candidates ?? '—'}</dd></div>
      <div><dt>比值筛选后</dt><dd>{result?.matches.length ?? '—'}</dd></div>
      <div><dt>RANSAC 内点</dt><dd>{result ? result.inliers + ' / ' + result.matches.length : '—'}</dd></div>
      <div><dt>{truth ? '独立检查点中位误差' : '匹配点中位残差'}</dt><dd>{central === null ? '—' : format(central, 2) + ' px'}</dd></div>
      {result?.startup !== undefined && <div><dt>OpenCV.js 初始化</dt><dd>{format(result.startup)} ms</dd></div>}
      {result?.elapsed !== undefined && <div><dt>计算耗时</dt><dd>{format(result.elapsed)} ms</dd></div>}
    </dl>
    {result?.failure && <p className="error" role="status">{result.failure}</p>}
    {truth && points.length > 0 && <details><summary>12 个检查点残差</summary><ol className="residual-list">
      {points.map(({ error }, i) => <li key={i}><span>检查点 {i + 1}</span><span>{format(error, 2)} px</span></li>)}
    </ol></details>}
    <p className="small">{truth ? '检查点仅用于评估。残差从真值点指向预测点。' : '残差从参考图的匹配点指向待变换图特征的投影点。'}</p>
  </section>
}

export function Splice({ requested, requestedStage }: { requested: string; requestedStage?: string | null }) {
  const sample = Object.hasOwn(samples, requested) ? requested as Sample : 'campus-01'
  const [step, setStep] = useState(() => {
    const index = Number(requestedStage)
    return Number.isInteger(index) && index >= 0 && index < stages.length ? index : 0
  })
  const [mode, setMode] = useState<'live' | 'replay'>('live')
  const [side, setSide] = useState<'a' | 'b'>('a')
  const [locked, setLocked] = useState(true)
  const [baseline, setBaseline] = useState<Params>(base)
  const [variation, setVariation] = useState<Params>(base)
  const [inputs, setInputs] = useState<[Pixels, Pixels]>()
  const [truth, setTruth] = useState<Truth>()
  const [replay, setReplay] = useState<SpliceResult>()
  const [a, setA] = useState<{ params: Params; result: SpliceResult }>()
  const [b, setB] = useState<{ params: Params; result: SpliceResult }>()
  const [message, setMessage] = useState('')
  const [assetError, setAssetError] = useState('')
  const [showOutliers, setShowOutliers] = useState(true)
  const [showGrid, setShowGrid] = useState(true)
  const execute = useTaskWorker<SpliceResult>(() => new Worker(new URL('./splice-worker.ts', import.meta.url), { type: 'module' }))
  useEffect(() => {
    let current = true
    Promise.all([readImage(sample + '-a.jpg'), readImage(sample + '-b.jpg')]).then(data => {
      if (current) setInputs(data)
    }).catch(error => { if (current) setAssetError(String(error)) })
    if (sample === 'synthetic') sampleJson<Truth>('synthetic-truth.json').then(data => {
      if (current) setTruth(data)
    }).catch(error => { if (current) setAssetError(String(error)) })
    return () => { current = false }
  }, [sample])
  useEffect(() => {
    if (mode !== 'replay') return
    let current = true
    sampleJson<SpliceResult>(sample + '-replay.json').then(data => {
      if (current) setReplay(data)
    }).catch(error => { if (current) setAssetError(String(error)) })
    return () => { current = false }
  }, [mode, sample])
  useEffect(() => {
    if (mode !== 'live' || !inputs) return
    setMessage('')
    let current = true
    execute({ sample, a: inputs[0], b: inputs[1], ...baseline }).then(result => {
      if (current) setA({ params: baseline, result })
    }).catch(error => {
      if (!current) return
      setMessage('实时计算启动失败，已打开离线 ORB 回放。' + String(error))
      setMode('replay')
    })
    return () => { current = false }
  }, [mode, inputs, sample, baseline, execute])
  const changed = variation.ratio !== baseline.ratio ? 'ratio' : variation.ransac !== baseline.ransac ? 'ransac' : undefined
  useEffect(() => {
    if (!changed || mode !== 'live' || !inputs) return
    let current = true
    const timer = window.setTimeout(() => {
      execute({ sample, a: inputs[0], b: inputs[1], ...variation }).then(result => {
        if (current) setB({ params: variation, result })
      }).catch(error => {
        if (!current) return
        setMessage('实时计算中断，已打开离线 ORB 回放。' + String(error))
        setMode('replay')
      })
    }, 90)
    return () => { current = false; window.clearTimeout(timer) }
  }, [mode, inputs, sample, variation, changed, execute])
  const liveA = a?.params === baseline ? a.result : undefined
  const displayA = mode === 'replay' ? replay : liveA
  const currentB = changed ? (b?.params === variation ? b.result : undefined) : liveA
  const displayB = currentB ?? b?.result ?? liveA
  const change = (key: keyof Params, value: number) => {
    if (locked) setVariation({ ...baseline, [key]: value })
    else {
      const params = { ...baseline, [key]: value }
      setBaseline(params)
      setVariation(params)
    }
  }
  return <main className="shell lab-page">
    <header className="lab-heading"><a className="back-link" href="#/paths">学习路线 / 结构与几何</a>
      <h1>双图拼接</h1>
      <p>从关键点到融合，观察一条匹配如何改变投影。课程 SIFT 使用浮点描述子，本实验用 ORB 二值描述子和汉明距离。</p>
    </header>
    <LessonGuide lesson="splice" action={mode === 'live' && <div className="guide-actions">
      <button className="primary" disabled={!locked} onClick={() => {
        setVariation({ ...baseline, ratio: baseline.ratio <= .70 ? .75 : .65 })
        setStep(3); setSide('b')
        window.requestAnimationFrame(() => document.getElementById('splice-canvas')?.scrollIntoView({ block: 'nearest' }))
      }}>对比更严格的匹配</button>
    </div>} />
    <div className="splice-toolbar">
      <label className="control"><span>拼接样例</span><select value={sample} onChange={event => {
        location.hash = '/lab/splice?sample=' + event.target.value
      }}>{Object.entries(samples).map(([key, [label]]) => <option key={key} value={key}>{label}</option>)}</select></label>
      <div className="actions"><button aria-pressed={mode === 'live'} onClick={() => setMode('live')}>实时计算</button>
        <button aria-pressed={mode === 'replay'} onClick={() => setMode('replay')}>预计算回放</button></div>
    </div>
    <p className="task"><b>{mode === 'replay' ? '预计算 · 离线 ORB' : '浏览器实时 · OpenCV.js'}</b> {samples[sample][1]}</p>
    {message && <p className="error" role="status">{message}</p>}
    {assetError && <p className="error" role="alert">{assetError}</p>}
    <div className="workbench">
      <div className="visual-column">
        {mode === 'live' && <ABTabs side={side} setSide={setSide} />}
        <div className={mode === 'live' ? 'ab-views' : 'single-view'} data-mobile-side={side} id="splice-canvas">
          <Panel label={mode === 'replay' ? '离线 ORB · 默认参数' : locked ? 'A · 基线已锁定' : 'A · 基线可编辑'}
            side={mode === 'live' ? 'a' : undefined} status={displayA ? undefined : mode === 'live' ? '计算中' : '读取中'}>
            {inputs ? <SpliceScene inputs={inputs} result={displayA} step={step} truth={truth} sample={sample} label="A 投影结果"
              showOutliers={showOutliers} showGrid={showGrid} /> : <div className="canvas-placeholder" />}
          </Panel>
          {mode === 'live' && <Panel label="B · 改动" side="b" status={currentB ? undefined : displayB ? '计算中 · 上一次结果' : '计算中'}>
            {inputs ? <SpliceScene inputs={inputs} result={displayB} step={step} truth={truth} sample={sample} label="B 投影结果"
              showOutliers={showOutliers} showGrid={showGrid} /> : <div className="canvas-placeholder" />}
          </Panel>}
        </div>
        <StageBar stages={stages} step={step} onStep={setStep} />
        {step === 3 && <div className="stage-annotation">
          <label><input type="checkbox" checked={showOutliers} onChange={event => setShowOutliers(event.target.checked)} /> 显示外点</label>
          <p className="small">实线是内点，虚线是外点。图中只绘制部分连线，右侧统计包含全部匹配点。</p>
        </div>}
        {step === 4 && <div className="stage-annotation">
          <label><input type="checkbox" checked={showGrid} onChange={event => setShowGrid(event.target.checked)} /> 显示投影网格</label>
          <p className="small">网格显示坐标怎样变形。橙色数字是单点残差，单位为 px。</p>
        </div>}
      </div>
      <aside className="inspector">
        <Metrics result={mode === 'replay' ? replay : currentB} truth={truth} />
        {mode === 'live' && <section className="parameters"><h2>匹配参数</h2>
          <div className="actions compact">
            <button onClick={() => { setLocked(!locked); setVariation(baseline); setB(undefined) }}>{locked ? '解锁 A' : '锁定 A'}</button>
            <button disabled={!changed} onClick={() => { setVariation(baseline); setB(undefined) }}>重置 B</button>
          </div>
          <label className="control"><span>近邻比值上限<output>{format(variation.ratio, 2)}</output></span>
            <input type="range" aria-label="近邻比值上限" min=".45" max=".95" step=".01" value={variation.ratio} disabled={changed === 'ransac'} onChange={event => change('ratio', Number(event.target.value))} /></label>
          <label className="control"><span>RANSAC 像素上限<output>{format(variation.ransac)} px</output></span>
            <input type="range" min=".5" max="8" step=".5" value={variation.ransac} disabled={changed === 'ratio'} onChange={event => change('ransac', Number(event.target.value))} /></label>
          <div className="parameter-log">
            {changed ? <span>{changed === 'ratio' ? '近邻比值' : 'RANSAC 上限'} · {format(baseline[changed], 2)} → {format(variation[changed], 2)}</span> : '当前 A / B 参数相同'}
            <div className="mono">A / B 内点 · {liveA?.inliers ?? '—'} / {currentB?.inliers ?? '待更新'}</div>
            {changed && !currentB && <p role="status">匹配证据待更新</p>}
          </div>
        </section>}
      </aside>
    </div>
  </main>
}
