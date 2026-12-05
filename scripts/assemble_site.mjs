import { copyFile, cp, mkdir, readFile, readdir, rename, writeFile } from 'node:fs/promises'
import { basename, dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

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
])

const title = '计算机视觉可视化平台'
const courseworkLink = `<a href="${base}/coursework/">本站课程作业实验</a>`
const scanFrame = `<iframe class="cvclass-scan-frame" src="${base}/coursework/#/scan"
                title="校园照片实时扫描演示" height="420"></iframe>
            <script>
                const scanFrame = document.querySelector('.cvclass-scan-frame');
                scanFrame.addEventListener('load', () => {
                    const scanBody = scanFrame.contentDocument?.body;
                    if (!scanBody) return;
                    new ResizeObserver(([entry]) => {
                        if (entry.contentRect.height) scanFrame.height = Math.ceil(entry.contentRect.height);
                    }).observe(scanBody);
                });
            </script>`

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
    .replace('class="github-button" href="https://github.com/blinkfy/CVClass"', 'class="github-button" href="https://github.com/boveyh/CV-class-work"')
    .replace('<div class="sidebar-category">学习入口</div>', '<div class="sidebar-category">学习入口</div>' + courseworkLink)

  if (name === 'principles/index.html') {
    html = html.replace('link.href = path;', 'link.href = window.cvclassUrl("/" + path);')
  }

  if (name === 'index.html' || name === '404.html') {
    html = html.replace('</head>', `<link rel="stylesheet" href="${base}/cvclass-overrides.css">
    <script>
        if (/^#\\/(?:paths|labs|lesson|lab)(?:[/?]|$)/.test(location.hash)) {
            location.replace(${JSON.stringify(base + '/coursework/')} + location.hash);
        }
    </script>
    </head>`)
      .replace('<title>计算机视觉教学平台</title>', `<title>${title}</title>`)
      .replace('>从像素到视觉理解</h1>', `>${title}</h1>`)
      .replace('>计算机视觉通识与算法可视化平台</p>', '>从像素到视觉理解</p>')
      .replace('<div class="home-hero-visual" aria-label="计算机视觉流程示意">', '<div class="home-hero-visual cvclass-scan-hero" aria-label="图像扫描与计算机视觉流程">')
      .replace(/<img class="hero-bg-image"[^>]*>/, scanFrame)
      .replace('</main>', `<footer class="cvclass-attribution">${courseworkLink} ·
        <a href="${base}/CVClass-LICENSE.txt">第三方许可</a></footer>
    </main>`)
  }
  await writeFile(file, html)
}

console.log(`Published ${pages.size - 1} CVClass pages plus coursework at ${base || '/'}.`)
