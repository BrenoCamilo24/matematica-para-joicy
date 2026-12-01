// Servidor exclusivamente de testes de produção. O prefixo reproduz um projeto GitHub Pages.
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(fileURLToPath(new URL('../dist/', import.meta.url)))
const prefix = '/revisao-joicy/'
const port = Number(process.env.JOICY_TEST_PORT || 4174)
const types = {
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css',
  '.webmanifest': 'application/manifest+json',
  '.json': 'application/json',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.avif': 'image/avif',
  '.svg': 'image/svg+xml',
  '.wasm': 'application/wasm',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
}

createServer(async (request, response) => {
  try {
    const pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname)
    if (!pathname.startsWith(prefix)) throw Error()
    const asset = path.resolve(root, pathname.slice(prefix.length) || 'index.html')
    if (!asset.startsWith(root + path.sep)) throw Error()
    const bytes = await readFile(asset)
    response.writeHead(200, {
      'Content-Type': types[path.extname(asset)] || 'application/octet-stream',
      'Cache-Control': 'no-store',
    })
    // Uma segunda geração sintética fica isolada pelo cookie do contexto Playwright.
    if (asset === path.join(root, 'sw.js') && request.headers.cookie?.includes('joicy_test_release=2')) {
      response.end(
        bytes.toString().replace("const current = prefix + '", "const current = prefix + 'segunda-"),
      )
    } else response.end(bytes)
  } catch {
    response.writeHead(404)
    response.end('Arquivo ausente')
  }
}).listen(port, '127.0.0.1', () => console.log('Build de teste disponível na porta ' + port))
