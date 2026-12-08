import { copyFile, cp, mkdir, readFile, readdir, rename, writeFile } from 'node:fs/promises'
import { basename, dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createHash } from 'node:crypto'
import { courseContent, homeContent, siteFooter, siteHeader } from './site-pages.mjs'

const root = fileURLToPath(new URL('../', import.meta.url))
const source = join(root, 'vendor', 'CVClass')
const docs = join(source, 'docs')
const output = join(root, 'dist')
const base = process.env.CVCLASS_BASE_PATH || ''
if (base && !/^\/(?:[\w.-]+\/)*[\w.-]+$/.test(base)) {
  throw new Error('CVCLASS_BASE_PATH must be an absolute URL path without a trailing slash.')
}

const manifest = await readFile(join(docs, 'build-manifest.json'), 'utf8').catch(error => {
  if (error.code !== 'ENOENT') throw error
  throw new Error('Checkout CVClass first with git submodule update --init.')
})
const pages = new Set(JSON.parse(manifest).pages.map(page => page.output))
pages.delete('about-author/index.html')
pages.add('404.html')

const excluded = new Set([
  'about-author',
  'static/assets/author',
  'static/css/pages/author.css',
  'static/js/pages/author.js',
  'static/js/vendor/hls.min.js',
  'static/js/core/ai_assistant.js',
  'static_ai_assistant.js',
].map(path => join(docs, path)))

const coursework = join(output, 'coursework')
const ownBuild = await readdir(output)
await mkdir(coursework)
await Promise.all(ownBuild.map(name => rename(join(output, name), join(coursework, name))))
await cp(docs, output, {
  recursive: true,
  filter: path => !excluded.has(path) &&
    (dirname(path) !== docs || !/(?:\.py$|^README\.md$|^build-manifest\.json$)/.test(basename(path))),
})
await Promise.all([
  copyFile(join(source, 'LICENSE'), join(output, 'CVClass-LICENSE.txt')),
  copyFile(join(root, 'scripts', 'cvclass-overrides.css'), join(output, 'cvclass-overrides.css')),
  copyFile(join(root, 'scripts', 'site-client.js'), join(output, 'site-client.js')),
])
const siteVersion = createHash('sha256')
  .update(await readFile(join(output, 'cvclass-overrides.css')))
  .update(await readFile(join(output, 'site-client.js')))
  .digest('hex').slice(0, 12)

const title = '计算机视觉可视化平台'
const curriculum = JSON.parse(await readFile(join(docs, 'static/assets/data/cv_quest_map.json'), 'utf8'))
const courseworkLink = `<a href="${base}/coursework/">本站课程作业实验</a>`
const scanFrame = `<iframe class="cvclass-scan-frame" src="${base}/coursework/#/scan"
                title="校园照片实时扫描演示" height="420"></iframe>`

// Recolor interface styles while keeping numerical color maps in experiment scripts.
const palette = {
  '#2563eb': '#c84920', '#1d5cff': '#c84920', '#1d63f2': '#c84920', '#3b82f6': '#c84920',
  '#1d4ed8': '#a13a17', '#1e40af': '#a13a17', '#1055de': '#a13a17', '#1056e8': '#c84920',
  '#eff6ff': '#f4f6f8', '#eef6ff': '#f4f6f8', '#dbeafe': '#fff1e9', '#f0f7ff': '#f4f6f8',
}
const cssDirectory = join(output, 'static/css')
for (const name of await readdir(cssDirectory, { recursive: true })) {
  if (!name.endsWith('.css')) continue
  const file = join(cssDirectory, name)
  const css = await readFile(file, 'utf8')
  await writeFile(file, css.replace(/#[a-f\d]{6}\b/gi, color => palette[color.toLowerCase()] ?? color))
}

for (const name of pages) {
  const file = join(output, name)
  const original = await readFile(file, 'utf8')
  // CVClass includes a learning path alias generated for root hosting.
  const rebased = original.includes('window.CVCLASS_BASE_PATH = "";')
    ? original.replace(/((?:href|src|poster|data-[\w-]+)=["'])\/(?!\/)/g, (_, attribute) => attribute + base + '/')
      .replace('window.CVCLASS_BASE_PATH = "";', `window.CVCLASS_BASE_PATH = ${JSON.stringify(base)};`)
    : original.replace(/(["'(])\/CVClass(?=[/"')?#])/g, (_, prefix) => prefix + base)
  let html = rebased
    .replace(/^[ \t]*<a\b[^>\n]*href="[^"\n]*\/about-author\/?"[^>\n]*>[^<]*<\/a>\r?\n/gm, '')
    .replace(/^[ \t]*window\.CVCLASS_AI_ENABLED\s*=\s*true;\r?\n/gm, '')
    .replace(/^[ \t]*<script src="[^"\n]*\/(?:ai_assistant|html2canvas\.min)\.js[^"\n]*"><\/script>\r?\n/gm, '')
    .replaceAll('<strong>计算机视觉教学平台</strong>', `<strong>${title}</strong>`)
    .replaceAll('aria-label="计算机视觉教学平台首页"', `aria-label="${title}首页"`)
    .replaceAll('>CV Lab</span>', '>课程导航</span>')
    .replace('class="github-button" href="https://github.com/blinkfy/CVClass"', 'class="github-button" href="https://github.com/boveyh/CV-class-work"')
    .replace('<div class="sidebar-category">学习入口</div>', '<div class="sidebar-category">学习入口</div>' + courseworkLink)

  if (name === 'principles/index.html') {
    html = html.replace('link.href = path;', 'link.href = window.cvclassUrl("/" + path);')
  }

  const isHome = name === 'index.html' || name === '404.html'
  const isCourse = name.startsWith('learning-path/')
  const active = isHome ? 'home' : isCourse ? 'courses' : name.startsWith('knowledge-graph/') ? 'graph'
    : name.startsWith('principles/') ? 'principles' : 'experiments'
  html = html.replace(/<header class="site-header"[\s\S]*?<\/header>/, '')
    .replace(/<button id="sidebarToggle"[\s\S]*?<\/button>/, '')
    .replace(/<body class="([^"]*)">/, (_, classes) => `<body class="${classes} site-theme">${siteHeader(base, active)}`)
    .replace('</head>', `<link rel="stylesheet" href="${base}/cvclass-overrides.css?v=${siteVersion}"></head>`)
    .replace(/<link rel="icon" href="[^"]*">/, `<link rel="icon" href="${base}/coursework/platform-mark.svg" type="image/svg+xml">`)
    .replace('</body>', `${siteFooter(base)}<script type="module" src="${base}/site-client.js?v=${siteVersion}"></script></body>`)

  if (isHome || isCourse) {
    const content = isHome ? homeContent(base, curriculum, scanFrame) : courseContent(base, curriculum)
    html = html.replace(/<main class="main-content">[\s\S]*?<\/main>/,
      `<main class="main-content"><div class="content-shell">${content}</div></main>`)
    if (isCourse) html = html.replace(/<script src="[^"]*\/pages\/learning_path\.js[^"]*"><\/script>/, '')
  }

  if (name === 'index.html' || name === '404.html') {
    html = html.replace('</head>', `<script>
        if (/^#\\/(?:paths|labs|lesson|lab)(?:[/?]|$)/.test(location.hash)) {
            location.replace(${JSON.stringify(base + '/coursework/')} + location.hash);
        }
    </script>
    </head>`)
      .replace('<title>计算机视觉教学平台</title>', `<title>${title}</title>`)
  }
  if (name === 'grayscale/index.html') {
    html = html.replace('<section class="station01-page">', `<nav class="experiment-course-nav" aria-label="学习顺序">
      <a href="${base}/learning-path/#level-01-image-basic">返回基础课程</a>
      <span>像素、颜色与亮度</span><a href="${base}/learning-path/#level-05-convolution">接着学习卷积与滤波</a></nav>
    <section class="station01-page">`)
  }
  await writeFile(file, html)
}

console.log(`Published ${pages.size - 1} CVClass pages plus coursework at ${base || '/'}.`)
