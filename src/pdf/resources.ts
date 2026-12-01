import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { readFileSync, readdirSync } from 'node:fs'
import type { Plugin } from 'vite'

/** PDF.js fetches these supplementary resources by filename at runtime. */
export function pdfResources(): Plugin {
  const root = dirname(createRequire(import.meta.url).resolve('pdfjs-dist/package.json'))
  const files = new Map<string, string>()
  for (const [directory, output] of [
    ['cmaps', 'cmaps'],
    ['standard_fonts', 'fonts'],
    ['legacy/web/images', 'images'],
  ]) {
    for (const name of readdirSync(join(root, directory))) {
      files.set('pdf-resources/' + output + '/' + name, join(root, directory, name))
    }
  }
  files.set('pdf-resources/LICENSE', join(root, 'LICENSE'))
  return {
    name: 'pdfjs-offline-resources',
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const path = (request.url || '').split('?')[0]
        const key = path.substring(path.indexOf('pdf-resources/'))
        const file = files.get(key)
        if (!file) return next()
        response.setHeader(
          'Content-Type',
          file.endsWith('.svg') ? 'image/svg+xml' : 'application/octet-stream',
        )
        response.end(readFileSync(file))
      })
    },
    generateBundle() {
      for (const [fileName, file] of files)
        this.emitFile({ type: 'asset', fileName, source: readFileSync(file) })
    },
  }
}
