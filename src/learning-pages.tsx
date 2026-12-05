import { useState } from 'react'
import { labs, labOrder } from './labs.ts'
import { pathLink, spliceLink, tracks } from './learning.ts'

const catalog = [
  ...labOrder.map(lab => ({ name: labs[lab].title, copy: labs[lab].summary, url: '#/lab/' + lab, icon: lab })),
  { name: 'Sobel 与 Canny', copy: '观察方向梯度、非极大值抑制和强弱边缘连接。', url: '#/lab/edges', icon: 'edges' },
  { name: '双图拼接', copy: '查看 ORB 匹配、RANSAC 内点、单应投影和融合。', url: spliceLink, icon: 'splice' },
  { name: '三框 NMS', copy: '手算 IoU 交并比并逐框检查哪一个候选被抑制。', url: '#/lab/nms', icon: 'nms' },
  { name: 'CNN 三维网格', copy: '沿着网格观察手写数字在各层的变化，点选任意格读取计算值。', url: '#/lab/cnn', icon: 'cnn' },
] satisfies { name: string; copy: string; url: string; icon: keyof typeof iconPaths }[]

const iconPaths = {
  tone: 'M5 4h14v16H5zM8 8h8M8 12h8M8 16h5',
  filter: 'M4 4h16v16H4zM9 4v16m6-16v16M4 9h16M4 15h16M9 9l6 6m0-6-6 6',
  geometry: 'M7 2 22 7l-5 15L2 17zM12 8v8m-4-4h8',
  threshold: 'M4 20V4m0 16h16M7 16l4-3 4-6 4-2M13 20V6',
  edges: 'M3 18h6v-5h5V8h7M6 21h6v-5h5v-5h4',
  splice: 'M3 5h12v10H3zM9 9h12v10H9zM3 15l5-4 4 4m1 4 4-4 4 4',
  nms: 'M3 3h12v12H3zM9 9h12v12H9zm0 3 3-3m-3 6 6-6m-3 6 3-3',
  cnn: 'M3 6h8v12H3zM7 6v12M3 10h8m-8 4h8m3-8h3v12h-3m6-9h1v6h-1',
}

export function LearningIcon({ icon }: { icon: keyof typeof iconPaths }) {
  return <svg viewBox="0 0 24 24" width="23" height="23" fill="none" stroke="currentColor" strokeWidth="1.5"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={iconPaths[icon]} /></svg>
}

export function ExperimentCards({ items = catalog }: { items?: typeof catalog }) {
  return <div className="catalog-grid">{items.map(item => <a href={item.url} key={item.url} className="catalog-entry">
    <span className="catalog-icon"><LearningIcon icon={item.icon} /></span>
    <h3>{item.name}</h3><p>{item.copy}</p><span className="catalog-action" aria-hidden="true">打开实验 →</span>
  </a>)}</div>
}

export function ExperimentDirectory() {
  const [query, setQuery] = useState('')
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const matches = catalog.filter(item => {
    const text = (item.name + ' ' + item.copy).toLowerCase()
    return terms.every(term => text.includes(term))
  })
  return <main className="shell home directory-page">
    <header className="paths-heading"><h1>实验目录</h1><p>按名称或算法查找实验，也可以从学习路线开始。</p></header>
    <div className="directory-search">
      <label htmlFor="lab-search">搜索实验</label>
      <div className="search-field">
        <input id="lab-search" type="search" value={query} placeholder="例如 Sobel、卷积、ORB"
          onChange={event => setQuery(event.target.value)} />
        {query && <button onClick={() => setQuery('')}>清空搜索</button>}
      </div>
      <p role="status">{matches.length ? matches.length + ' 项实验' : '没有找到匹配的实验，试试其他关键词。'}</p>
    </div>
    {matches.length > 0 && <ExperimentCards items={matches} />}
  </main>
}

export function LearningPaths({ trackId, requestedStep }: { trackId: string | null; requestedStep: string | null }) {
  const track = tracks.find(item => item.id === trackId) ?? tracks[0]
  const requested = Number(requestedStep ?? 1) - 1
  const step = Number.isInteger(requested) && requested >= 0 && requested < track.units.length ? requested : 0
  const unit = track.units[step]
  return <main className="shell home path-page">
    <header className="paths-heading"><h1>学习路线</h1><p>选择路线和步骤，先看该步用什么数据、做什么计算、得到什么结果。</p></header>
    <div className="path-layout">
      <nav className="path-menu" aria-label="选择学习路线">
        {tracks.map(item => <a key={item.id} href={pathLink(item.id)} aria-current={track.id === item.id ? 'true' : undefined}>
          <span>{item.focus}</span><strong>{item.name}</strong>
        </a>)}
      </nav>
      <section className="path-workspace" aria-label={track.name}>
        <header><h2>{track.name}</h2><p>{track.result}</p></header>
        <ol className="path-steps" aria-label="选择路线步骤">
          {track.units.map((item, index) => <li key={item.name}><a href={pathLink(track.id, index)}
            aria-current={step === index ? 'step' : undefined}><i aria-hidden="true">{index + 1}</i>{item.name}</a></li>)}
        </ol>
        <div className="path-detail" aria-live="polite">
          <h3>{unit.name}</h3>
          <dl>
            <div><dt>输入</dt><dd>{unit.input}</dd></div>
            <div><dt>核心计算</dt><dd>{unit.compute}</dd></div>
            <div><dt>输出</dt><dd>{unit.output}</dd></div>
          </dl>
        </div>
        <div className="actions path-actions">
          <a className="primary button" href={unit.href}>打开本步实验</a>
          {unit.href !== track.href && <a className="button" href={track.href}>从路线起点开始</a>}
        </div>
        {track.id === 'document' && <p className="small path-note">讲义路线会传递上一阶段的 B 输出。单项实验使用自己的预设样例。</p>}
      </section>
    </div>
  </main>
}
