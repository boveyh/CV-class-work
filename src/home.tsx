import { useEffect, useMemo, useRef, useState } from 'react'
import { pathLink, tracks } from './learning.ts'
import { ExperimentCards, LearningIcon } from './learning-pages.tsx'
import { PixelsView, readImage } from './ui.tsx'
import { analyze, rgbAt, sobelAt, sobelPreview, type Pixels } from './vision.ts'

const demoModes = {
  gray: { label: '灰度映射', hint: '看同一像素怎样从三个颜色通道合成一个灰度值。' },
  smooth: { label: '高斯去噪', hint: '查看邻域加权后，局部的灰度变化怎样被平滑。' },
  edge: { label: 'Sobel 梯度', hint: '青色越亮，局部梯度越大。窗框比大片平坦墙面更明显。' },
} as const
type Mode = keyof typeof demoModes

export function SignalDemo() {
  const demo = useRef<HTMLElement>(null)
  const [input, setInput] = useState<Pixels>()
  const [error, setError] = useState(false)
  const [mode, setMode] = useState<Mode>('edge')
  const [progress, setProgress] = useState(52)
  const [playing, setPlaying] = useState(false)
  const [introRan, setIntroRan] = useState(false)
  const [end, setEnd] = useState(80)
  useEffect(() => {
    let current = true
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return
      observer.disconnect()
      readImage('campus-01-b.jpg', 480).then(pixels => {
        if (current) setInput(pixels)
      }).catch(() => { if (current) setError(true) })
    }, { threshold: .15 })
    observer.observe(demo.current!)
    return () => { current = false; observer.disconnect() }
  }, [])
  useEffect(() => {
    if (!input || introRan) return
    setIntroRan(true)
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) setPlaying(true)
  }, [input, introRan])
  useEffect(() => {
    if (!playing || !input) return
    const timer = window.setInterval(() => setProgress(value => Math.min(end, value + .5)), 36)
    return () => window.clearInterval(timer)
  }, [playing, input, end])
  useEffect(() => {
    if (progress >= end) setPlaying(false)
  }, [progress, end])
  const stages = useMemo(() => {
    if (!input) return
    const gray = analyze('tone', input, { method: 'weighted', gamma: 1 }).stages[1]
    const smooth = analyze('filter', gray, { filter: 'gaussian' }).stages[1]
    return { gray, smooth, edge: sobelPreview(smooth) }
  }, [input])
  const active = stages?.[mode]
  const x = Math.round(((input?.width ?? 1) - 1) * progress / 100)
  const y = Math.floor((input?.height ?? 1) * .48)
  const grad = stages ? sobelAt(stages.smooth, { x, y }) : undefined
  const value = !stages || !active || !input ? '—'
    : mode === 'edge' && grad ? 'Gx ' + grad.gx + ' / Gy ' + grad.gy
      : mode === 'smooth' ? 'Y ' + rgbAt(stages.gray, x, y)[0] + ' → ' + rgbAt(active, x, y)[0]
        : 'RGB ' + rgbAt(input, x, y).join('/') + ' → Y ' + rgbAt(active, x, y)[0]
  const selectMode = (next: Mode) => { setPlaying(false); setProgress(52); setMode(next) }
  return <section className="signal-demo" ref={demo} aria-label="实时图像扫描演示">
    <div className="demo-heading">
      <h2>实时图像扫描</h2>
      <div className="demo-modes" role="group" aria-label="算法选择">
        {Object.entries(demoModes).map(([key, { label }]) => <button key={key} onClick={() => selectMode(key as Mode)}
          aria-pressed={mode === key}>{label}</button>)}
      </div>
      <span className="mono">{input ? input.width + ' × ' + input.height + ' px' : '—'}</span>
    </div>
    <div className="scan-window" style={{
      '--scan': progress + '%',
      '--grid-x': 3200 / (input?.width ?? 480) + '%',
      '--grid-y': 3200 / (input?.height ?? 322) + '%',
    } as React.CSSProperties}>
      {error ? <div className="canvas-placeholder" role="alert">无法载入科学馆样例</div> : <>
        <PixelsView pixels={input} label="科学馆输入图像" />
        {active && <div className="scan-output"><PixelsView pixels={active} label={demoModes[mode].label + '输出图像'} /></div>}
        {active && <><div className="scan-reticle" aria-hidden="true" /><span className="scan-line" aria-hidden="true" />
          {progress < 97 && <span className="scan-label scan-input-label">输入</span>}
          {progress > 3 && <span className="scan-label scan-result-label">计算输出</span>}</>}
      </>}
    </div>
    <div className="demo-readout"><span className="mono">({x}, {y}) px</span><strong className="mono">{value}</strong></div>
    <div className="demo-playback">
      <button disabled={!active} onClick={() => {
        if (playing) { setPlaying(false); return }
        if (progress >= 100) setProgress(0)
        setEnd(100)
        setPlaying(true)
      }}>{playing ? '暂停扫描' : '播放扫描'}</button>
      <input type="range" min="0" max="100" step=".5" value={progress} disabled={!active}
        aria-label="扫描位置" onChange={event => { setPlaying(false); setProgress(Number(event.target.value)) }} />
    </div>
    <p>{demoModes[mode].hint}</p>
  </section>
}

function TrackList() {
  return <div className="track-list">
    {tracks.map(track => <a className={'track track-' + track.id} href={pathLink(track.id)} key={track.id}>
      <div className="track-intro">
        <span className="track-icon"><LearningIcon icon={track.icon} /></span>
        <h3>{track.focus}</h3>
      </div>
      <p>{track.name}</p>
      <ul className="track-topics" aria-label="路线概念">{track.topics.map(topic => <li key={topic}>{topic}</li>)}</ul>
      <span className="track-start" aria-hidden="true">查看路线 →</span>
    </a>)}
  </div>
}

export function Home() {
  return <main className="shell home home-landing" id="main-content">
    <section className="hero">
      <div className="hero-copy">
        <h1>计算机视觉可视化平台</h1>
        <p>从同一张校园照片看懂像素、滤波和边缘，再动手完成图像修复、拼接和手写数字识别。</p>
        <div className="actions hero-actions"><a className="primary button" href="#/paths">查看学习路线</a>
          <a className="button" href="#/lab/cnn">体验 CNN 三维</a></div>
      </div>
      <SignalDemo />
    </section>
    <section className="home-section routes-section" aria-labelledby="learning-paths">
      <div className="section-heading"><h2 id="learning-paths">学习路线</h2></div>
      <TrackList />
    </section>
    <section className="home-section catalog" aria-labelledby="experiments">
      <div className="section-heading"><h2 id="experiments">实验模块</h2><a href="#/labs">查看全部实验 →</a></div>
      <ExperimentCards />
    </section>
  </main>
}
