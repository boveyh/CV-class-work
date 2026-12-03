import { useEffect, useState } from 'react'
import { LessonGuide } from './lesson-guide.tsx'
import { boxIou, traceNms, type Box, type NmsDecision } from './nms.ts'
import { Panel, PixelsView, StageBar, asset, format, readImage, sampleJson } from './ui.tsx'
import { neighborhood, sobelAt, sobelX, sobelY, type Pixels, type Point } from './vision.ts'

const edges = [
  { file: 'gray', label: '灰度输入', hint: '先找窗框、屋檐和纹理密集的墙面。' },
  { file: 'smooth', label: '高斯平滑', hint: '5 × 5 高斯核减弱细小波动。' },
  { file: 'magnitude', label: 'Sobel 梯度', hint: 'Gx 对左右方向亮度变化敏感，Gy 对上下方向变化敏感。' },
  { file: 'thin', label: '非极大值抑制', hint: '沿梯度方向比较两侧梯度，保留局部极大值。' },
  { file: 'classified', label: '双阈值', hint: '梯度 ≥ 130 标作强边缘，55–130 标作弱边缘。' },
  { file: 'edges', label: '滞后连接', hint: '只保留与强边缘 8 连通的弱边缘，观察断裂的窗框。' },
]

export function EdgeReplay() {
  const [step, setStep] = useState(0)
  const [direction, setDirection] = useState('magnitude')
  const [raster, setRaster] = useState<{ source: Pixels; smooth: Pixels }>()
  const [point, setPoint] = useState<Point>()
  const [error, setError] = useState('')
  useEffect(() => {
    let current = true
    Promise.all([readImage('edge-gray.png'), readImage('edge-smooth.png')]).then(([source, smooth]) => {
      if (!current) return
      setRaster({ source, smooth })
      setPoint({ x: Math.floor(source.width / 2), y: Math.floor(source.height / 2) })
    }).catch(() => { if (current) setError('无法读取校园建筑图像') })
    return () => { current = false }
  }, [])
  const current = edges[step]
  const response = raster && point ? sobelAt(raster.smooth, point) : undefined
  const samples = raster && point ? neighborhood(raster.smooth, point) : []
  return <main className="shell lab-page">
    <header className="lab-heading"><a className="back-link" href="#/paths">学习路线 / 结构与几何</a><h1>Sobel 与 Canny</h1>
      <p>从校园建筑的方向梯度出发，逐步查看边缘细化、标记和连接。</p></header>
    <LessonGuide lesson="edges" />
    {error && <p className="error" role="alert">{error}</p>}
    <div className="workbench">
      <div className="visual-column">
        <div className="ab-views always-paired">
          <Panel label="输入 · 可点选像素"><PixelsView pixels={raster?.source} point={point} onPoint={setPoint}
            neighborhood label="校园建筑灰度图，点击或按方向键选点" /></Panel>
          <Panel label={current.label + ' · 预计算'} side="b">
            <img className="replay-image" src={asset('edge-' + (current.file === 'magnitude' ? direction : current.file) + '.png')} alt={current.label} />
          </Panel>
        </div>
        <StageBar stages={edges} step={step} onStep={setStep} />
      </div>
      <aside className="inspector"><section className="observations"><h2>方向与阈值</h2>
        <p>左图点选像素，右图查看方向响应。方向回放图显示梯度绝对值，读数保留正负。</p>
        <div className="actions compact">
          {[['gx', 'Gx'], ['gy', 'Gy'], ['magnitude', '幅值']].map(([key, label]) =>
            <button key={key} aria-pressed={step === 2 && direction === key} onClick={() => { setStep(2); setDirection(key) }}>{label}</button>)}
        </div>
        <dl className="readings"><div><dt>低阈值</dt><dd>55</dd></div><div><dt>高阈值</dt><dd>130</dd></div><div><dt>连接方式</dt><dd>8 邻域</dd></div></dl>
        {response && point && <div className="edge-probe">
          <h3>当前点的 Sobel 响应</h3>
          <div className="kernel-observation">
            <div><p>平滑后邻域</p><div className="matrix">{samples.map((sample, i) => <span key={i}>{sample}</span>)}</div></div>
            <div><p>{direction === 'gy' ? 'Gy 核' : 'Gx 核'}</p><div className="matrix">
              {(direction === 'gy' ? sobelY : sobelX).map((weight, i) => <span key={i}>{weight}</span>)}
            </div></div>
          </div>
          <dl className="readings">
            <div><dt>坐标</dt><dd>({point.x}, {point.y})</dd></div>
            <div><dt>Gx / Gy</dt><dd>{response.gx} / {response.gy}</dd></div>
            <div><dt>梯度幅值</dt><dd>{format(Math.hypot(response.gx, response.gy))}</dd></div>
          </dl>
        </div>}
      </section></aside>
    </div>
    <div className="lesson-links"><a className="button primary" href="#/lab/splice?sample=campus-01&stage=1">下一站：从 ORB 特征开始拼接</a></div>
  </main>
}

function decisionText(decision: NmsDecision, threshold: number) {
  if (decision.reason === 'overlap') return '与 ' + decision.by?.id + ' 的 IoU ' + format(decision.iou ?? 0, 3)
    + ' > ' + format(threshold, 2) + '，抑制'
  return decision.reason === 'score' ? '分数低于门槛，移除' : '与已保留的同类框没有超限重叠，保留'
}

export function NmsLab({ requestedStage }: { requestedStage?: string | null }) {
  const [boxes, setBoxes] = useState<Box[]>([])
  const [error, setError] = useState('')
  const [overlap, setOverlap] = useState(.5)
  const [score, setScore] = useState(.6)
  const [pair, setPair] = useState<[number, number]>([0, 1])
  const [step, setStep] = useState(requestedStage === 'overlap' || requestedStage === '0'
    ? 0 : requestedStage === '1' ? 1 : 3)
  useEffect(() => {
    let current = true
    sampleJson<Box[]>('nms.json').then(data => { if (current) setBoxes(data) })
      .catch(err => { if (current) setError(String(err)) })
    return () => { current = false }
  }, [])
  useEffect(() => {
    if (boxes.length && requestedStage === 'overlap') document.getElementById('nms-overlap')?.scrollIntoView({ block: 'center' })
  }, [boxes.length, requestedStage])
  const trace = traceNms(boxes, score, overlap)
  const past = trace.slice(0, step)
  const kept = past.filter(item => item.reason === 'keep').map(item => item.box)
  const current = past.at(-1)
  const measure = boxes.length ? boxIou(boxes[pair[0]], boxes[pair[1]]) : undefined
  return <main className="shell lab-page">
    <header className="lab-heading"><a className="back-link" href="#/paths">学习路线 / 检测后处理</a><h1>三框 NMS</h1>
      <p>同一类别从最高分框开始保留。与已保留框的 IoU 高于门槛时，抑制较低分的框。</p></header>
    <LessonGuide lesson="nms" action={<div className="guide-actions">
      <button className="primary" onClick={() => { setStep(0); document.getElementById('nms-steps')?.scrollIntoView({ block: 'center' }) }}>从候选框开始演示</button>
    </div>} />
    {error && <p className="error" role="alert">{error}</p>}
    <div className="workbench">
      <div className="visual-column">
        <Panel label="候选框 · 自行车">
          <div className="nms-board-wrapper">
          {measure && measure.intersection > 0 && <div className="nms-intersection" aria-hidden="true" style={{
            left: measure.bounds[0] / 255 * 100 + '%',
            top: (measure.bounds[1] + 12) / 142 * 100 + '%',
            width: (measure.bounds[2] - measure.bounds[0]) / 255 * 100 + '%',
            height: (measure.bounds[3] - measure.bounds[1]) / 142 * 100 + '%',
          }} />}
          <svg className="nms-board" viewBox="0 0 255 142" role="img" aria-label="三个候选框以及所选两框的斜线交集">
            <defs>
              <pattern id="grid" width="10" height="10" patternUnits="userSpaceOnUse"><path d="M0 10V0H10" className="nms-grid" /></pattern>
            </defs>
            <rect width="255" height="142" fill="url(#grid)" />
            {measure && measure.intersection > 0 &&
              <text x={measure.bounds[0] + 2} y={measure.bounds[1] + 25} className="iou-label">IoU {format(measure.iou, 2)}</text>}
            {boxes.map(box => {
              const [x1, y1, x2, y2] = box.bounds
              const status = past.find(item => item.box.id === box.id)?.reason
              const state = status === 'keep' ? 'kept' : status === 'score' ? 'filtered' : status === 'overlap' ? 'suppressed' : 'waiting'
              return <g key={box.id} className={'nms-box ' + state}>
                <rect x={x1} y={y1 + 12} width={x2 - x1} height={y2 - y1} />
                <text x={x1 + 2} y={y1 + 9}>{box.id} · {format(box.score, 2)}</text>
              </g>
            })}
          </svg>
          </div>
        </Panel>
        <p className="small line-legend">深色实线：保留　浅色实线：待检查　虚线：抑制　淡点线：分数不足</p>
        {trace.length > 0 && <div id="nms-steps">
          <StageBar step={step} onStep={setStep} stages={[
            { label: '候选框', hint: '先按分数从高到低排列。当前尚未检查任何候选。' },
            ...trace.map(item => ({ label: '检查 ' + item.box.id, hint: item.box.id + ' · ' + decisionText(item, overlap) })),
          ]} />
          <ol className="decisions" aria-label="NMS 决策记录">
            {trace.map((item, index) => <li key={item.box.id} data-current={current?.box.id === item.box.id}>
              <b>{item.box.id}</b><span>{format(item.box.score, 2)}</span>
              <span>{index < step ? decisionText(item, overlap) : '等待检查'}</span>
            </li>)}
          </ol>
        </div>}
      </div>
      <aside className="inspector">
        <section className="observations" id="nms-overlap"><h2>面积与保留结果</h2>
          <label className="control"><span>计算哪一对框</span><select value={pair.join(',')} onChange={event =>
            setPair(event.target.value.split(',').map(Number) as [number, number])}>
            <option value="0,1">P 与 Q</option><option value="0,2">P 与 R</option><option value="1,2">Q 与 R</option>
          </select></label>
          <dl className="readings">
            <div><dt>交集面积</dt><dd>{measure?.intersection ?? '—'} px²</dd></div>
            <div><dt>并集面积</dt><dd>{measure?.union ?? '—'} px²</dd></div>
            <div><dt>IoU</dt><dd>{measure ? format(measure.iou, 4) : '—'}</dd></div>
            <div><dt>保留框</dt><dd aria-live="polite">{kept.map(box => box.id).join('、') || '无'}</dd></div>
          </dl>
        </section>
        <section className="parameters"><h2>门槛</h2>
          <label className="control"><span>IoU 门槛<output>{format(overlap, 2)}</output></span>
            <input type="range" aria-label="IoU 门槛" min="0" max="1" step=".01" value={overlap} onChange={event => setOverlap(Number(event.target.value))} /></label>
          <label className="control"><span>分数门槛<output>{format(score, 2)}</output></span>
            <input type="range" aria-label="分数门槛" min="0" max="1" step=".01" value={score} onChange={event => setScore(Number(event.target.value))} /></label>
          <table className="box-data"><thead><tr><th>框 / 分数</th><th>x1, y1, x2, y2</th></tr></thead>
            <tbody>{boxes.map(box => <tr key={box.id}><td>{box.id} / {format(box.score, 2)}</td><td>{box.bounds.join(', ')}</td></tr>)}</tbody></table>
        </section>
      </aside>
    </div>
  </main>
}
