const frame = document.querySelector('.cvclass-scan-frame')
frame?.addEventListener('load', () => {
  const body = frame.contentDocument?.body
  if (body) new ResizeObserver(([entry]) => { frame.height = Math.ceil(entry.contentRect.height) }).observe(body)
})

const menu = document.getElementById('sidebarToggle')
const sidebar = document.getElementById('sidebar')
if (menu && sidebar) {
  const syncMenu = () => {
    const expanded = !document.body.classList.contains('sidebar-collapsed')
    menu.setAttribute('aria-expanded', String(expanded))
    sidebar.inert = !expanded
  }
  syncMenu()
  menu.addEventListener('click', syncMenu)
  document.getElementById('sidebarOverlay')?.addEventListener('click', syncMenu)
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && menu.getAttribute('aria-expanded') === 'true') {
      menu.click()
      menu.focus()
    }
  })
}

const directory = document.querySelector('.course-directory')
if (directory) {
  const lessons = [...document.querySelectorAll('[data-lesson]')]
  const links = [...directory.querySelectorAll('[data-lesson-link]')]
  const worlds = [...directory.querySelectorAll('.course-world')]
  const search = document.getElementById('courseSearch')
  const filterLessons = () => {
    const query = search.value.trim().toLowerCase()
    for (const link of links) link.hidden = !link.dataset.search.toLowerCase().includes(query)
    for (const world of worlds) {
      world.hidden = ![...world.querySelectorAll('[data-lesson-link]')].some(link => !link.hidden)
      if (query) world.open = true
    }
    const status = directory.querySelector('[role="status"]')
    const count = links.filter(link => !link.hidden).length
    status.hidden = !query
    status.textContent = count ? `找到 ${count} 节课程` : '没有匹配的课程，试试其他关键词。'
  }
  const selectLesson = (scroll = false) => {
    const requested = location.hash.slice(1)
    const hash = ['path-frontier', 'frontier'].includes(requested) || (!requested && /\/learning-path\/frontier\/?$/.test(location.pathname))
      ? 'world-04' : requested
    const world = worlds.find(item => item.id === hash)
    const id = world?.querySelector('[data-lesson-link]')?.dataset.lessonLink ?? hash
    const lesson = lessons.find(item => item.dataset.lesson === id) ?? lessons[0]
    const activeLink = links.find(link => link.dataset.lessonLink === lesson.dataset.lesson)
    if (activeLink.hidden) {
      search.value = ''
      filterLessons()
    }
    for (const item of lessons) item.hidden = item !== lesson
    for (const link of links) {
      const current = link.dataset.lessonLink === lesson.dataset.lesson
      if (current) {
        link.setAttribute('aria-current', 'step')
        link.closest('details').open = true
      } else link.removeAttribute('aria-current')
    }
    directory.scrollTop += activeLink.getBoundingClientRect().top - directory.getBoundingClientRect().top -
      (directory.clientHeight - activeLink.clientHeight) / 2
    document.title = lesson.querySelector('h2').textContent + ' · 计算机视觉可视化平台'
    if (scroll) document.querySelector('.course-reading').scrollIntoView({ block: 'start', behavior: 'auto' })
  }
  selectLesson()
  window.addEventListener('hashchange', () => selectLesson(true))
  search.addEventListener('input', filterLessons)
}
