# 计算机视觉可视化平台

首页与课程目录采用本站的白色、石墨灰和橙色视觉设计。首页从六个基础入口展开完整课程体系，课程页提供 40 节课程的章节导航、搜索、输入输出说明、实验入口和前后课翻页。讲义修复、校园拼接、NMS 和手写数字综合实验接入对应章节。

课程内容、知识图谱、算法原理和主要实验基于 [CVClass](https://github.com/blinkfy/CVClass) 的静态发布版。上游固定为 `07e974759fb63439ce822d79a2075ad850b25fcf`，源码与素材存放在 `vendor/CVClass` 子模块中。构建保留 CVClass 的 MIT 许可证、各素材包的署名文件及第三方库许可证。中文字体采用随站发布的 Noto Sans SC 子集，许可证位于 `public/fonts/OFL.txt`。

本站作业工作台可从主站侧栏或首页底部进入，发布路径为 `/coursework/`。沿一张偏暗、倾斜的讲义理解灰度、去噪、旋正和分割，再用双图拼接观察匹配误差、投影与融合。四个入门实验可独立打开，另有 Sobel / Canny 预计算回放与三框 NMS。

## 本站作业路线

- **从照片恢复字迹**。按灰度与提亮、去噪、旋正、分割的顺序处理一张讲义。每个步骤都能比较 A/B，并把 B 的输出传到下一步。
- **从局部结构到图片拼接**。在建筑图上点选像素理解 Sobel 方向梯度，逐步回放 Canny，然后进入 ORB 点对匹配、RANSAC 与单应投影实验。Canny 的输出用于讲解局部结构，ORB 实验以原始两图独立计算特征。
- **从候选框到检测结果**。用同一组三框查看位置与分数、手算 IoU，再逐框播放 NMS 决策。
- **从手写像素到数字分类**。在可旋转、缩放和点选的三维场景中，观察 8×8 输入、六通道卷积、ReLU、最大池化和十类分类。支持浏览器手写、前向播放与反向梯度。

首页首屏可操作本站的真实扫描演示，浏览器计算灰度、高斯和 Sobel 输出，支持暂停和拖动位置。作业工作台的学习路线页可预览每步的输入、计算和输出，实验目录可按算法搜索。入门工作台可以撤销和重做 B 参数，卷积局部计算与实验阶段都能逐步回看。

## 运行

使用 Node.js 24。

```powershell
git submodule update --init
npm ci
npm run dev
npm test
npm run build
```

`npm run dev` 将组装生产目录 `dist` 并在 5173 端口提供预览网页。只调试作业工作台时可运行 `npm run dev:coursework`。作业工作台的图片、样例 JSON、Worker 和 OpenCV.js 随站发布，支持通过本地 HTTP 离线运行。CVClass 的部分模块按其发布版配置加载 CDN 脚本或远程模型。

```powershell
py -m http.server 8000 --bind 127.0.0.1 --directory dist
```

浏览器打开 [本地拼接深链接](http://127.0.0.1:8000/coursework/#/lab/splice?sample=campus-01)。使用本地 HTTP 让模块和 Worker 得到正确的同源加载环境。

## CNN 模型

CNN 使用 [UCI Optical Recognition of Handwritten Digits](https://doi.org/10.24432/C50P49) 官方划分，3,823 张训练图像和 1,797 张测试图像。随站模型在官方测试集识别正确 1,741 张，准确率 96.9%。自由手写有独立的裁剪和缩放预处理，测试集准确率只描述 UCI 样本。反向模式展示指定数字的分类分数对各层张量的导数，使用固定权重。浏览器关闭 WebGL 时仍可查看二维张量和公式。

```powershell
py scripts/train_digit_model.py optical-recognition-of-handwritten-digits.zip
```

训练脚本使用 PyTorch 与 NumPy，输入为 UCI 发布的原始 ZIP。构建和运行网站只需随包存放的 JSON 权重及样例。

## 答辩步骤

1. 从讲义路线开始。进入 Gamma 映射阶段，在 B 调低 Gamma 后用 B 的最终输出进入去噪。对比高斯和中值，再返回上一项，检查是否停在 Gamma 映射阶段。
2. 打开双图拼接的校园预设，保留 A 默认参数，只改 B 的近邻比值。查看筛选数、RANSAC 内点、投影矢量和融合结果。
3. 切到无重叠预设，查看算法停在哪一步。随后在受控合成图中展开 12 个独立检查点的残差。切换「预计算回放」可查看一套由 Python OpenCV 生成的固定结果。
4. 打开三框 NMS。分数门槛 0.60 时，从 IoU 0.50 调到 0.75，保留集合由 P、R 变为 P、Q、R。随后把分数门槛提高到 0.80，确认只剩 P。
5. 打开 CNN 三维网格，切到样例 8。从输入层开始播放，在卷积格子核对九项乘积，再切换反向梯度并选择目标数字，观察梯度经过最大池化和 ReLU 时保留在哪些位置。

## 样例与实现

校园样例使用两张有明确许可的中国海洋大学科学馆实拍。来源、许可和加工说明见 [样例来源](public/samples/sources.html)。讲义、路牌、合成几何图案和 NMS 三框为项目自制。

实时拼接在 Worker 中使用 OpenCV.js 4.12.0，缓存当前图对的 ORB 特征。默认参数为汉明距离近邻比值 0.75、RANSAC 阈值 3 px。合成检查点独立于特征匹配。重叠处等权融合。

预计算图与匹配数据由 `scripts/generate_samples.py` 生成，软件依赖为 Python OpenCV、NumPy 和 Pillow。生成合成真值时，缩放包含像素中心偏移。

```powershell
py scripts/generate_samples.py science-a.jpg --alternate science-b.jpg --other sculpture.jpg
```

## 验收记录

本机通过静态 HTTP 子路径测试生产包，浏览器只允许访问本地服务。Chrome 和 Edge 的拼接深链接能直接打开并刷新到校园预设的第一阶段。

| 项目 | 单次本机实测 |
| --- | --- |
| 640 px 中值滤波 | 约 38 ms |
| 960 px 校园图对改动近邻比值 | Chrome 123 ms，Edge 125 ms |
| 校园图对 OpenCV.js 加载及初始化 | Chrome 552 ms，Edge 527 ms |
| 受控合成图默认设置 | 12 个检查点中位误差 0.15 px |

算法耗时取自 Worker。加载及初始化时间含本地 OpenCV.js 脚本读取。答辩电脑的计时需在现场复测。

## GitHub Pages

`.github/workflows/pages.yml` 中的 GitHub Actions 在 `main` 更新后签出 CVClass 子模块、构建并发布。主站路径由构建时的 `CVCLASS_BASE_PATH` 控制，Pages 工作流将其设为仓库名。作业工作台继续使用 Vite 相对 base 和 Hash 路由，旧的 `/#/lab/…` 等入口会跳到 `/coursework/`。

[主站](https://boveyh.github.io/CV-class-work/) · [Pages 作业拼接入口](https://boveyh.github.io/CV-class-work/coursework/#/lab/splice?sample=campus-01)
