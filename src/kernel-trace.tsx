import { useEffect, useState } from 'react'
import { kernels, type Point } from './vision.ts'

export function KernelTrace({ values, filter, point }: { values: number[]; filter: string; point: Point }) {
  const [index, setIndex] = useState(8)
  const [playing, setPlaying] = useState(false)
  const median = filter === 'median'
  const divisor = filter === 'mean' ? 9 : 16
  const weights = filter === 'mean' ? kernels.mean : kernels.gaussian
  const ordered = values.map((value, i) => ({ value, i })).sort((a, b) => a.value - b.value)
  useEffect(() => {
    if (!playing) return
    const timer = window.setTimeout(() => {
      if (index >= 8) setPlaying(false)
      else setIndex(index + 1)
    }, 410)
    return () => window.clearTimeout(timer)
  }, [playing, index])
  const accumulated = values.slice(0, index + 1).reduce((total, value, i) => total + value * weights[i], 0)
  const active = median ? ordered[index].i : index
  return <div className="kernel-trace" role="group" aria-label="当前像素的逐项计算">
    <div className="trace-heading"><h3>局部计算 <span className="mono">({point.x}, {point.y})</span></h3><button onClick={() => {
      if (!playing) setIndex(0)
      setPlaying(!playing)
    }}>{playing ? '暂停计算' : '播放计算'}</button></div>
    <div className="kernel-observation">
      <div><p>输入邻域</p><div className="matrix">{values.map((value, i) =>
        <span key={i} data-active={i === active}>{value}</span>)}</div></div>
      <div><p>{median ? '从小到大排序' : '卷积核权重'}</p><div className="matrix">
        {(median ? ordered.map(entry => entry.value) : weights).map((value, i) =>
          <span key={i} data-active={i === index} data-result={median && i === 4}>{value}</span>)}
      </div></div>
    </div>
    <label className="control trace-range"><span>{median ? '排序位置' : '累加位置'} <output>{index + 1} / 9</output></span>
      <input type="range" aria-label={median ? '排序位置' : '累加位置'} min={1} max={9} value={index + 1}
        onChange={event => { setPlaying(false); setIndex(Number(event.target.value) - 1) }} /></label>
    <p className="trace-value mono">{median
      ? index >= 4 ? '取第 5 项，输出 ' + ordered[4].value : '第 ' + (index + 1) + ' 项 = ' + ordered[index].value + '，继续到第 5 项'
      : index === 8 ? 'Σ = ' + accumulated + '，除以 ' + divisor + ' → ' + Math.round(accumulated / divisor)
        : values[index] + ' × ' + weights[index] + ' = ' + values[index] * weights[index] + '，累计 ' + accumulated}</p>
  </div>
}
