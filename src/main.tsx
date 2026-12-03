import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { labs, labOrder } from './labs.ts'
import { EdgeReplay, NmsLab } from './replay.tsx'
import { Splice } from './splice.tsx'
import { asset } from './ui.tsx'
import { Workbench } from './workbench.tsx'
import type { Lab } from './vision.ts'
import './style.css'

const spliceLink = '#/lab/splice?sample=campus-01'

function Mark() {
  return <svg width="29" height="29" viewBox="0 0 29 29" aria-hidden="true">
    <path d="M1 10V1h9m9 0h9v9m0 9v9h-9m-9 0H1v-9" fill="none" stroke="currentColor" strokeWidth="1.5" />
    <path d="M7 15s3-5 7.5-5S22 15 22 15s-3 5-7.5 5S7 15 7 15Z" fill="none" stroke="currentColor" strokeWidth="1.5" />
    <circle cx="14.5" cy="15" r="2.2" fill="currentColor" />
  </svg>
}

function Home() {
  const items = [
    ...labOrder.map(lab => ({ name: labs[lab].title, copy: labs[lab].summary, url: '#/lab/' + lab })),
    { name: 'Sobel 与 Canny', copy: '从方向梯度到强弱边缘连接的预计算回放。', url: '#/lab/edges' },
    { name: '三框 NMS', copy: '手算交并比，调整门槛，检查保留的候选框。', url: '#/lab/nms' },
  ]
  return <main className="shell home" id="main-content">
    <section className="hero">
      <div className="hero-copy">
        <div className="eyebrow"><span className="live-dot" /> 计算机视觉实验台</div>
        <h1>看见<span>误差</span></h1>
        <p>一张图像，两套参数。<br />从像素到拼接，找出变化发生在哪一步。</p>
        <div className="actions hero-actions"><a className="primary button" href="#/lesson">开始修复讲义 <span>↗</span></a>
          <a className="button" href={spliceLink}>进入双图拼接 <span>↗</span></a></div>
      </div>
      <figure className="hero-board">
        <div className="hero-board-top"><span>讲义样例</span><span>640 × 440 px</span></div>
        <div className="hero-images">
          <div><img src={asset('handout.jpg')} width="640" height="440" alt="有阴影、倾斜且带噪点的讲义样例" /><span>A / 输入</span></div>
          <div><img src={asset('handout-clean.jpg')} width="640" height="440" alt="原始讲义参照" /><span>参考 / 原始排版</span></div>
        </div>
        <figcaption><span>灰度 → 去噪 → 旋正 → 字迹</span><span>讲义修复</span></figcaption>
      </figure>
    </section>
    <section className="catalog" aria-labelledby="experiments">
      <h2 id="experiments">独立实验</h2>
      <div className="catalog-grid">{items.map(item => <a href={item.url} key={item.url} className="catalog-entry">
        <h3>{item.name}<span aria-hidden="true">↗</span></h3><p>{item.copy}</p>
      </a>)}</div>
    </section>
  </main>
}

function route() {
  const hash = location.hash.slice(1) || '/'
  const [path, query] = hash.split('?')
  return { path, query: new URLSearchParams(query), hash }
}

function App() {
  const [current, setCurrent] = useState(route)
  useEffect(() => {
    const change = () => {
      setCurrent(route())
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', change)
    return () => window.removeEventListener('hashchange', change)
  }, [])
  const { path, query, hash } = current
  const lab = path.split('/')[2] as Lab
  const body = path === '/lesson' ? <Workbench key={hash} lab="tone" route />
    : path === '/lab/splice' ? <Splice key={hash} requested={query.get('sample') ?? 'campus-01'} />
    : path === '/lab/edges' ? <EdgeReplay />
    : path === '/lab/nms' ? <NmsLab />
    : path.startsWith('/lab/') && Object.hasOwn(labs, lab) ? <Workbench key={hash} lab={lab} route={false} />
    : <Home />
  return <>
    <header className="site-header"><div className="shell header-inner">
      <a href="#/" className="brand"><Mark /><span>看见误差</span></a>
      <nav aria-label="主导航">
        <a href="#/" aria-current={path === '/' ? 'page' : undefined}>实验首页</a>
        <a href="#/lesson" aria-current={path === '/lesson' ? 'page' : undefined}>讲义路线</a>
        <a href={spliceLink} aria-current={path === '/lab/splice' ? 'page' : undefined}>双图拼接</a>
      </nav>
    </div></header>
    {body}
    <footer className="shell site-footer"><span>看见误差 · 计算机视觉课程实验</span>
      <a href={asset('sources.html')}>样例来源与许可 ↗</a></footer>
  </>
}

createRoot(document.getElementById('root')!).render(<App />)
