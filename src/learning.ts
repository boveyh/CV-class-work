import type { Lab, Parameters } from './vision.ts'

export const spliceLink = '#/lab/splice?sample=campus-01'
export const pathLink = (track: string, step = 0) => '#/paths?track=' + track + '&step=' + (step + 1)
export type LessonId = Lab | 'edges' | 'splice' | 'nms'

type Guide = {
  concept: string
  formula: string
  procedure: string
  evidence: string
  terms: [string, string][]
}

export const guides: Record<LessonId, Guide> = {
  tone: {
    concept: '彩色像素由红、绿、蓝三个数表示。灰度把三通道合成一个亮度值，Gamma 再改变灰度的分布。',
    formula: 'Y = 0.299R + 0.587G + 0.114B　　输出 = 255 × (Y / 255)^γ',
    procedure: '点一处颜色，再将阶段切到灰度。要观察提亮，可用 Gamma 示例把 γ 从 1 调低，并查看映射曲线。',
    evidence: '同一个像素的输入与输出可在右侧逐项核对。γ 小于 1 时，中间灰度上升，黑白端点保持固定。',
    terms: [['通道', 'R、G、B 各自是一张强度图。单看 R 通道时，红分量较大的位置更亮。'],
      ['直方图', '横轴是灰度值，纵向的线越高，具有该灰度的像素越多。微调 Gamma 时，查看曲线上的输入输出，以及对应的灰度分布。']],
  },
  filter: {
    concept: '滤波用邻域信息估计中心像素。高斯给近处更大权重，中值直接选中排序后的中间值。',
    formula: '加权输出 = Σ(像素 × 权重) / Σ权重　　中值输出 = 9 个样本排序后的第 5 项',
    procedure: '先点一处噪点，放大到 4×。把 B 切到中值，进入滤波输出，播放这个像素的局部计算。',
    evidence: '极亮或极暗的孤立值常被中值消除。对照字边，看看三种滤波对细线的影响。',
    terms: [['卷积核', '覆盖输入邻域的一组系数。本实验使用对称的 3×3 核，图像边缘用最近的边缘像素补齐。'],
      ['椒盐噪声', '散落的近白点和近黑点。均值会传播这些极端值，中值依赖大小顺序。']],
  },
  geometry: {
    concept: '旋转会让输出像素对应到输入图上的小数坐标。插值用附近的整数像素估计它的颜色。',
    formula: '输入点 = 逆变换(输出点)　　双线性输出 = Σ(邻点像素 × 面积权重)',
    procedure: '将顺时针角度设为 −7° 旋正样例。看插值差异时，先在 A 里设好缩放，再锁定 A 并改变 B 的插值。',
    evidence: '最近邻可能出现块状台阶。双线性通常更平滑，观察细字笔画和右侧的四邻点权重。',
    terms: [['反向采样', '逐个输出像素回查输入坐标，使输出网格中的每一格都能得到一个值。'],
      ['双线性权重', '设小数偏移为 u 和 v，四项权重为 (1−u)(1−v)、u(1−v)、(1−u)v、uv，总和为 1。']],
  },
  threshold: {
    concept: '分割把像素判为前景或背景。局部阈值随光照变化，形态学用邻域形状处理二值掩膜。',
    formula: 'Y < T 时为前景　　局部 T = 21×21 窗内均值 − 8　　开运算 = 先腐蚀再膨胀',
    procedure: '找一处阴影里的字，比较全局和局部阈值。再重置 B，单独更改形态学操作。',
    evidence: '白色代表提取出的前景。局部阈值可能补回阴影中的字，开运算也可能去掉小于结构元的细笔画。',
    terms: [['阈值', '判断像素属于前景的分界值。全局法只有一个 T，局部法在每个坐标单独估计 T。'],
      ['腐蚀和膨胀', '对 3×3 邻域分别取最小值和最大值。腐蚀缩小白色前景，膨胀扩大白色前景。']],
  },
  edges: {
    concept: '边缘是亮度变化较快的位置。Sobel 测量变化方向，Canny 再细化并连接边缘。',
    formula: '梯度幅值 |G| = √(Gx² + Gy²)　　梯度方向 θ = atan2(Gy, Gx)',
    procedure: '先用 Gx、Gy 比较横向和纵向亮度变化，再依次检查细化、强弱标记和连接。点建筑图可看该处响应。',
    evidence: '竖窗框在横向变化图里更突出。Canny 会删去与强边缘断开的弱响应，部分结构也可能断开。',
    terms: [['非极大值抑制', '在图像梯度方向上保留局部峰值，把宽响应压细。这里比较的是像素梯度。'],
      ['滞后连接', '把强边缘作为种子，只接纳能够沿 8 邻域连到强边缘的弱边缘。']],
  },
  splice: {
    concept: '拼接先判断两张图里的哪些点对应同一位置，再用这些对应估计投影并做融合。',
    formula: '匹配筛选 d₁ / d₂ < r　　重投影残差 e = ‖p参考 − 投影(p待变换)‖₂',
    procedure: '看 ORB 点，再把近邻比值从 0.75 调低，比较 A/B 的筛选数。进入 RANSAC 和投影，检查留下的点能否支持可信结果。',
    evidence: '比值变小通常留下更少的候选。内点太少或集中在一小块时，拼接会停止；合成图可另用 12 个独立点验证。',
    terms: [['ORB 与汉明距离', 'ORB 特征用二值字符串描述局部图案。两串有多少位不同，就是汉明距离。'],
      ['RANSAC 与单应性', '从匹配中抽样拟合一个平面投影，计数离预测足够近的点，再用支持最好的模型。']],
  },
  nms: {
    concept: '检测后处理会遇到同一物体的多个框。NMS 按分数从高到低检查同类框，保留当前可信的代表。',
    formula: 'IoU = 交集面积 ÷ (面积 A + 面积 B − 交集面积)',
    procedure: '先选 P 和 Q 计算交并比，再回到候选阶段逐步执行。对比 IoU 门槛 0.50 和 0.75。',
    evidence: 'P 和 Q 的 IoU 为 2/3。门槛 0.50 时 P 抑制 Q，门槛 0.75 时 Q 也保留。',
    terms: [['分数门槛', '先剔除低于该分数的候选。这个门槛与几何重叠无关。'],
      ['IoU 门槛', '比较当前候选和已保留的同类框，IoU 严格大于门槛时抑制当前候选。']],
  },
}

export const examples: Record<Lab, { label: string; key: string; value: Parameters[string] }> = {
  tone: { label: '试用 Gamma 提亮', key: 'gamma', value: .65 },
  filter: { label: '试用中值去噪', key: 'filter', value: 'median' },
  geometry: { label: '试用 −7° 旋正', key: 'angle', value: -7 },
  threshold: { label: '试用局部阈值', key: 'mode', value: 'local' },
}

export const tracks = [
  {
    id: 'document', name: '从照片恢复字迹', focus: '基础图像处理', href: '#/lesson',
    icon: 'tone' as const, topics: ['灰度', '去噪', '插值', '阈值'],
    result: '把一张偏暗、带噪且倾斜的讲义变成可读的字迹掩膜。',
    units: [
      { name: '灰度与亮度', input: '带阴影的 RGB 图像', compute: '对 RGB 加权求灰度，再用 Gamma 调节中间灰度。', output: '亮度图', href: '#/lab/tone?topic=light' },
      { name: '滤除噪点', input: '仍有椒盐噪点的亮度图', compute: '用同一块 3×3 邻域比较高斯加权、中值排序。', output: '去噪图', href: '#/lab/filter' },
      { name: '旋转与插值', input: '已滤除噪点但仍倾斜的讲义', compute: '沿逆变换回查输入，比较最近邻与双线性取样。', output: '旋正图', href: '#/lab/geometry' },
      { name: '分割与形态学', input: '旋正后的灰度讲义', compute: '以全局或局部阈值提取前景，再检查开运算对细笔画的影响。', output: '字迹掩膜', href: '#/lab/threshold' },
    ],
  },
  {
    id: 'structure', name: '从局部结构到图片拼接', focus: '结构与几何', href: '#/lab/edges',
    icon: 'splice' as const, topics: ['梯度', 'ORB', 'RANSAC', '融合'],
    result: '先观察局部梯度如何描述结构，再用独立的 ORB 特征做匹配与拼接。',
    units: [
      { name: '观察方向梯度', input: '一张校园建筑灰度图', compute: '点选像素计算 Gx、Gy，再看 Canny 如何细化和连接边缘。', output: '边缘图', href: '#/lab/edges' },
      { name: '匹配局部特征', input: '两张有重叠的原始照片', compute: '在两张图上独立提取 ORB，再比较最近与次近描述子的距离。', output: '候选点对', href: spliceLink + '&stage=2' },
      { name: '筛选与投影', input: '通过距离比值筛选的候选点对', compute: '用 RANSAC 找到支持同一平面投影的内点，再检查网格和残差。', output: '单应投影与残差', href: spliceLink + '&stage=4' },
      { name: '检查融合', input: '参考图与已投影到同一坐标系的视图', compute: '对重叠区域等权融合，观察接缝和错位。', output: '校园拼接图', href: spliceLink + '&stage=5' },
    ],
  },
  {
    id: 'detection', name: '从候选框到检测结果', focus: '检测后处理', href: '#/lab/nms?stage=0',
    icon: 'nms' as const, topics: ['置信度', 'IoU', 'NMS'],
    result: '用同一组三个候选框，观察交并比和置信度如何决定保留集合。',
    units: [
      { name: '查看候选', input: '同类候选框 P、Q、R', compute: '读边界坐标、确认分数高低和待检查的顺序。', output: '位置与分数', href: '#/lab/nms?stage=0' },
      { name: '量出重叠', input: '两组候选边界坐标', compute: '求交集和并集的面积，用两者的比值衡量重叠。', output: 'IoU', href: '#/lab/nms?stage=overlap' },
      { name: '逐框筛选', input: '候选分数、IoU 和两个门槛', compute: '按分数顺序比较同类候选，记录每次保留或抑制的依据。', output: '保留框', href: '#/lab/nms?stage=1' },
    ],
  },
  {
    id: 'cnn', name: '从手写像素到数字分类', focus: '神经网络', href: '#/lab/cnn',
    icon: 'cnn' as const, topics: ['卷积', 'ReLU', '池化', 'Softmax'],
    result: '沿三维网格查看每层张量，观察一个手写数字怎样变成分类结果。',
    units: [
      { name: '读入数字', input: '手写笔迹或 UCI 样例', compute: '将笔迹裁切、居中并采样到模型的输入尺寸。', output: '8×8 像素', href: '#/lab/cnn?layer=0' },
      { name: '提取特征', input: '一张 8×8 灰度网格', compute: '在每个位置乘加 3×3 核，比较六个通道的响应。', output: '六张卷积特征图', href: '#/lab/cnn?layer=1' },
      { name: '压缩网格', input: '六张经 ReLU 激活的特征图', compute: '每个 2×2 区域留下一个最大值。', output: '4×4 池化特征', href: '#/lab/cnn?layer=3' },
      { name: '查看分类', input: '六张 4×4 池化特征图', compute: '展开为 96 个值，经全连接和 Softmax 计算十类概率。', output: '十类概率', href: '#/lab/cnn?layer=4' },
    ],
  },
] as const
