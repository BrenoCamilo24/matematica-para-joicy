import { createHash } from 'node:crypto'
import { readdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const base = fileURLToPath(new URL('../dist/', import.meta.url))
async function filesUnder(directory) {
  const entries = await readdir(directory, { withFileTypes: true })
  const arrays = await Promise.all(
    entries.map((entry) => {
      const child = path.join(directory, entry.name)
      return entry.isDirectory() ? filesUnder(child) : [child]
    }),
  )
  return arrays.flat()
}

const files = (await filesUnder(base))
  .map((file) => path.relative(base, file).split(path.sep).join('/'))
  .filter((file) => !file.startsWith('.') && !/\.(zip|map)$/i.test(file) && file !== 'sw.js')
  .sort()
if (!files.includes('index.html') || !files.includes('manifest.webmanifest'))
  throw Error('Build incompleto.')
const template = await readFile(new URL('./sw.template.js', import.meta.url), 'utf8')
const hash = createHash('sha256').update(template)
for (const file of files) {
  hash.update(file)
  hash.update(await readFile(path.join(base, file)))
}
const version = hash.digest('hex').slice(0, 20)
await writeFile(
  path.join(base, 'sw.js'),
  template.replace('__ASSET_LIST__', JSON.stringify(files)).replace('__BUILD_ID__', version),
)
console.log('Offline preparado para ' + files.length + ' arquivos. Versão ' + version)
