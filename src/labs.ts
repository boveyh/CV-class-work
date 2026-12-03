import type { Lab, Parameters } from './vision.ts'
import type { Stage } from './ui.tsx'

type Control = { key: string; label: string } & (
  { options: [string, string][] } | { min: number; max: number; step: number; unit?: string }
)
type LabInfo = {
  title: string
  summary: string
  task: string
  sample: string
  defaults: Parameters
  controls: Control[]
  stages: Stage[]
}

export const labs: Record<Lab, LabInfo> = {
  tone: {
    title: '像素与亮度',
    summary: 'RGB 通道描述颜色。灰度化用加权公式合并通道，Gamma 曲线则重映射灰度。',
    task: '找出加权灰度接近的两个色块。切换到亮度主题，让偏暗的楼栋编号变得可读。',
    sample: 'sign.jpg',
    defaults: { method: 'weighted', gamma: 1 },
    controls: [
      { key: 'method', label: '通道与灰度', options: [['weighted', '加权灰度'], ['equal', '等权灰度'], ['red', 'R 通道'], ['green', 'G 通道'], ['blue', 'B 通道']] },
      { key: 'gamma', label: 'Gamma', min: .35, max: 2.5, step: .05 },
    ],
    stages: [
      { label: '输入', hint: '选择一个像素，比较 RGB、等权灰度与加权灰度。' },
      { label: '通道与灰度', hint: '对照同一点在两组中的灰度读数。' },
      { label: 'Gamma 映射', hint: '拖动 Gamma，观察同一像素在映射曲线和直方图中的位置。' },
    ],
  },
  filter: {
    title: '卷积与去噪',
    summary: '均值和高斯对邻域加权，中值把邻域像素排序后取中间值。',
    task: '点选一个亮噪点，核对 3 × 3 邻域、中值排序和输出。再找一处字边比较结果。',
    sample: 'handout.jpg',
    defaults: { filter: 'gaussian' },
    controls: [{ key: 'filter', label: '去噪算法', options: [['gaussian', '高斯 3 × 3'], ['mean', '均值 3 × 3'], ['median', '中值 3 × 3']] }],
    stages: [
      { label: '灰度输入', hint: '画布上标出当前像素的 3 × 3 邻域，边界采用边缘复制。' },
      { label: '滤波输出', hint: '检查噪点与细笔画。切换到中值，观察同一邻域排序。' },
    ],
  },
  geometry: {
    title: '几何与插值',
    summary: '把输出像素反向映射到输入图，再用最近邻或双线性插值取样。',
    task: '将倾斜的讲义旋正。在两个画布的相同位置观察未落在像素中心的采样点。',
    sample: 'handout.jpg',
    defaults: { angle: 0, zoom: 1, interpolation: 'bilinear' },
    controls: [
      { key: 'angle', label: '顺时针旋转', min: -90, max: 90, step: 1, unit: '°' },
      { key: 'zoom', label: '几何缩放', min: .65, max: 2, step: .05, unit: '×' },
      { key: 'interpolation', label: '插值方式', options: [['bilinear', '双线性（四邻点）'], ['nearest', '最近邻（单点）']] },
    ],
    stages: [
      { label: '输入', hint: '纸面向右倾斜约 7°，尝试负角度旋正。' },
      { label: '反向采样结果', hint: '选择输出像素。观察右侧由输出点指向输入采样点的箭头。' },
    ],
  },
  threshold: {
    title: '阈值分割',
    summary: '全局阈值用同一分界值，局部阈值用 21 × 21 窗口均值减 8 估计分界。',
    task: '检查阴影区域的字迹，再切换固定 3 × 3 形态学操作，看看哪些细笔画消失。',
    sample: 'handout.jpg',
    defaults: { mode: 'global', threshold: 93, morphology: 'none' },
    controls: [
      { key: 'mode', label: '阈值方式', options: [['global', '全局阈值'], ['local', '局部阈值']] },
      { key: 'threshold', label: '全局灰度阈值', min: 0, max: 255, step: 1 },
      { key: 'morphology', label: '形态学', options: [['none', '原掩膜'], ['erode', '腐蚀'], ['dilate', '膨胀'], ['open', '开运算']] },
    ],
    stages: [
      { label: '灰度输入', hint: '找到阴影最重的字迹，与亮处的字迹比较。' },
      { label: '二值掩膜', hint: '灰度低于阈值的像素记为白色前景。' },
      { label: '形态学结果', hint: '开运算先腐蚀后膨胀。对比散点和字边。' },
    ],
  },
}

export const labOrder: Lab[] = ['tone', 'filter', 'geometry', 'threshold']
