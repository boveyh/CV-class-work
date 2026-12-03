import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import type { Pixels, Point } from './vision.ts'

export const asset = (file: string) => import.meta.env.BASE_URL + 'samples/' + file
export const format = (value: number, digits = 1) => value.toFixed(digits)

export async function sampleJson<T>(file: string): Promise<T> {
  const response = await fetch(asset(file))
  if (!response.ok) throw new Error('无法读取样例 ' + file)
  return response.json()
}

export async function readImage(file: string, maxWidth = Infinity) {
  const source = new Image()
  source.src = asset(file)
  await source.decode()
  const canvas = document.createElement('canvas')
  canvas.width = Math.min(maxWidth, source.naturalWidth)
  canvas.height = Math.round(source.naturalHeight * canvas.width / source.naturalWidth)
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height)
  return ctx.getImageData(0, 0, canvas.width, canvas.height)
}

export type Stage = { label: string; hint: string }

export function StageBar({ stages, step, onStep }: { stages: Stage[]; step: number; onStep: (i: number) => void }) {
  const bar = useRef<HTMLDivElement>(null)
  const [playing, setPlaying] = useState(false)
  useEffect(() => {
    if (!playing) return
    const timer = window.setTimeout(() => {
      if (step >= stages.length - 1) setPlaying(false)
      else onStep(step + 1)
    }, 1150)
    return () => window.clearTimeout(timer)
  }, [playing, step, stages.length, onStep])
  useEffect(() => {
    const node = bar.current?.querySelector<HTMLElement>('[aria-current="step"]')
    const container = bar.current
    if (!node || !container) return
    const distance = node.getBoundingClientRect().left - container.getBoundingClientRect().left
    if (distance < 0 || distance + node.offsetWidth > container.clientWidth) {
      container.scrollLeft += distance - (container.clientWidth - node.offsetWidth) / 2
    }
  }, [step])
  return <section className="sequence" aria-label="计算阶段">
    <div className="section-label">
      <span>计算阶段 <small className="stage-counter">{step + 1} / {stages.length}</small></span>
      <button className="text-button" onClick={() => {
        if (!playing && step === stages.length - 1) onStep(0)
        setPlaying(!playing)
      }}>{playing ? '暂停' : '播放阶段'}</button>
    </div>
    <div className="stage-bar" ref={bar}>
      {stages.map((stage, index) => <button key={stage.label} type="button"
        className={index < step ? 'done' : ''}
        aria-current={step === index ? 'step' : undefined} onClick={() => { setPlaying(false); onStep(index) }}>
        <span className="stage-num">{index + 1}</span>{stage.label}
      </button>)}
    </div>
    <div className="stage-footer">
      <p className="stage-note" aria-live={playing ? 'off' : 'polite'}>{stages[step].hint}</p>
      <div className="actions stage-navigation">
        <button disabled={step === 0} onClick={() => { setPlaying(false); onStep(step - 1) }}>上个阶段</button>
        <button disabled={step === stages.length - 1} onClick={() => { setPlaying(false); onStep(step + 1) }}>下个阶段</button>
      </div>
    </div>
  </section>
}

type CanvasProps = {
  pixels?: Pixels
  label: string
  point?: Point
  onPoint?: (point: Point) => void
  neighborhood?: boolean
  zoom?: number
}

export function PixelsView({ pixels, label, point, onPoint, neighborhood, zoom = 1 }: CanvasProps) {
  const ref = useRef<HTMLCanvasElement>(null)
  const width = pixels?.width ?? 640
  const height = pixels?.height ?? 440
  useLayoutEffect(() => {
    if (!pixels || !ref.current) return
    const ctx = ref.current.getContext('2d')!
    ctx.putImageData(new ImageData(new Uint8ClampedArray(pixels.data), width, height), 0, 0)
  }, [pixels, width, height])
  if (!pixels) return <div className="canvas-placeholder" />
  const originX = point ? Math.min(width - width / zoom, Math.max(0, point.x - width / zoom / 2)) : 0
  const originY = point ? Math.min(height - height / zoom, Math.max(0, point.y - height / zoom / 2)) : 0
  const clampPoint = (x: number, y: number) => ({
    x: Math.min(width - 1, Math.max(0, x)), y: Math.min(height - 1, Math.max(0, y)),
  })
  return <div className="image-frame" style={{ aspectRatio: width + '/' + height }}>
    <div className="image-inner" style={{ width: zoom * 100 + '%', height: zoom * 100 + '%',
      left: -originX / width * zoom * 100 + '%', top: -originY / height * zoom * 100 + '%' }}>
      <canvas ref={ref} width={width} height={height} aria-label={label}
        role={onPoint ? 'application' : 'img'} tabIndex={onPoint ? 0 : undefined}
        onPointerDown={onPoint ? event => {
          const bounds = event.currentTarget.getBoundingClientRect()
          onPoint(clampPoint(Math.floor((event.clientX - bounds.left) / bounds.width * width),
            Math.floor((event.clientY - bounds.top) / bounds.height * height)))
          event.currentTarget.focus()
        } : undefined}
        onKeyDown={point && onPoint ? event => {
          const move: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }
          const delta = move[event.key]
          if (!delta) return
          event.preventDefault()
          const stride = event.shiftKey ? 10 : 1
          onPoint(clampPoint(point.x + delta[0] * stride, point.y + delta[1] * stride))
        } : undefined} />
      {point && <span aria-hidden="true" className={'pixel-marker' + (neighborhood ? ' neighborhood' : '')} style={{
        left: (point.x + .5) / width * 100 + '%', top: (point.y + .5) / height * 100 + '%',
        width: neighborhood ? 300 / width + '%' : undefined, height: neighborhood ? 300 / height + '%' : undefined,
      }} />}
    </div>
  </div>
}

export function Panel({ label, side, status, children }: {
  label: string; side?: 'a' | 'b'; status?: string; children: ReactNode
}) {
  return <figure className={'panel' + (side ? ' side-' + side : '')}>
    <figcaption><span>{label}</span>{status && <span className="figure-status" role="status">{status}</span>}</figcaption>
    {children}
  </figure>
}

export function ABTabs({ side, setSide }: { side: 'a' | 'b'; setSide: (side: 'a' | 'b') => void }) {
  return <div className="ab-tabs" aria-label="画布选择">
    <button aria-pressed={side === 'a'} onClick={() => setSide('a')}>A · 基线</button>
    <button aria-pressed={side === 'b'} onClick={() => setSide('b')}>B · 改动</button>
  </div>
}
