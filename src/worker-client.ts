import { useCallback, useEffect, useRef } from 'react'

type Pending<T> = { resolve: (result: T) => void; reject: (error: Error) => void; timeout: number }

export function useTaskWorker<T>(createWorker: () => Worker) {
  const factory = useRef(createWorker)
  const worker = useRef<Worker | undefined>(undefined)
  const sequence = useRef(0)
  const pending = useRef(new Map<number, Pending<T>>())
  const stop = useCallback((error: Error) => {
    worker.current?.terminate()
    worker.current = undefined
    for (const request of pending.current.values()) {
      window.clearTimeout(request.timeout)
      request.reject(error)
    }
    pending.current.clear()
  }, [])
  useEffect(() => () => stop(new Error('计算任务已关闭')), [stop])
  return useCallback((payload: object) => new Promise<T>((resolve, reject) => {
    if (!worker.current) {
      worker.current = factory.current()
      worker.current.onmessage = ({ data }: MessageEvent<{ id: number; result: T; error?: string }>) => {
        const request = pending.current.get(data.id)
        if (!request) return
        pending.current.delete(data.id)
        window.clearTimeout(request.timeout)
        if (data.error) request.reject(new Error(data.error))
        else request.resolve(data.result)
      }
      worker.current.onerror = event => stop(new Error(event.message || '无法启动计算 Worker'))
    }
    const id = ++sequence.current
    const timeout = window.setTimeout(() => stop(new Error('计算等待超时')), 15_000)
    pending.current.set(id, { resolve, reject, timeout })
    worker.current.postMessage({ ...payload, id })
  }), [stop])
}
