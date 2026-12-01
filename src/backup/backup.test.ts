import 'fake-indexeddb/auto'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import Dexie from 'dexie'
import { unzipSync, zipSync, strToU8, strFromU8 } from 'fflate'
import {
  atomic,
  batch,
  commitTransfer,
  getAllRows,
  getDevice,
  getRow,
  readAssetBlob,
  getRows,
  initDB,
  patchRow,
  put,
  recoverPrevious,
  resetDB,
  seedRows,
  topicIds,
  type Row,
} from '../db'
import { decode, digest, encode, included, type Package, type Selection } from './archive'
import { applyPackage, compareVector, preview, type ImportOptions } from './merge'
import { safeJSON, validateRows } from './schema'
import { startSession } from '../focus/engine'

const a = 'device-a',
  b = 'device-b',
  first = topicIds[0]
const device = { id: a, name: 'iPad de testes' }
const full: Selection = { mode: 'full', categories: included('full'), assets: [] }
const merge: ImportOptions = { mode: 'merge', categories: included('full'), assets: [] }
const newRow = (id: string, kind: string, patch: Record<string, unknown>, actor = a) =>
  patchRow(undefined, { id, kind, patch }, actor)
const change = (row: Row, patch: Record<string, unknown>, actor: string) =>
  patchRow(row, { id: row.id, kind: row.kind, patch }, actor)
async function pack(rows: Row[], sel = full) {
  return decode((await encode(rows, sel, () => {}, device)).file)
}
function edit(zip: Uint8Array, modify: (files: Record<string, Uint8Array>) => void) {
  const files = unzipSync(zip)
  modify(files)
  return new Blob([zipSync(files, { level: 0 }) as Uint8Array<ArrayBuffer>])
}
function handleRows(rows: Row[]): Package {
  return {
    manifest: {
      format: 'matematica-para-joicy',
      version: 1,
      appVersion: '1.0.0',
      exportedAt: new Date().toISOString(),
      device,
      packageId: 'package-1',
      mode: 'quick',
      categories: included('quick'),
      inventory: [],
    },
    rows,
    bytes: 100,
  }
}
beforeAll(async () => {
  const old = new Dexie('matematica-para-joicy')
  old.version(1).stores({ rows: '&id,kind', meta: '&key' })
  await old.open()
  await old.table('rows').put({ id: 'legacy', kind: 'note', body: 'Preservada', title: 'Nota antiga' })
  old.close()
  await initDB()
  expect(getRow('legacy')).toMatchObject({ body: 'Preservada', rev: 0, deleted: false, __clock: {} })
})
beforeEach(async () => {
  await resetDB()
})
afterEach(() => vi.unstubAllGlobals())

describe('persistência transacional', () => {
  it('mantém os 17 identificadores e a distribuição inicial após inicializações repetidas', async () => {
    expect(getRows('topic').map((r) => r.id)).toEqual(topicIds)
    expect(getRows('topic').map((r) => r.day)).toEqual([
      1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9,
    ])
    const actor = getDevice().id
    await initDB()
    expect(getDevice().id).toBe(actor)
  })
  it('reverte operações anteriores do lote depois de uma falha de escrita', async () => {
    await expect(
      batch([
        { id: first, kind: 'topic', patch: { title: 'Alterado' } },
        { id: 'settings', kind: 'note', patch: { title: 'Erro' } },
      ]),
    ).rejects.toThrow()
    expect(getRow(first)?.title).toBe('Conteúdo 1')
  })
  it('serializa duas decisões sobre o estado mais recente', async () => {
    const change = () =>
      atomic((all) => [
        {
          kind: 'settings',
          id: 'settings',
          patch: { counter: (all.find((r) => r.id === 'settings')?.counter || 0) + 1 },
        },
      ])
    await Promise.all([change(), change()])
    expect(getRow('settings')?.counter).toBe(2)
  })
  it('permite recuperar antes de uma importação, inclusive após exclusão lógica', async () => {
    await put('topic', first, { title: 'Antes' })
    await commitTransfer(() => [change(getRow(first)!, { deleted: true }, a)])
    expect(getRow(first)).toBeUndefined()
    await recoverPrevious()
    expect(getRow(first)?.title).toBe('Antes')
  })
})
describe('formato de transferência', () => {
  async function pdfRows() {
    const bytes = strToU8('%PDF-1.7\nmaterial de teste\n%%EOF'),
      hash = await digest(bytes)
    const asset = newRow('asset:' + hash, 'asset', {
      hash,
      size: bytes.length,
      blob: new Blob([bytes as Uint8Array<ArrayBuffer>], { type: 'application/pdf' }),
    })
    const doc = newRow('doc:' + first + ':theory', 'document', {
      topicId: first,
      slot: 'theory',
      title: 'Teoria',
      assetId: asset.id,
      url: null,
      pageCount: 1,
      versionId: 'v1',
    })
    return { asset, doc }
  }
  it('restaura todos os dados em uma instalação nova e preserva PDF idêntico em nova importação', async () => {
    const { asset, doc } = await pdfRows(),
      source = seedRows().map((r) =>
        r.id === first ? change(r, { theory: true, title: 'Álgebra' }, a) : r,
      )
    const p = await pack([...source, asset, doc])
    await applyPackage(p, { ...merge, mode: 'restore' }, {}, 'backup.mathbackup')
    expect(getRow(first)).toMatchObject({ theory: true, title: 'Álgebra' })
    const loadedAsset = getRows('asset')[0]
    expect(loadedAsset.blob).toBeUndefined()
    expect(await (await readAssetBlob(loadedAsset.id))?.text()).toContain('%PDF-')
    await put('settings', 'settings', { introSeen: true })
    expect(getRows('asset')[0]).toBe(loadedAsset)
    const plan = preview(p, getAllRows(), merge)
    expect(plan).toMatchObject({ pdfSame: 1, pdfNew: 0, updated: 0, conflicts: [] })
    const disk = new Dexie('matematica-para-joicy')
    await disk.open()
    try {
      expect((await disk.table('rows').get(asset.id)).blob).toBeUndefined()
      expect((await disk.table('binaries').get(asset.id)).bytes).toBeInstanceOf(ArrayBuffer)
      await resetDB()
      expect(getRows('asset')).toHaveLength(0)
      const snapshot = (await disk.table('meta').get('recovery')).value.rows as Row[]
      expect(snapshot.find(r=>r.id===asset.id)).toMatchObject({__binary:true})
      expect(snapshot.find(r=>r.id===asset.id)).not.toHaveProperty('blob')
      await recoverPrevious()
      expect(await (await readAssetBlob(asset.id))?.text()).toContain('%PDF-')
    } finally { disk.close() }
  })
  it('abre uma nova conexão e exporta sem ler bytes de PDFs desmarcados', async () => {
    const {asset,doc}=await pdfRows()
    const p=await pack([...seedRows(),asset,doc])
    await applyPackage(p,merge,{},'dados.mathbackup')
    const reads = [vi.spyOn(IDBObjectStore.prototype, 'get'), vi.spyOn(IDBObjectStore.prototype, 'getAll'), vi.spyOn(IDBObjectStore.prototype,'openCursor')]
    const binaryReads=()=>reads.flatMap(r=>r.mock.contexts as IDBObjectStore[]).filter(t=>t?.name==='binaries').length
    try {
      vi.resetModules()
      const fresh=await import('../db')
      await fresh.initDB()
      expect(fresh.hasAssetBytes(fresh.getRow(asset.id))).toBe(true)
      const without=await pack(fresh.getAllRows(),{...full,mode:'quick'})
      expect(without.rows.some(r=>r.kind==='asset')).toBe(false)
      expect(binaryReads()).toBe(0)
      const withPDF=await pack(fresh.getAllRows(),{...full,mode:'quick',assets:[asset.id]})
      expect(await withPDF.rows.find(r=>r.kind==='asset')!.blob.text()).toContain('%PDF-')
      expect(binaryReads()).toBeGreaterThan(0)
    } finally { reads.forEach(spy=>spy.mockRestore()) }
  })
  it('aponta binário ausente na transferência rápida e permite selecioná-lo', async () => {
    const { doc, asset } = await pdfRows(),
      r = [...seedRows(), doc, asset]
    const no = await pack(r, { ...full, mode: 'quick' })
    expect(preview(no, seedRows(), merge).missing).toEqual([asset.id])
    const yes = await pack(r, { ...full, mode: 'quick', assets: [asset.id] })
    expect(preview(yes, seedRows(), merge)).toMatchObject({ missing: [], pdfNew: 1 })
  })
  it('preserva um PDF ainda referenciado quando o outro dispositivo muda o material', async () => {
    const { asset, doc } = await pdfRows()
    const localDoc = change(doc, { versionId: 'local', title: 'Versão revisada' }, b)
    const bytes = strToU8('%PDF-1.5\noutra versão\n%%EOF')
    const hash = await digest(bytes),
      incomingAsset = newRow(
        'asset:' + hash,
        'asset',
        { hash, size: bytes.length, blob: new Blob([bytes as Uint8Array<ArrayBuffer>]) },
        a,
      )
    const remoteDoc = change(doc, { versionId: 'remote', assetId: incomingAsset.id }, a)
    const remoteAsset = change(asset, { deleted: true, blob: null }, a)
    const local = [...seedRows(), asset, localDoc]
    const p = await pack([...seedRows(), incomingAsset, remoteAsset, remoteDoc])
    const plan = preview(p, local, merge)
    const decision = plan.conflicts.find((c) => c.field === 'versionId')
    expect(decision).toBeDefined()
    const final = preview(p, local, merge, { [decision!.key]: 'local' })
    const result = new Map([...local, ...final.records].map((r) => [r.id, r]))
    expect(result.get(doc.id)?.assetId).toBe(asset.id)
    expect(result.get(asset.id)?.deleted).toBe(false)
    expect(await result.get(asset.id)?.blob.text()).toContain('%PDF-')
    expect(result.get(incomingAsset.id)?.hash).toBe(hash)
  })
  it('transfere materiais sem modificar teoria, tentativas ou favoritos', async () => {
    const source = seedRows().map((r) =>
      r.id === first ? change(r, { title: 'Geometria', theory: true }, a) : r,
    )
    const p = await pack(source, { ...full, mode: 'materials' })
    expect(p.rows.find((r) => r.id === first)).not.toHaveProperty('theory')
    await put('topic', first, { favorite: true })
    await applyPackage(p, merge, {}, 'materiais.mathbackup')
    expect(getRow(first)).toMatchObject({ favorite: true, theory: false, title: 'Geometria' })
    expect(() => preview(p, [], { ...merge, mode: 'restore' })).toThrow()
  })
  it('exporta e importa subconjuntos de categorias', async () => {
    const note = newRow('n', 'note', { title: 'Dúvidas', body: 'Rever' })
    const p = await pack([...seedRows(), note], { ...full, mode: 'custom', categories: ['tools'] })
    expect(p.rows.map((r) => r.id)).toEqual(['n'])
    expect(preview(p, seedRows(), { ...merge, mode: 'select', categories: ['plan'] }).records).toEqual(
      [],
    )
  })
  it('rejeita formatos, versões, hashes, duplicação, entradas imprevistas e inventário incompleto', async () => {
    const f = (await encode(seedRows(), full, () => {}, device)).file,
      raw = new Uint8Array(await f.arrayBuffer())
    const files = unzipSync(raw),
      m = JSON.parse(strFromU8(files['manifest.json']))
    await expect(decode(new Blob(['inválido']))).rejects.toThrow()
    await expect(
      decode(
        edit(raw, (e) => {
          e['manifest.json'] = strToU8(JSON.stringify({ ...m, version: 99 }))
        }),
      ),
    ).rejects.toThrow(/versão/)
    await expect(
      decode(
        edit(raw, (e) => {
          e['data/rows.json'][1] ^= 1
        }),
      ),
    ).rejects.toThrow(/integridade/)
    await expect(
      decode(
        edit(raw, (e) => {
          delete e['data/rows.json']
        }),
      ),
    ).rejects.toThrow()
    await expect(
      decode(
        edit(raw, (e) => {
          e['arquivo.html'] = strToU8('texto')
        }),
      ),
    ).rejects.toThrow()
    await expect(
      decode(new Blob([zipSync(files, { level: 6 }) as Uint8Array<ArrayBuffer>])),
    ).rejects.toThrow()
    expect(() => validateRows([...seedRows(), seedRows()[0]])).toThrow()
    expect(() => safeJSON(strToU8('{"__proto__":{"x":1}}'))).toThrow()
    expect(getRows('topic')).toHaveLength(17)
  })
  it('valida preferências atuais, vínculo entre referências e protocolo de documentos', async () => {
    const settings = change(
      seedRows()[0],
      { motivationText: 'Um dia de cada vez', textSize: 130, introSeen: true, reducedMotion: true },
      a,
    )
    expect(() => validateRows([settings])).not.toThrow()
    expect(() => validateRows([{ ...settings, textSize: 'grande' }])).toThrow()
    const { doc } = await pdfRows()
    expect(() => validateRows([{ ...doc, url: 'data:text/plain,teste' }])).toThrow()
    const p = handleRows([newRow('n', 'note', { title: 'X', body: 'Y', questionId: 'inexistente' })])
    expect(() => preview(p, seedRows(), merge)).toThrow(/referência/)
  })
  it('preserva o estado quando falta espaço para criar o ponto de recuperação', async () => {
    const p = await pack(seedRows())
    await put('topic', first, { title: 'Preservar' })
    vi.stubGlobal('navigator', { storage: { estimate: async () => ({ quota: 200, usage: 199 }) } })
    await expect(applyPackage(p, { ...merge, mode: 'restore' }, {}, 'x')).rejects.toThrow(/Espaço/)
    expect(getRow(first)?.title).toBe('Preservar')
  })
})
describe('mesclagem causal', () => {
  it('combina campos independentes e compara vetores sem relógio de parede', () => {
    const base = seedRows()[1],
      left = change(base, { title: 'Local' }, a),
      right = change(base, { theory: true }, b)
    expect(compareVector({ a: 2 }, { b: 1 })).toEqual('concurrent')
    const plan = preview(handleRows([right]), [left], merge)
    expect(plan.conflicts).toHaveLength(0)
    expect(plan.records[0]).toMatchObject({ title: 'Local', theory: true })
  })
  it('exige decisão para edição concorrente do mesmo campo e memoriza a resolução', async () => {
    const base = seedRows()[1],
      left = change(base, { title: 'A' }, a),
      right = change(base, { title: 'B' }, b),
      p = handleRows([right])
    const plan = preview(p, [left], merge)
    expect(plan.conflicts).toHaveLength(1)
    const done = preview(p, [left], merge, { [plan.conflicts[0].key]: 'local' })
    expect(done.records[0].title).toBe('A')
    expect(preview(p, done.records, merge).conflicts).toHaveLength(0)
  })
  it('evita que uma cópia antiga ressuscite notas excluídas; detecta exclusão e edição concorrentes', () => {
    const base = newRow('n', 'note', { title: 'Origem', body: 'Texto' })
    const removed = change(base, { deleted: true }, a)
    expect(preview(handleRows([base]), [removed], merge).records).toHaveLength(0)
    expect(
      preview(handleRows([change(base, { body: 'Revisada' }, b)]), [removed], merge).conflicts.map(
        (c) => c.field,
      ),
    ).toEqual(['deleted'])
  })
  it('não duplica tentativas, sessões recebidas ou um cronômetro ativo', async () => {
    const startedAt = Date.now() - 40000,
      session = startSession(
        { mode: 'free', focusMinutes: 50, breakMinutes: 10, cycles: 1 },
        first,
        startedAt,
        's',
      )
    const q = newRow('q', 'question', {
      topicId: first,
      version: 'v1',
      number: 1,
      archived: false,
      doubt: false,
    })
    const at = newRow('a', 'attempt', {
      topicId: first,
      version: 'v1',
      questionId: 'q',
      sequence: 1,
      at: new Date().toISOString(),
      result: 'correct',
      resolved: true,
      doubt: false,
    })
    const p = await pack([...seedRows(), newRow('timer-active', 'timer', { active: session }), q, at])
    await applyPackage(p, merge, {}, 'x')
    await applyPackage(p, merge, {}, 'x')
    expect(getRows('session')).toHaveLength(1)
    expect(getRows('timer')).toHaveLength(0)
    expect(getRows('attempt')).toHaveLength(1)
  })
  it('sinaliza sessões sobrepostas de dispositivos diferentes', () => {
    const base = { mode: 'free' as const, focusMinutes: 50, breakMinutes: 10, cycles: 1 }
    const s = (id: string, actor: string) =>
      newRow(
        id,
        'session',
        { session: startSession(base, first, 0, id), startedAt: 10, endedAt: 30 },
        actor,
      )
    const p = preview(handleRows([s('b', b)]), [s('a', a)], merge)
    expect(p.conflicts[0]).toMatchObject({ field: 'interval', overlap: true })
  })
})
