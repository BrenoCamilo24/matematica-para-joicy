import { zipSync, strToU8 } from 'fflate'
import { checkHeader } from '../pdf/model'
import { type Row, reserved, getDevice, readAssetBlob } from '../db'
import {
  categories,
  kindCategory,
  manifestSchema,
  type Manifest,
  type Mode,
  type Category,
  MAX,
  MAX_JSON,
  MAX_FILES,
  safeJSON,
  validateRows,
  checkReferences,
} from './schema'

export type Package = { manifest: Manifest; rows: Row[]; bytes: number }
export type Selection = { mode: Mode; categories: Category[]; assets: string[]; documents?: string[] }
export function included(mode: Mode): Category[] {
  return mode === 'materials' ? ['materials', 'plan'] : (Object.keys(categories) as Category[])
}
export function projectMaterials(row: Row): Row {
  const keys =
    row.kind === 'topic'
      ? ['title', 'day', 'order']
      : row.kind === 'settings'
        ? ['startDate', 'examDate']
        : null
  if (!keys) return row
  const out: Row = { id: row.id, kind: row.kind }
  for (const key of [...reserved, 'deleted', ...keys]) if (Object.hasOwn(row, key)) out[key] = row[key]
  out.__clock = Object.fromEntries(keys.filter((k) => row.__clock?.[k]).map((k) => [k, row.__clock[k]]))
  return out
}
export async function digest(bytes: Uint8Array) {
  const result = await crypto.subtle.digest('SHA-256', bytes as Uint8Array<ArrayBuffer>)
  return Array.from(new Uint8Array(result), (v) => v.toString(16).padStart(2, '0')).join('')
}
function tooLarge() {
  return Error(
    'O pacote excede o limite de 160 MiB ou 24 MiB de dados textuais. Divida a transferência por categorias e PDFs.',
  )
}
export async function encode(
  all: Row[],
  sel: Selection,
  progress: (n: number) => void = () => {},
  device = getDevice(),
): Promise<{ file: File; manifest: Manifest; count: number }> {
  const chosen = new Set(sel.mode === 'custom' ? sel.categories : included(sel.mode))
  const selected = new Set(sel.assets)
  const files: Record<string, Uint8Array> = {}
  const records: Row[] = []
  let total = 0
  const meta: Manifest = {
    format: 'matematica-para-joicy',
    version: 1,
    appVersion: '1.0.0',
    exportedAt: new Date().toISOString(),
    device,
    packageId: crypto.randomUUID(),
    mode: sel.mode,
    categories: [...chosen],
    inventory: [],
  }
  async function add(path: string, bytes: Uint8Array) {
    total += bytes.byteLength
    if (total > MAX || meta.inventory.length >= MAX_FILES - 1) throw tooLarge()
    files[path] = bytes
    meta.inventory.push({ path, bytes: bytes.byteLength, sha256: await digest(bytes) })
  }
  const pdfs = new Set(all.filter((r) => r.kind === 'document' && !r.deleted).map((d) => d.assetId))
  for (const [i, row] of all.entries()) {
    if (
      sel.mode === 'custom' &&
      sel.documents &&
      ((row.kind === 'document' && !sel.documents.includes(row.id)) ||
        (row.kind === 'reading' && !sel.documents.includes(row.documentId)))
    )
      continue
    if (!chosen.has(kindCategory[row.kind])) continue
    if (sel.mode === 'materials' && (row.kind === 'reading' || row.deleted)) continue
    if (sel.mode !== 'full' && row.deleted) continue
    if (row.kind === 'asset') {
      if ((sel.mode === 'quick' || sel.mode === 'custom') && !selected.has(row.id)) continue
      if (sel.mode === 'materials' && !pdfs.has(row.id)) continue
      const { blob: inline, __binary: stored, ...json } = row
      if (!row.deleted && total + row.size > MAX) throw tooLarge()
      const blob = inline ?? (stored && !row.deleted ? await readAssetBlob(row.id) : undefined)
      if (blob instanceof Blob) {
        if (total + blob.size > MAX) throw tooLarge()
        const path = 'assets/pdfs/' + row.hash + '.pdf'
        await add(path, new Uint8Array(await blob.arrayBuffer()))
        if (meta.inventory.at(-1)!.sha256 !== row.hash)
          throw Error('A cópia local de um PDF falhou na verificação de integridade.')
      } else if (!row.deleted) throw Error('Um PDF local está indisponível.')
      records.push(json as Row)
      progress(Math.floor((75 * (i + 1)) / all.length))
    } else records.push(sel.mode === 'materials' ? projectMaterials(row) : row)
  }
  if (!records.length) throw Error('Selecione pelo menos uma categoria com registros.')
  validateRows(records)
  const data = strToU8(JSON.stringify(records))
  if (data.length > MAX_JSON) throw tooLarge()
  await add('data/rows.json', data)
  files['manifest.json'] = strToU8(JSON.stringify(meta))
  progress(90)
  const zip = zipSync(files, { level: 0 })
  if (zip.length > MAX) throw tooLarge()
  const name = 'Matematica-para-Joicy-' + sel.mode + '-' + meta.exportedAt.slice(0, 10) + '.mathbackup'
  progress(100)
  return {
    file: new File([zip as Uint8Array<ArrayBuffer>], name, { type: 'application/zip' }),
    manifest: meta,
    count: records.length,
  }
}

// Only the stored, single-disk ZIP dialect written above is accepted. Reads are views
// into the bounded input; unsafe names, duplicate entries and size discrepancies fail
// before any untrusted entry can trigger allocation or decompression.
function openStoredZip(bytes: Uint8Array) {
  const invalid = () => Error('A estrutura ZIP do backup é inválida ou incompatível.')
  if (bytes.length < 22 || bytes.length > MAX) throw invalid()
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const u16 = (p: number) => v.getUint16(p, true),
    u32 = (p: number) => v.getUint32(p, true)
  const footer = bytes.length - 22
  if (u32(footer) !== 0x06054b50 || u16(footer + 4) || u16(footer + 6) || u16(footer + 20))
    throw invalid()
  const count = u16(footer + 10),
    end = u32(footer + 16)
  if (!count || count > MAX_FILES || u16(footer + 8) !== count || end + u32(footer + 12) !== footer)
    throw invalid()
  const entries = new Map<string, Uint8Array>()
  const ranges: [number, number][] = []
  const decode = (a: number, b: number) =>
    new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(a, b))
  let p = end,
    total = 0
  for (let i = 0; i < count; i++) {
    if (
      p + 46 > footer ||
      u32(p) !== 0x02014b50 ||
      u16(p + 8) & ~0x800 ||
      u16(p + 10) !== 0 ||
      u16(p + 34) !== 0
    )
      throw invalid()
    const length = u32(p + 24),
      nameLength = u16(p + 28),
      local = u32(p + 42)
    const name = decode(p + 46, p + 46 + nameLength)
    if (
      !/^(manifest\.json|data\/rows\.json|assets\/pdfs\/[a-f0-9]{64}\.pdf)$/.test(name) ||
      entries.has(name) ||
      u32(p + 20) !== length
    )
      throw invalid()
    if (
      local + 30 > end ||
      u32(local) !== 0x04034b50 ||
      u16(local + 6) !== u16(p + 8) ||
      u16(local + 8) !== 0 ||
      u32(local + 18) !== length ||
      u32(local + 22) !== length ||
      u32(local + 14) !== u32(p + 16)
    )
      throw invalid()
    if (u16(local + 26) !== nameLength || decode(local + 30, local + 30 + nameLength) !== name)
      throw invalid()
    const start = local + 30 + nameLength + u16(local + 28)
    if (
      start + length > end ||
      (name.endsWith('.json') && length > (name === 'manifest.json' ? 160000 : MAX_JSON))
    )
      throw invalid()
    total += length
    if (total > MAX) throw tooLarge()
    ranges.push([local, start + length])
    entries.set(name, bytes.subarray(start, start + length))
    p += 46 + nameLength + u16(p + 30) + u16(p + 32)
  }
  ranges.sort((a, b) => a[0] - b[0])
  if (
    p !== footer ||
    ranges.some(([start], i) => start !== (i ? ranges[i - 1][1] : 0)) ||
    ranges.at(-1)?.[1] !== end
  )
    throw invalid()
  return entries
}
export async function decode(file: Blob, progress: (n: number) => void = () => {}): Promise<Package> {
  if (file.size > MAX) throw tooLarge()
  const entries = openStoredZip(new Uint8Array(await file.arrayBuffer()))
  const m = entries.get('manifest.json')
  if (!m) throw Error('Manifesto ausente.')
  const parsed = manifestSchema.safeParse(safeJSON(m))
  if (!parsed.success) throw Error('O manifesto é inválido ou a versão é incompatível.')
  const manifest = parsed.data
  if (new Set(manifest.categories).size !== manifest.categories.length)
    throw Error('Categoria duplicada no manifesto.')
  const inventory = new Set(manifest.inventory.map((f) => f.path))
  if (
    inventory.size !== manifest.inventory.length ||
    inventory.size + 1 !== entries.size ||
    !inventory.has('data/rows.json')
  )
    throw Error('Inventário incompleto ou duplicado.')
  for (const [i, f] of manifest.inventory.entries()) {
    const data = entries.get(f.path)
    if (!data || data.length !== f.bytes || (await digest(data)) !== f.sha256)
      throw Error('Falha de integridade em ' + f.path + '.')
    if (f.path.startsWith('assets/')) {
      if (!f.path.endsWith('/' + f.sha256 + '.pdf'))
        throw Error('O arquivo recebido tem identificador incompatível com o PDF.')
      checkHeader(data)
    }
    progress(Math.floor((90 * (i + 1)) / manifest.inventory.length))
  }
  const rows = validateRows(safeJSON(entries.get('data/rows.json')!))
  if (rows.some((r) => !manifest.categories.includes(kindCategory[r.kind])))
    throw Error('Registro fora das categorias declaradas.')
  if (
    manifest.mode === 'materials' &&
    rows.some(
      (r) =>
        !['topic', 'document', 'asset'].includes(r.kind) ||
        r.deleted ||
        (r.kind === 'topic' &&
          Object.keys(r).some(
            (k) => !reserved.has(k) && !['title', 'order', 'day', 'deleted'].includes(k),
          )),
    )
  )
    throw Error('Pacote de materiais com campos de progresso.')
  const binaries = new Set([...inventory].filter((p) => p.startsWith('assets/')))
  for (const asset of rows.filter((r) => r.kind === 'asset')) {
    const path = 'assets/pdfs/' + asset.hash + '.pdf',
      b = entries.get(path)
    if (!b && asset.deleted) continue
    if (!b || asset.size !== b.length)
      throw Error('Conteúdo binário ausente ou tamanho de PDF inválido.')
    asset.blob = new Blob([b as Uint8Array<ArrayBuffer>], { type: 'application/pdf' })
    binaries.delete(path)
  }
  if (binaries.size) throw Error('O pacote contém PDFs sem registros correspondentes.')
  if (manifest.mode === 'full') {
    if (manifest.categories.length !== Object.keys(categories).length)
      throw Error('Backup completo sem todas as categorias.')
    if (
      !rows.some(
        (r) => r.id === 'settings' && r.studentName && r.startDate && r.examDate && r.dailyGoal > 0,
      ) ||
      rows.some(
        (r) => r.kind === 'topic' && (typeof r.theory !== 'boolean' || typeof r.favorite !== 'boolean'),
      )
    )
      throw Error('Backup completo sem configurações ou progresso de base.')
    checkReferences(rows, [], true)
  }
  progress(100)
  return { manifest, rows, bytes: file.size }
}
