import { readFile, readdir, mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { zipSync, strToU8 } from 'fflate'

const root = fileURLToPath(new URL('../', import.meta.url))
const files = {}
const excluded = new Set(['dist', '.git', '.openai', 'node_modules', 'test-results', 'playwright-report', 'coverage'])
async function collect(relative) {
  const entries = await readdir(path.join(root, relative), { withFileTypes: true })
  for (const entry of entries) {
    if (entry.isSymbolicLink()) continue
    if (excluded.has(entry.name) || entry.name === 'entrega' || entry.name.startsWith('.env')) continue
    if (/\.(pdf|mathbackup|zip|log)$/i.test(entry.name) || entry.name === '.DS_Store') continue
    const name = path.posix.join(relative, entry.name)
    if (entry.isDirectory()) await collect(name)
    if (entry.isFile()) files['Matematica-para-Joicy/' + name] = await readFile(path.join(root, name))
  }
}
await collect('')
await collect('dist')
if (!files['Matematica-para-Joicy/dist/sw.js']) throw Error('Gere o build de produção antes de empacotar.')
if (!files['Matematica-para-Joicy/docs/TEST-REPORT.md']) throw Error('Inclua o relatório de testes antes de empacotar.')
const destination = path.join(root, 'dist', 'entrega')
await mkdir(destination, { recursive: true })
const archive = zipSync(files, { level: 6 })
await writeFile(path.join(destination, 'Matematica-para-Joicy.zip'), archive)
for (const [from, to] of [['TEST-REPORT', 'testes'], ['ACEITACAO', 'criterios'], ['DEPLOYMENT', 'publicacao']]) {
  await writeFile(path.join(destination, to + '.txt'), strToU8(await readFile(path.join(root, 'docs', from + '.md'), 'utf8')))
}
console.log(Object.keys(files).length + ' arquivos no pacote de entrega (' + archive.byteLength + ' bytes).')
