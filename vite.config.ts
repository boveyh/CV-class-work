import { existsSync } from 'node:fs'
import { resolve, sep } from 'node:path'
import { defineConfig } from 'vite'

export default defineConfig({
  base: './',
  worker: { format: 'es' },
  plugins: [{
    name: 'cvclass-directory-index',
    configurePreviewServer(server) {
      const output = resolve(server.config.root, server.config.build.outDir)
      const base = server.config.base
      server.middlewares.use((request, response, next) => {
        const url = new URL(request.url ?? '/', 'http://localhost')
        if (!url.pathname.startsWith(base) || url.pathname.endsWith('/')) return next()
        const index = resolve(output, url.pathname.slice(base.length), 'index.html')
        if (!index.startsWith(output + sep) || !existsSync(index)) return next()
        response.writeHead(308, { Location: url.pathname + '/' + url.search }).end()
      })
    },
  }],
})
