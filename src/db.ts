import { withCriticalOperation } from './pwa'
import Dexie, { type Table } from 'dexie'
import { useSyncExternalStore } from 'react'

export type Vector = Record<string, number>
export type Row = { id: string; kind: string; [field: string]: any }
export type Mutation = { id: string; kind: string; patch: Record<string, any> }
type Device = { id: string; name: string }
type Meta = { key: string; value: any }
export const DB_VERSION = 3
export const defaults = {
  studentName: 'Joicy',
  address: 'Meu amor',
  subtitle: 'Eu te amo!',
  startDate: '2026-12-01',
  examDate: '2026-12-10',
  dailyGoal: 180,
  focusMinutes: 50,
  breakMinutes: 10,
  theme: 'auto',
  motivation: true,
  examMode: false,
  examCalculator: false,
}
export const topicIds = Array.from({ length: 17 }, (_, i) => 'topic-' + String(i + 1).padStart(2, '0'))
const epoch = '2026-01-01T00:00:00.000Z'
export const reserved = new Set([
  'kind',
  'id',
  'rev',
  'origin',
  '__clock',
  '__binary',
  'createdAt',
  'updatedAt',
  '__proto__',
  'prototype',
  'constructor',
])
export function seedRows(): Row[] {
  const seed = {
    rev: 0,
    origin: 'seed',
    createdAt: epoch,
    updatedAt: epoch,
    deleted: false,
    __clock: {},
  }
  return [
    { ...seed, ...defaults, id: 'settings', kind: 'settings' },
    ...topicIds.map((id, i) => ({
      ...seed,
      id,
      kind: 'topic',
      day: Math.floor(i / 2) + 1,
      order: i + 1,
      title: 'Conteúdo ' + (i + 1),
      theory: false,
      favorite: false,
    })),
  ]
}
export function upgradeRow(old: Row): Row {
  return {
    createdAt: epoch,
    updatedAt: epoch,
    origin: 'seed',
    rev: 0,
    __clock: {},
    deleted: false,
    ...old,
  }
}

class LocalDB extends Dexie {
  rows!: Table<Row, string>
  meta!: Table<Meta, string>
  binaries!: Table<Binary, string>
  constructor() {
    super('matematica-para-joicy')
    this.version(1).stores({ rows: '&id,kind', meta: '&key' })
    this.version(2)
      .stores({ rows: '&id,kind,updatedAt', meta: '&key' })
      .upgrade((tx) =>
        tx
          .table('rows')
          .toCollection()
          .modify((row) => Object.assign(row, upgradeRow(row))),
      )
    // Older inline Blob rows remain readable and are moved on the next material write or backup restore.
    this.version(DB_VERSION).stores({rows: '&id,kind,updatedAt', meta: '&key', binaries: '&id'})
  }
}
const db = new LocalDB()
let device: Device
let rows: Row[] = []
let active: Row[] = []
let byKind = new Map<string, Row[]>()
const empty: Row[] = []
let loadPromise: Promise<void> | undefined
let channel: BroadcastChannel | undefined
let generation = 0
const listeners = new Set<() => void>()
function subscribe(cb: () => void) {
  listeners.add(cb)
  return () => {
    listeners.delete(cb)
  }
}
function notify() {
  listeners.forEach((cb) => cb())
}
let pending = 0
let saveStatus: 'saved' | 'saving' | 'error' = 'saved'
let errorDetail = ''
export function getSaveStatus() {
  return saveStatus
}
export function useSaveStatus() {
  return useSyncExternalStore(subscribe, getSaveStatus, getSaveStatus)
}
export function saveError() {
  return errorDetail
}
export function friendlyStorageError(e: unknown) {
  const error = e as { name?: string; message?: string; inner?: { name?: string } }
  if ([error?.name, error?.inner?.name].includes('QuotaExceededError'))
    return 'O armazenamento está cheio. Exporte um backup e libere espaço no dispositivo.'
  return (
    error?.message ||
    'O armazenamento local está indisponível. Verifique o espaço e as permissões do navegador.'
  )
}
function sameMembers(a: Row[], b: Row[]) {
  return a.length === b.length && a.every((row, i) => row === b[i])
}
function updateCache(loaded: Row[], reloadValues: boolean) {
  const previous = new Map(rows.map((row) => [row.id, row]))
  const next = loaded.map((row) => {
    const old = previous.get(row.id)
    if (!old) return row
    // IndexedDB returns new Blob handles on reads. PDF.js should keep its
    // document while an unrelated timer tick or reading-position write commits.
    if (
      row.kind === 'asset' &&
      old.hash === row.hash &&
      row.blob instanceof Blob &&
      old.blob instanceof Blob &&
      old.blob.size === row.blob.size
    )
      row.blob = old.blob
    if (
      !reloadValues &&
      row.origin === old.origin &&
      row.rev === old.rev &&
      row.updatedAt === old.updatedAt
    )
      return old
    return row
  })
  if (sameMembers(next, rows)) return
  rows = next
  active = next.filter((r) => !r.deleted)
  const groups = new Map<string, Row[]>()
  for (const row of active) {
    const group = groups.get(row.kind)
    if (group) group.push(row)
    else groups.set(row.kind, [row])
  }
  for (const [kind, group] of groups) {
    const old = byKind.get(kind)
    if (old && sameMembers(old, group)) groups.set(kind, old)
  }
  byKind = groups
  notify()
}
type Binary = { id: string; bytes: ArrayBuffer; mime: string }
type Prepared = Map<string, Binary>
class BytesRequired extends Error {
  constructor(readonly assets: Row[]) { super('Preparando arquivos para armazenamento.') }
}
export function hasAssetBytes(row?: Row): boolean {
  return Boolean(row && row.kind === 'asset' && !row.deleted && (row.__binary || row.blob instanceof Blob))
}
export async function readAssetBlob(id: string): Promise<Blob | undefined> {
  await initDB()
  return db.transaction('r', db.rows, db.binaries, async () => {
    const row = await db.rows.get(id)
    if (!hasAssetBytes(row)) return undefined
    if (row!.blob instanceof Blob) return row!.blob as Blob // Inline files from v2.
    const file = await db.binaries.get(id)
    if (!file) throw Error('Os dados binários deste material estão indisponíveis.')
    return new Blob([file.bytes], {type: file.mime})
  })
}
async function toDisk(records: Row[], prepared: Prepared): Promise<Row[]> {
  const assets = records.filter(r => r.kind === 'asset' && r.blob instanceof Blob)
  const known = new Set(assets.length ? await db.binaries.where('id').anyOf(assets.map(r => r.id)).primaryKeys() : [])
  const missing = assets.filter(r => !known.has(r.id) && !prepared.has(r.id))
  if (missing.length) throw new BytesRequired(missing)
  const files = assets.filter(r => !known.has(r.id)).map(r => prepared.get(r.id)!)
  if (files.length) await db.binaries.bulkPut(files)
  return records.map(row => {
    if (row.kind !== 'asset' || !Object.hasOwn(row, 'blob')) return row
    const { blob, __binary: _previous, ...fields } = row
    return blob instanceof Blob ? {...fields, __binary: true} : fields
  })
}
async function collectUnused() {
  const current = await db.rows.where('kind').equals('asset').toArray()
  const snapshot: Row[] = (await db.meta.get('recovery'))?.value?.rows || []
  const keep = new Set([...current, ...snapshot].filter(r => r.__binary).map(r => r.id))
  const obsolete = (await db.binaries.toCollection().primaryKeys()).filter(id => !keep.has(id))
  if (obsolete.length) await db.binaries.bulkDelete(obsolete)
}
async function refresh(reloadValues = false) {
  const token = ++generation
  const all = await db.rows.toArray()
  if (token === generation) updateCache(all, reloadValues)
}
export async function initDB() {
  if (!loadPromise)
    loadPromise = (async () => {
      await db.open()
      await db.transaction('rw', db.rows, db.meta, async () => {
        const saved = await db.meta.get('device')
        device = saved?.value ?? { id: crypto.randomUUID(), name: 'Meu dispositivo' }
        if (!saved) await db.meta.put({ key: 'device', value: device })
        const initial = seedRows()
        const existing = await db.rows.bulkGet(initial.map((r) => r.id))
        await db.rows.bulkAdd(initial.filter((_, i) => !existing[i]))
      })
      await refresh()
      if (typeof window !== 'undefined' && typeof BroadcastChannel === 'function') {
        channel = new BroadcastChannel('joicy-db-v3')
        channel.onmessage = (event) => {
          void refresh(event.data === 'replace').catch(() => {
            saveStatus = 'error'
            notify()
          })
        }
      }
      if (typeof window !== 'undefined')
        window.addEventListener('focus', () => {
          void refresh().catch(() => {})
        })
    })().catch((e) => {
      loadPromise = undefined
      throw e
    })
  return loadPromise
}
export function getDevice(): Device {
  return { ...device }
}
export async function nameDevice(name: string) {
  const next = { ...device, name: name.trim().slice(0, 80) || 'Meu dispositivo' }
  await db.meta.put({ key: 'device', value: next })
  device = next
  notify()
}
export function getRows(kind?: string) {
  return kind ? byKind.get(kind) || empty : active
}
export function getAllRows() {
  return rows
}
export function getRow(id: string) {
  return active.find((r) => r.id === id)
}
export function useRows(kind?: string) {
  return useSyncExternalStore(
    subscribe,
    () => getRows(kind),
    () => empty,
  )
}
export function mergeVector(a: Vector = {}, b: Vector = {}): Vector {
  const out = { ...a }
  for (const key of Object.keys(b)) out[key] = Math.max(out[key] || 0, b[key])
  return out
}
export function patchRow(old: Row | undefined, op: Mutation, actor: string): Row {
  if (old && old.kind !== op.kind) throw new Error('Identificador associado a outro tipo de registro.')
  const now = new Date().toISOString()
  const row: Row = old ? { ...old } : { id: op.id, kind: op.kind, createdAt: now, deleted: false }
  const clock = { ...(row.__clock || {}) }
  let changed = false
  for (const [field, value] of Object.entries(op.patch)) {
    if (reserved.has(field) || value === undefined || Object.is(row[field], value)) continue
    row[field] = value
    clock[field] = { ...clock[field], [actor]: (clock[field]?.[actor] || 0) + 1 }
    changed = true
  }
  if (old && !changed) return old
  return { ...row, updatedAt: now, rev: (row.rev || 0) + 1, origin: actor, __clock: clock }
}
function writing(fn: (prepared: Prepared) => Promise<void>, replace = false) {
  return withCriticalOperation(() => performWrite(fn, replace))
}
async function performWrite(fn: (prepared: Prepared) => Promise<void>, replace: boolean) {
  await initDB()
  pending++
  saveStatus = 'saving'
  notify()
  const prepared: Prepared = new Map()
  try {
    // WebKit may reject Blob/File values in IndexedDB. Prepare ArrayBuffers OUTSIDE
    // the transaction, then reread the latest state and commit under a fresh lock.
    for (;;) {
      try { await fn(prepared); break }
      catch (e) {
        if (!(e instanceof BytesRequired)) throw e
        for (const asset of e.assets) if (!prepared.has(asset.id)) {
          prepared.set(asset.id, {id: asset.id, bytes: await asset.blob.arrayBuffer(), mime: 'application/pdf'})
        }
      }
    }
    channel?.postMessage(replace ? 'replace' : 'change')
    await refresh(replace)
    if (!--pending) saveStatus = 'saved'
    errorDetail = ''
  } catch (e) {
    pending--
    saveStatus = 'error'
    errorDetail = friendlyStorageError(e)
    throw new Error(errorDetail)
  } finally { notify() }
}
async function writeOps(ops: Mutation[], prepared: Prepared) {
  if (!ops.length) return
  const ids = [...new Set(ops.map(op => op.id))]
  const stored = await db.rows.bulkGet(ids)
  const updated = new Map<string, Row>()
  const previous = new Map(ids.map((id, i) => [id, stored[i]]))
  for (const op of ops) {
    const before = updated.get(op.id) ?? previous.get(op.id)
    const next = patchRow(before, op, device.id)
    if (next !== before) updated.set(op.id, next)
  }
  if (updated.size) await db.rows.bulkPut(await toDisk([...updated.values()], prepared))
  if (ops.some(op => op.kind === 'asset' && op.patch.deleted === true)) await collectUnused()
}
export async function batch(ops: Mutation[]) {
  if (ops.length) await writing(staged => db.transaction('rw', db.rows, db.binaries, db.meta, () => writeOps(ops, staged)))
}
export function put(kind: string, id: string, patch: Record<string, any>) { return batch([{ id, kind, patch }]) }
export function remove(id: string) {
  return atomic(all => {
    const row = all.find(r => r.id === id)
    return row ? [{ kind: row.kind, id, patch: row.kind === 'asset' ? {deleted:true, blob:null} : {deleted:true} }] : []
  })
}
export function atomic(fn: (live: Row[]) => Mutation[]) {
  return writing(staged => db.transaction('rw', db.rows, db.binaries, db.meta, async () => {
    const live = (await db.rows.toArray()).filter(r => !r.deleted)
    await writeOps(fn(live), staged)
  }))
}
// All import decisions are calculated again under the same write lock used to apply them.
export function commitTransfer(fn: (all: Row[]) => Row[], replace = false) {
  return writing(staged => db.transaction('rw', db.rows, db.binaries, db.meta, async () => {
    const physical = await db.rows.toArray()
    const after = fn(physical)
    const snapshot = await toDisk(physical, staged)
    const stored = await toDisk(after, staged)
    await db.meta.put({ key: 'recovery', value: { at: new Date().toISOString(), rows: snapshot } })
    if (replace) await db.rows.clear()
    await db.rows.bulkPut(stored)
    const saved = await db.rows.bulkGet(stored.map(r => r.id))
    if (saved.some((row,i) => !row || row.kind !== stored[i].kind || row.rev !== stored[i].rev)) throw new Error('A conferência dos dados importados falhou.')
    await collectUnused()
  }), true)
}
export async function recoveryDate(): Promise<string | undefined> { return (await db.meta.get('recovery'))?.value?.at }
export function recoverPrevious() {
  return writing(staged => db.transaction('rw', db.rows, db.binaries, db.meta, async () => {
    const snapshot = await db.meta.get('recovery')
    if (!snapshot) throw new Error('Não há ponto de recuperação.')
    const stored = await toDisk(snapshot.value.rows, staged)
    await db.rows.clear()
    await db.rows.bulkPut(stored)
    await db.meta.delete('recovery')
    await collectUnused()
  }), true)
}
export function resetDB() {
  return writing(staged => db.transaction('rw', db.rows, db.binaries, db.meta, async () => {
    const stored = await toDisk(await db.rows.toArray(), staged)
    await db.meta.put({ key: 'recovery', value: { at: new Date().toISOString(), rows: stored } })
    await db.rows.clear()
    await db.rows.bulkAdd(seedRows())
    await collectUnused()
  }), true)
}
