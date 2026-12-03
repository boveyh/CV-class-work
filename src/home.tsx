import { useEffect, useMemo, useRef, useState } from 'react'
import { tracks } from './learning.ts'
import { labs, labOrder } from './labs.ts'
import { asset, PixelsView, readImage } from './ui.tsx'
import { analyze, rgbAt, sobelAt, sobelPreview, type Pixels } from './vision.ts'

const demoModes = {
  gray: { label: '灰度映射', hint: '看同一像素怎样从三个颜色通道合成一个灰度值。' },
  smooth: { label: '高斯去噪', hint: '查看邻域加权后，局部的灰度变化怎样被平滑。' },
  edge: { label: 'Sobel 梯度', hint: '青色越亮，局部梯度越大。窗框比大片平坦墙面更明显。' },
} as const
type Mode = keyof typeof demoModes

function SignalDemo() {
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
      <h2><span className="signal-state" aria-hidden="true" />图像计算演示</h2>
      <span className="mono">{input ? input.width + ' × ' + input.height + ' px' : '—'}</span>
    </div>
    <div className="demo-modes" role="group" aria-label="算法选择">
      {Object.entries(demoModes).map(([key, { label }]) => <button key={key} onClick={() => selectMode(key as Mode)}
        aria-pressed={mode === key}>{label}</button>)}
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

function TrackIcon({ type }: { type: string }) {
  return <svg viewBox="0 0 32 32" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true">
    {type === 'document' ? <path d="M7 3h12l6 6v20H7zM19 3v7h6M11 15h10m-10 5h10m-10 5h6" />
      : type === 'structure' ? <path d="m4 8 10-4 2 11-10 4zM17 17l10-4 2 11-10 4zM8 11l13 9M13 8l13 9M9 16l13 9" />
        : type === 'cnn' ? <path d="M3 7h11v15H3zM7 7v15m3-15v15M3 12h11M3 17h11m3-7h7v12h-7zm10 3h2v9h-2z" />
          : <path d="M4 5h16v16H4zM12 11h16v16H12zM12 11h8v10h-8z" />}
  </svg>
}

function TrackList() {
  return <div className="track-list">
    {tracks.map(track => <article className={'track track-' + track.id} key={track.id}>
      <div className="track-intro">
        <span className="track-icon"><TrackIcon type={track.id} /></span>
        <div><p className="track-focus">{track.focus}</p><h3>{track.name}</h3><p>{track.result}</p></div>
        <a className="button track-start" href={track.href}>开始路线</a>
      </div>
      <ol className="track-flow">
        {track.units.map((unit, index) => <li key={unit.name}><a href={unit.href}>
          <span className="track-step">{index + 1}</span><span><strong>{unit.name}</strong><small>{unit.output}</small></span>
        </a></li>)}
      </ol>
    </article>)}
  </div>
}

export function Home({ paths = false }: { paths?: boolean }) {
  const items = [
    ...labOrder.map(lab => ({ name: labs[lab].title, copy: labs[lab].summary, url: '#/lab/' + lab })),
    { name: 'Sobel 与 Canny', copy: '观察方向梯度、非极大值抑制和强弱边缘连接。', url: '#/lab/edges' },
    { name: '双图拼接', copy: '查看 ORB 匹配、RANSAC 内点、单应投影和融合。', url: '#/lab/splice?sample=campus-01' },
    { name: '三框 NMS', copy: '手算交并比并逐框检查哪一个候选被抑制。', url: '#/lab/nms' },
    { name: 'CNN 三维网格', copy: '沿着网格观察手写数字在各层的变化，点选任意格读取计算值。', url: '#/lab/cnn' },
  ]
  return <main className="shell home" id="main-content">
    {paths ? <header className="paths-heading"><h1>学习路线</h1><p>选择想解决的问题。每个节点标出你将看到的中间结果。</p></header>
      : <section className="hero">
        <div className="hero-copy">
          <h1>计算机视觉<span>可视化平台</span></h1>
          <p>从像素和轮廓出发，做完一次图像修复、拼接或数字分类。拖动、点选，对照算法中每一步的变化。</p>
          <div className="actions hero-actions"><a className="primary button" href="#/paths">查看学习路线</a>
            <a className="button" href="#/lab/cnn">体验 CNN 三维网格</a></div>
        </div>
        <figure className="hero-figure"><img src={asset('vision-arch.webp')} width={1440} height={960}
          alt="赤陶拱门与两块独立展板，分别呈现像素化和线条轮廓" fetchPriority="high" />
          <figcaption>实物、像素与轮廓</figcaption>
        </figure>
      </section>}
    <section className="routes-section" aria-labelledby={paths ? undefined : 'learning-paths'} aria-label={paths ? '全部学习路线' : undefined}>
      {!paths && <div className="section-heading"><h2 id="learning-paths">学习路线</h2><p>从一个问题进入，沿算法步骤找到结果。</p></div>}
      <TrackList />
    </section>
    <section className="catalog" aria-labelledby="experiments">
      <div className="section-heading"><h2 id="experiments">实验目录</h2><p>可以直接打开任意实验。</p></div>
      <div className="catalog-grid">{items.map(item => <a href={item.url} key={item.url} className="catalog-entry">
        <h3>{item.name}</h3><p>{item.copy}</p>
      </a>)}</div>
    </section>
    {!paths && <section className="home-demo">
      <div><h2>同一张图，三种算法</h2>
        <p>切换灰度、高斯和 Sobel，再拖动扫描线，对照同一位置的原图、处理结果和数值。</p></div>
      <SignalDemo />
    </section>}
  </main>
}
