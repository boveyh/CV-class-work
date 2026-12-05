import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { labs } from './labs.ts'
import { Home, SignalDemo } from './home.tsx'
import { ExperimentDirectory, LearningPaths } from './learning-pages.tsx'
import { EdgeReplay, NmsLab } from './replay.tsx'
import { Splice } from './splice.tsx'
import { asset } from './ui.tsx'
import { Workbench } from './workbench.tsx'
import type { Lab } from './vision.ts'
import './style.css'

const CnnLab = lazy(async () => ({ default: (await import('./cnn-lab.tsx')).CnnLab }))

function Mark() {
  return <svg width="29" height="29" viewBox="0 0 29 29" aria-hidden="true">
    <path d="M1 10V1h9m9 0h9v9m0 9v9h-9m-9 0H1v-9" fill="none" stroke="currentColor" strokeWidth="1.5" />
    <path d="M7 15s3-5 7.5-5S22 15 22 15s-3 5-7.5 5S7 15 7 15Z" fill="none" stroke="currentColor" strokeWidth="1.5" />
    <circle cx="14.5" cy="15" r="2.2" fill="currentColor" />
  </svg>
}

function route() {
  const hash = location.hash.slice(1) || '/'
  const [path, query] = hash.split('?')
  return { path, query: new URLSearchParams(query), hash }
}

function App() {
  const [current, setCurrent] = useState(route)
  const previousPath = useRef(current.path)
  useEffect(() => {
    const change = () => {
      const next = route()
      if (next.path !== '/paths' || previousPath.current !== '/paths') window.scrollTo(0, 0)
      previousPath.current = next.path
      setCurrent(next)
    }
    window.addEventListener('hashchange', change)
    return () => window.removeEventListener('hashchange', change)
  }, [])
  const { path, query, hash } = current
  if (path === '/scan') return <main className="embedded-scan"><SignalDemo /></main>
  const lab = path.split('/')[2] as Lab
  const body = path === '/paths' ? <LearningPaths trackId={query.get('track')} requestedStep={query.get('step')} />
    : path === '/labs' ? <ExperimentDirectory />
    : path === '/lesson' ? <Workbench key={hash} lab="tone" route />
    : path === '/lab/splice' ? <Splice key={hash} requested={query.get('sample') ?? 'campus-01'} requestedStage={query.get('stage')} />
    : path === '/lab/edges' ? <EdgeReplay />
    : path === '/lab/nms' ? <NmsLab key={hash} requestedStage={query.get('stage')} />
    : path === '/lab/cnn' ? <Suspense fallback={<main className="shell lab-page"><div className="canvas-placeholder" role="status">正在打开三维网格实验…</div></main>}>
      <CnnLab key={hash} requestedLayer={query.get('layer')} />
    </Suspense>
    : path.startsWith('/lab/') && Object.hasOwn(labs, lab) ? <Workbench key={hash} lab={lab} route={false} initialTheme={query.get('topic')} />
    : <Home />
  return <>
    <header className="site-header"><div className="shell header-inner">
      <a href="#/" className="brand"><Mark /><span>计算机视觉可视化平台</span></a>
      <nav aria-label="主导航">
        <a href="#/" aria-current={path === '/' ? 'page' : undefined}>首页</a>
        <a href="#/paths" aria-current={path === '/paths' ? 'page' : path === '/lesson' ? 'true' : undefined}>学习路线</a>
        <a href="#/labs" aria-current={path === '/labs' ? 'page' : path.startsWith('/lab/') ? 'true' : undefined}>实验目录</a>
      </nav>
      <a className="header-source" href="https://github.com/boveyh/CV-class-work">项目源码
        <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true">
          <path d="M6 3h7v7M13 3 6 10m5 1v2H3V5h2" />
        </svg>
      </a>
    </div></header>
    {body}
    <footer className="shell site-footer"><span>计算机视觉可视化平台</span>
      <a href={asset('sources.html')}>样例来源与许可 ↗</a></footer>
  </>
}

createRoot(document.getElementById('root')!).render(<App />)
