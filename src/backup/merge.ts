import { hasAssetBytes, commitTransfer, getDevice, mergeVector, patchRow, reserved, type Row, type Vector } from '../db'
import { recoverImportedTimer } from '../focus/engine'
import { type Package } from './archive'
import { checkReferences, kindCategory, type Category } from './schema'

export interface ImportOptions {
  mode: 'merge' | 'restore' | 'select'
  categories: Category[]
  assets: string[]
  documents?: string[]
}
export type Decision = 'local' | 'incoming' | 'both'
export interface Conflict {
  key: string
  field: string
  local: Row
  incoming: Row
  allowBoth: boolean
  overlap?: boolean
}
export interface Plan {
  records: Row[]
  conflicts: Conflict[]
  added: number
  updated: number
  pdfNew: number
  pdfSame: number
  missing: string[]
  questions: number
  attempts: number
  sessions: number
  estimated: number
}
export const same = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b)
export function compareVector(
  a: Vector = {},
  b: Vector = {},
): 'equal' | 'before' | 'after' | 'concurrent' {
  let less = false,
    greater = false
  for (const actor of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const l = a[actor] || 0,
      r = b[actor] || 0
    if (l < r) less = true
    if (l > r) greater = true
  }
  return less && greater ? 'concurrent' : less ? 'before' : greater ? 'after' : 'equal'
}
function conflictKey(row: Row, other: Row, field: string) {
  return [
    row.id,
    other.id,
    field,
    row.origin,
    row.rev,
    row.updatedAt,
    other.origin,
    other.rev,
    other.updatedAt,
  ].join('|')
}
function conflicts(
  out: Plan,
  local: Row,
  incoming: Row,
  field: string,
  allowBoth = false,
  overlap = false,
) {
  const item = { key: conflictKey(local, incoming, field), local, incoming, field, allowBoth, overlap }
  out.conflicts.push(item)
  return item.key
}
function resolvedRow(local: Row, incoming: Row, selected: Row, actor: string) {
  const merged: Row = {
    ...selected,
    __clock: { ...(selected.__clock || {}) },
    rev: Math.max(local.rev, incoming.rev) + 1,
    origin: actor,
    updatedAt: new Date().toISOString(),
  }
  for (const k of new Set([
    ...Object.keys(local.__clock || {}),
    ...Object.keys(incoming.__clock || {}),
  ])) {
    const combined = mergeVector(local.__clock?.[k], incoming.__clock?.[k])
    merged.__clock[k] = { ...combined, [actor]: (combined[actor] || 0) + 1 }
  }
  return merged
}
function planRecord(
  local: Row,
  incoming: Row,
  plan: Plan,
  decisions: Record<string, Decision>,
  actor: string,
  pkgId: string,
) {
  if (local.kind !== incoming.kind)
    throw Error('Um identificador representa tipos diferentes de registro.')
  const output: Row = { ...local, __clock: { ...local.__clock } }
  let changed = false
  const fields = Object.keys(incoming).filter((k) => !reserved.has(k) && k !== 'blob')
  const differing = fields.filter((k) => !same(local[k], incoming[k]))
  if (differing.length && local.deleted !== incoming.deleted) {
    const tombstone = local.deleted ? local : incoming,
      live = local.deleted ? incoming : local
    const simultaneous = Object.keys(live.__clock).some(
      (k) =>
        k !== 'deleted' &&
        ['before', 'concurrent'].includes(compareVector(tombstone.__clock[k], live.__clock[k])),
    )
    if (simultaneous) {
      const choice = decisions[conflicts(plan, local, incoming, 'deleted')]
      if (!choice) return local
      return resolvedRow(local, incoming, choice === 'incoming' ? incoming : local, actor)
    }
  }
  // A slot version and its PDF/link form one selection.
  if (
    local.kind === 'document' &&
    local.versionId !== incoming.versionId &&
    compareVector(local.__clock?.versionId, incoming.__clock?.versionId) === 'concurrent'
  ) {
    const choice = decisions[conflicts(plan, local, incoming, 'versionId')]
    if (!choice) return local
    return resolvedRow(local, incoming, choice === 'incoming' ? incoming : local, actor)
  }
  for (const key of fields) {
    const left = local.__clock?.[key] || {},
      right = incoming.__clock?.[key] || {}
    const order = compareVector(left, right)
    if (same(local[key], incoming[key])) {
      if (order === 'before' || order === 'concurrent') {
        output.__clock[key] = mergeVector(left, right)
        changed = true
      }
      continue
    }
    if (order === 'after') continue
    if (order === 'before' || !(key in local)) {
      output[key] = incoming[key]
      output.__clock[key] = right
      changed = true
      continue
    }
    const canCopy = ['note', 'formula', 'flashcard', 'sketch'].includes(local.kind)
    const decision = decisions[conflicts(plan, local, incoming, key, canCopy)]
    if (!decision) continue
    if (decision === 'both' && canCopy) {
      const copy = { ...incoming, id: 'copy:' + pkgId + ':' + incoming.id }
      if (!plan.records.some((r) => r.id === copy.id)) plan.records.push(copy)
    }
    if (decision === 'incoming') output[key] = incoming[key]
    const combined = mergeVector(left, right)
    output.__clock[key] = { ...combined, [actor]: (combined[actor] || 0) + 1 }
    changed = true
  }
  if (local.kind === 'asset' && !hasAssetBytes(local) && incoming.blob) {
    output.blob = incoming.blob
    changed = true
  }
  if (!changed) return local
  return {
    ...output,
    origin: actor,
    rev: Math.max(local.rev, incoming.rev) + 1,
    updatedAt: new Date().toISOString(),
  }
}
function footprint(rows: Row[]) {
  return rows.reduce(
    (size, r) =>
      size +
      (r.blob instanceof Blob ? r.blob.size : 0) +
      JSON.stringify({ ...r, blob: undefined }).length * 2,
    0,
  )
}
export function preview(
  pkg: Package,
  all: Row[],
  options: ImportOptions,
  decisions: Record<string, Decision> = {},
  actor = getDevice().id,
): Plan {
  const restoring = options.mode === 'restore'
  if (restoring && pkg.manifest.mode !== 'full')
    throw Error('Somente um backup completo pode substituir os dados locais.')
  const cats = new Set(options.categories),
    assets = new Set(options.assets)
  const incoming: Row[] = []
  const liveTimer = all.find((r) => r.kind === 'timer' && !r.deleted)?.active?.id
  for (const r of pkg.rows) {
    if (
      options.mode === 'select' &&
      options.documents &&
      ((r.kind === 'document' && !options.documents.includes(r.id)) ||
        (r.kind === 'reading' && !options.documents.includes(r.documentId)))
    )
      continue
    if (
      options.mode === 'select' &&
      (!cats.has(kindCategory[r.kind]) || (r.kind === 'asset' && !assets.has(r.id)))
    )
      continue
    if ((options.mode === 'select' || pkg.manifest.mode !== 'full') && r.deleted) continue
    if (r.kind === 'timer') {
      const recovered = recoverImportedTimer(r, Date.parse(pkg.manifest.exportedAt))
      if (
        recovered &&
        (restoring || liveTimer !== recovered.id) &&
        !pkg.rows.some((x) => x.id === recovered.id)
      ) {
        const made = patchRow(undefined, recovered, pkg.manifest.device.id)
        incoming.push({ ...made, updatedAt: pkg.manifest.exportedAt, createdAt: r.createdAt })
      }
    } else incoming.push(r)
  }
  const localMap = new Map(all.map((r) => [r.id, r]))
  const plan: Plan = {
    records: [],
    conflicts: [],
    added: 0,
    updated: 0,
    pdfNew: 0,
    pdfSame: 0,
    missing: [],
    questions: 0,
    attempts: 0,
    sessions: 0,
    estimated: 0,
  }
  const sessions = all.filter((r) => r.kind === 'session' && !r.deleted)
  for (const row of incoming) {
    const original = localMap.get(row.id)
    if (row.kind === 'asset') {
      if (hasAssetBytes(original)) plan.pdfSame++
      else plan.pdfNew++
    }
    if (row.kind === 'attempt') plan.attempts++
    if (row.kind === 'question') plan.questions++
    if (row.kind === 'session') {
      plan.sessions++
      if (!restoring && !original) {
        let skip = false
        const superseded: Row[] = []
        for (const other of sessions) {
          if (
            other.origin === row.origin ||
            other.endedAt <= row.startedAt ||
            other.startedAt >= row.endedAt
          )
            continue
          const choice = decisions[conflicts(plan, other, row, 'interval', true, true)]
          if (choice === 'local') skip = true
          if (choice === 'incoming')
            superseded.push(
              patchRow(other, { kind: 'session', id: other.id, patch: { deleted: true } }, actor),
            )
        }
        if (skip) {
          plan.records.push(
            patchRow(row, { kind: 'session', id: row.id, patch: { deleted: true } }, actor),
          )
          continue
        }
        plan.records.push(...superseded)
      }
    }
    if (restoring || !original) {
      plan.records.push(row)
      if (!original) plan.added++
      else plan.updated++
    } else {
      const result = planRecord(original, row, plan, decisions, actor, pkg.manifest.packageId)
      if (result !== original) {
        plan.records.push(result)
        plan.updated++
      }
    }
  }
  const merged = new Map((restoring ? [] : all).map((r) => [r.id, r]))
  for (const row of plan.records) merged.set(row.id, row)
  // A chosen slot may still refer to an asset removed by another installation.
  // Keep any verified binary reachable from the final set of slots.
  const importedAssets = new Map(incoming.filter((r) => r.kind === 'asset').map((r) => [r.id, r]))
  for (const doc of merged.values()) {
    const id = doc.assetId
    if (doc.deleted || doc.kind !== 'document' || !id) continue
    const asset = merged.get(id)
    if (!asset || !asset.deleted) continue
    const available = [asset, importedAssets.get(id), !restoring ? localMap.get(id) : undefined].find(r => r?.blob instanceof Blob || r?.__binary)
    if (!available) continue
    const keep = patchRow(asset, { id, kind: 'asset', patch: { deleted: false, ...(available.blob ? {blob: available.blob} : {}) } }, actor)
    if (available.__binary) keep.__binary = true
    plan.records = plan.records.filter((r) => r.id !== id)
    plan.records.push(keep)
    merged.set(id, keep)
  }
  plan.missing = [
    ...new Set(
      incoming
        .filter((r) => r.kind === 'document' && !r.deleted)
        .map((r) => merged.get(r.id)?.assetId)
        .filter((id) => id && !hasAssetBytes(merged.get(id))),
    ),
  ] as string[]
  checkReferences(plan.records, restoring ? [] : all, restoring)
  plan.estimated = footprint(all) + footprint(plan.records)
  return plan
}
export async function applyPackage(
  pkg: Package,
  options: ImportOptions,
  decisions: Record<string, Decision>,
  filename: string,
) {
  const stats =
    typeof navigator !== 'undefined' && navigator.storage?.estimate
      ? await navigator.storage.estimate().catch(() => null)
      : null
  const actor = getDevice().id
  return commitTransfer((all) => {
    const plan = preview(pkg, all, options, decisions, actor)
    if (plan.conflicts.some((c) => !decisions[c.key]))
      throw Error('Há conflitos sem decisão. Confira a prévia atualizada.')
    if (stats?.quota && stats.quota - (stats.usage || 0) < plan.estimated)
      throw Error('Espaço insuficiente para aplicar a transferência e manter uma cópia de recuperação.')
    const item = patchRow(
      undefined,
      {
        id: crypto.randomUUID(),
        kind: 'transfer',
        patch: {
          direction: 'import',
          at: new Date().toISOString(),
          mode: pkg.manifest.mode,
          fileName: filename,
          device: pkg.manifest.device.name,
          count: plan.records.length,
          bytes: pkg.bytes,
          result: 'Concluída',
          packageId: pkg.manifest.packageId,
        },
      },
      actor,
    )
    return [...plan.records, item]
  }, options.mode === 'restore')
}
