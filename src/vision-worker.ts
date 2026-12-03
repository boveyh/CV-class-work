import { analyze, type Lab, type Parameters, type Pixels } from './vision.ts'

self.onmessage = ({ data }: MessageEvent<{ id: number; lab: Lab; input: Pixels; params: Parameters }>) => {
  try {
    const result = analyze(data.lab, data.input, data.params)
    const transfer = [...new Set(result.stages.map(stage => stage.data.buffer))]
    self.postMessage({ id: data.id, result }, { transfer })
  } catch (error) {
    self.postMessage({ id: data.id, error: String(error) })
  }
}
