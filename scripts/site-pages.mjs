const escape = value => String(value ?? '').replace(/[&<>"']/g, character => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[character])

export function siteHeader(base, active = 'home') {
  const links = [
    ['home', '/', '首页'], ['courses', '/learning-path/', '课程学习'],
    ['experiments', '/#experiments', '实验目录'], ['graph', '/knowledge-graph/', '知识图谱'],
    ['principles', '/principles/', '算法原理'],
  ]
  return `<header class="site-topbar">
    <div class="platform-brand-group"><button id="sidebarToggle" class="platform-menu" type="button" aria-label="展开或收起课程导航" aria-controls="sidebar" aria-expanded="false">
      <svg viewBox="0 0 20 20" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M3 5h14M3 10h14M3 15h14"/></svg></button>
      <a class="platform-brand" href="${base}/"><img src="${base}/coursework/platform-mark.svg" width="34" height="34" alt="">
      <span>计算机视觉可视化平台</span></a></div>
    <nav aria-label="主导航">${links.map(([id, path, label]) => `<a href="${base}${path}"${id === active ? ' aria-current="page"' : ''}>${label}</a>`).join('')}</nav>
    <a class="platform-source" href="https://github.com/boveyh/CV-class-work">项目源码</a>
  </header>`
}

export function siteFooter(base) {
  return `<footer class="platform-footer"><span>计算机视觉可视化平台</span>
    <div><a href="${base}/coursework/">综合实验</a><a href="${base}/CVClass-LICENSE.txt">第三方许可</a></div></footer>`
}

const basics = [
  ['像素与通道', '读懂图像的尺寸、矩阵和颜色通道。', 'level-01-image-basic'],
  ['灰度与直方图', '把颜色转为亮度，观察灰度分布。', 'level-04-histogram'],
  ['卷积与滤波', '用邻域计算理解平滑、去噪和特征。', 'level-05-convolution'],
  ['几何与插值', '旋转图像，比较不同像素取样方法。', 'geometry'],
  ['阈值与形态学', '提取前景，检查细笔画和噪点。', 'level-03-threshold'],
  ['边缘与轮廓', '从亮度变化找到图像中的结构。', 'level-07-edge-detection'],
]

export function homeContent(base, curriculum, scan) {
  const previews = [
    ['边缘检测', '沿 Sobel、细化和连接的顺序观察 Canny。', '/edge-detection/canny/', '/coursework/samples/edge-edges.png'],
    ['特征与拼接', '从两张重叠照片检查对应点和投影。', '/feature-detection/panorama/', '/coursework/samples/campus-01-blend.jpg'],
    ['图像分类', '比较颜色、纹理与深度特征的分类方式。', '/classification-lab/', '/static/assets/img/classification.webp'],
    ['语义分割', '观察图像怎样变成逐像素的类别结果。', '/semantic-segmentation/', '/static/assets/img/semantic-segment.webp'],
  ]
  return `<div class="platform-home">
    <section class="platform-hero" aria-labelledby="platformTitle">
      <div class="platform-hero-copy"><h1 id="platformTitle">计算机视觉<br>可视化平台</h1>
        <p>从一个像素出发，理解图像如何变成特征、结构和识别结果。在每一步计算里，找到看得见的依据。</p>
        <div class="platform-actions"><a class="platform-button primary" href="${base}/learning-path/#level-01-image-basic">从第一课开始</a>
          <a class="platform-button" href="${base}/learning-path/">浏览全部课程</a></div>
        <div class="hero-course-guide"><span>像素与颜色</span><span>特征与结构</span><span>识别与理解</span></div>
      </div>
      <div class="platform-scan">${scan}</div>
    </section>

    <section class="platform-section foundation-section" aria-labelledby="foundationTitle">
      <div class="platform-section-heading"><div><h2 id="foundationTitle">从基础开始</h2><p>按顺序建立概念，再把它们组合成完整实验。</p></div>
        <a href="${base}/learning-path/#world-01">基础课程目录</a></div>
      <ol class="foundation-list">${basics.map(([title, copy, id], index) => `<li><a href="${id === 'geometry' ? base + '/coursework/#/lab/geometry' : base + '/learning-path/#' + id}">
        <span class="foundation-number">${index + 1}</span><h3>${title}</h3><p>${copy}</p></a></li>`).join('')}</ol>
    </section>

    <section class="platform-section" aria-labelledby="curriculumTitle">
      <div class="platform-section-heading"><div><h2 id="curriculumTitle">沿着课程继续探索</h2><p>从基础图像计算到深度视觉、三维几何与多模态。</p></div>
        <a href="${base}/learning-path/">查看完整学习顺序</a></div>
      <div class="curriculum-overview">${curriculum.worlds.map(world => `<section class="curriculum-group"><div class="curriculum-group-heading">
        <h3><a href="${base}/learning-path/#${world.id}">${escape(world.title)}</a></h3><span>${world.levels.length} 节</span></div>
        <p>${escape(world.subtitle)}</p><ul>${world.levels.slice(0, 4).map(level => `<li><a href="${base}/learning-path/#${level.id}">${escape(level.title)}</a></li>`).join('')}</ul>
        <a class="curriculum-more" href="${base}/learning-path/#${world.id}">进入课程</a></section>`).join('')}</div>
    </section>

    <section class="platform-section" id="experiments" aria-labelledby="experimentTitle">
      <div class="platform-section-heading"><div><h2 id="experimentTitle">在实验里理解算法</h2><p>选择一个图像问题，修改参数，检查结果。</p></div>
        <a href="${base}/learning-path/">全部实验入口</a></div>
      <div class="experiment-previews">${previews.map(([title, copy, route, image]) => `<a class="experiment-preview" href="${base}${route}">
        <figure><img src="${base}${image}" alt="${title}实验示例" loading="lazy" width="400" height="220"></figure>
        <div><h3>${title}</h3><p>${copy}</p><span>打开实验</span></div></a>`).join('')}</div>
    </section>
    <section class="platform-knowledge"><div><h2>把知识连起来</h2><p>从概念关系中找到先修知识，或在原理文档中回看公式与计算过程。</p></div>
      <div class="platform-actions"><a class="platform-button" href="${base}/knowledge-graph/">探索知识图谱</a>
        <a class="platform-button" href="${base}/principles/">阅读算法原理</a></div></section>
  </div>`
}

const practice = {
  'level-03-threshold': ['把灰度、滤波、旋转和分割组合起来，恢复一张偏暗讲义的字迹。', '/coursework/#/lesson', '综合实验 · 恢复讲义字迹'],
  'level-12-matching-panorama': ['使用校园照片比较匹配、RANSAC 内点和投影残差，再检查拼接的接缝。', '/coursework/#/lab/splice?sample=campus-01', '综合实验 · 校园双图拼接'],
  'level-15-digit-recognition': ['点选三维网格中的一格，核对卷积乘积、激活值和池化来源。', '/coursework/#/lab/cnn', '综合实验 · 手写数字三维网格'],
  'level-17-yolo-postprocess': ['在三个候选框之间手算 IoU，再观察门槛怎样改变保留集合。', '/coursework/#/lab/nms', '综合实验 · 三框 NMS'],
}

export function courseContent(base, curriculum) {
  const levels = curriculum.worlds.flatMap(world => world.levels.map(level => ({ ...level, world: world.title })))
  return `<section class="platform-course-page">
    <header class="course-page-heading"><h1>课程学习</h1><p>按章节学习概念、检查输入与输出，然后进入对应的可视化实验。</p></header>
    <div class="course-layout">
      <aside class="course-directory" aria-label="课程章节"><label for="courseSearch">查找课程</label>
        <input id="courseSearch" type="search" placeholder="搜索概念或算法" autocomplete="off">
        <p class="course-search-status" role="status" hidden></p>
        ${curriculum.worlds.map((world, index) => `<details class="course-world" id="${world.id}"${index === 0 ? ' open' : ''}><summary>${escape(world.title)}<span>${world.levels.length}</span></summary>
          <nav aria-label="${escape(world.title)}章节">${world.levels.map(level => `<a href="#${level.id}" data-lesson-link="${level.id}" data-search="${escape(level.title + ' ' + level.keywords.join(' '))}">
            <span>${escape(level.number)}</span>${escape(level.title)}</a>`).join('')}</nav></details>`).join('')}
      </aside>
      <div class="course-reading" aria-live="polite">${levels.map((level, index) => {
        const exercise = practice[level.id]
        return `<article class="course-lesson" data-lesson="${level.id}"${index ? ' hidden' : ''}>
          <p class="course-breadcrumb">${escape(level.world)} / 第 ${escape(level.number)} 课</p>
          <h2>${escape(level.title)}</h2><p class="course-intro">${escape(level.subtitle)}</p>
          <section class="course-task"><h3>这一课要理解什么</h3><p>${escape(level.task)}</p></section>
          <dl class="course-computation"><div><dt>输入</dt><dd>${escape(level.input)}</dd></div>
            <div><dt>核心计算</dt><dd>${escape(level.compute)}</dd></div><div><dt>输出</dt><dd>${escape(level.output)}</dd></div></dl>
          <section class="course-concepts"><h3>关键概念</h3><ul>${level.keywords.map(keyword => `<li>${escape(keyword)}</li>`).join('')}</ul>
            ${level.prerequisites?.length ? `<p>先修知识 · ${level.prerequisites.map(escape).join('、')}</p>` : '<p>可以从这一课开始学习。</p>'}</section>
          ${level.metrics?.length ? `<section class="course-observation"><h3>在实验中观察</h3><p>${level.metrics.map(escape).join('、')}。</p></section>` : ''}
          <div class="platform-actions course-entry"><a class="platform-button primary" href="${base}${level.route}/">进入可视化实验</a>
            <a class="platform-button" href="${base}/principles/">查看算法原理</a></div>
          ${exercise ? `<section class="course-practice"><h3>${exercise[2]}</h3><p>${exercise[0]}</p><a href="${base}${exercise[1]}">开始综合实验</a></section>` : ''}
          ${level.id === 'level-05-convolution' ? `<p class="course-extra">继续了解图像的空间变化，可以进入<a href="${base}/coursework/#/lab/geometry">几何变换与插值实验</a>。</p>` : ''}
          <nav class="course-pagination" aria-label="课程翻页">${index ? `<a href="#${levels[index - 1].id}"><small>上一课</small>${escape(levels[index - 1].title)}</a>` : '<span></span>'}
            ${index < levels.length - 1 ? `<a href="#${levels[index + 1].id}"><small>下一课</small>${escape(levels[index + 1].title)}</a>` : `<a href="${base}/knowledge-graph/"><small>继续探索</small>知识图谱</a>`}</nav>
        </article>`
      }).join('')}</div>
    </div></section>`
}
