export type Box = { id: string; label: string; bounds: readonly [number, number, number, number]; score: number }

export function boxIou(a: Box, b: Box) {
  const [x1, y1] = [Math.max(a.bounds[0], b.bounds[0]), Math.max(a.bounds[1], b.bounds[1])]
  const [x2, y2] = [Math.min(a.bounds[2], b.bounds[2]), Math.min(a.bounds[3], b.bounds[3])]
  const intersection = Math.max(0, x2 - x1) * Math.max(0, y2 - y1)
  const area = ([left, top, right, bottom]: Box['bounds']) => (right - left) * (bottom - top)
  const union = area(a.bounds) + area(b.bounds) - intersection
  return { bounds: [x1, y1, x2, y2], intersection, union, iou: union > 0 ? intersection / union : 0 }
}

export type NmsDecision = { box: Box; reason: 'score' | 'overlap' | 'keep'; by?: Box; iou?: number }

export function traceNms(boxes: Box[], scoreThreshold: number, overlapThreshold: number): NmsDecision[] {
  const candidates = [...boxes].sort((a, b) => b.score - a.score)
  const kept: Box[] = []
  return candidates.map(box => {
    if (box.score < scoreThreshold) return { box, reason: 'score' }
    for (const winner of kept) {
      if (winner.label !== box.label) continue
      const { iou } = boxIou(winner, box)
      if (iou > overlapThreshold) return { box, reason: 'overlap', by: winner, iou }
    }
    kept.push(box)
    return { box, reason: 'keep' }
  })
}

export function nms(boxes: Box[], scoreThreshold: number, overlapThreshold: number) {
  return traceNms(boxes, scoreThreshold, overlapThreshold).filter(item => item.reason === 'keep').map(item => item.box)
}
