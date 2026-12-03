import { useEffect, useState } from 'react'
import { boxIou, nms, type Box } from './nms.ts'
import { Panel, StageBar, asset, format, sampleJson } from './ui.tsx'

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
  const current = edges[step]
  return <main className="shell lab-page">
    <header className="lab-heading"><div className="eyebrow">预计算引导回放</div><h1>Sobel 与 Canny</h1>
      <p>从校园建筑的方向梯度出发，逐步查看边缘细化、标记和连接。</p></header>
    <p className="task"><b>观察任务</b> 找一块窗框和一片纹理，对照 Gx、Gy 和连接后的结果。</p>
    <div className="workbench">
      <div className="visual-column">
        <div className="ab-views always-paired">
          <Panel label="输入 · 科学馆"><img className="replay-image" src={asset('edge-gray.png')} alt="校园建筑灰度图" /></Panel>
          <Panel label={current.label + ' · 预计算'} side="b">
            <img className="replay-image" src={asset('edge-' + (current.file === 'magnitude' ? direction : current.file) + '.png')} alt={current.label} />
          </Panel>
        </div>
        <StageBar stages={edges} step={step} onStep={setStep} />
      </div>
      <aside className="inspector"><section className="observations"><h2>方向与阈值</h2>
        <p>进入梯度阶段，切换 Gx、Gy 或合成幅值。方向图显示梯度绝对值。</p>
        <div className="actions compact">
          {[['gx', 'Gx'], ['gy', 'Gy'], ['magnitude', '幅值']].map(([key, label]) =>
            <button key={key} aria-pressed={step === 2 && direction === key} onClick={() => { setStep(2); setDirection(key) }}>{label}</button>)}
        </div>
        <dl className="readings"><div><dt>低阈值</dt><dd>55</dd></div><div><dt>高阈值</dt><dd>130</dd></div><div><dt>连接方式</dt><dd>8 邻域</dd></div></dl>
      </section></aside>
    </div>
  </main>
}

export function NmsLab() {
  const [boxes, setBoxes] = useState<Box[]>([])
  const [error, setError] = useState('')
  const [overlap, setOverlap] = useState(.5)
  const [score, setScore] = useState(.6)
  const [pair, setPair] = useState<[number, number]>([0, 1])
  useEffect(() => {
    let current = true
    sampleJson<Box[]>('nms.json').then(data => { if (current) setBoxes(data) })
      .catch(err => { if (current) setError(String(err)) })
    return () => { current = false }
  }, [])
  const kept = nms(boxes, score, overlap)
  const measure = boxes.length ? boxIou(boxes[pair[0]], boxes[pair[1]]) : undefined
  return <main className="shell lab-page">
    <header className="lab-heading"><div className="eyebrow">检测后处理 · 固定三框</div><h1>三框 NMS</h1>
      <p>同一类别从最高分框开始保留。与已保留框的 IoU 高于门槛时，抑制较低分的框。</p></header>
    <p className="task"><b>观察任务</b> 先手算 P / Q 的交集和并集。把 IoU 从 0.50 调到 0.75，再把分数门槛调到 0.80。</p>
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
              const state = kept.includes(box) ? 'kept' : box.score < score ? 'filtered' : 'suppressed'
              return <g key={box.id} className={'nms-box ' + state}>
                <rect x={x1} y={y1 + 12} width={x2 - x1} height={y2 - y1} />
                <text x={x1 + 2} y={y1 + 9}>{box.id} · {format(box.score, 2)}</text>
              </g>
            })}
          </svg>
          </div>
        </Panel>
        <p className="small line-legend">实线 · 保留　/　虚线 · 抑制　/　淡点线 · 分数不足</p>
      </div>
      <aside className="inspector">
        <section className="observations"><h2>面积与保留结果</h2>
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
