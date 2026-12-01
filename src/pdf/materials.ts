import { atomic, hasAssetBytes, type Mutation, type Row } from '../db'
import { activeQuestions, newListPatch, versionOf } from '../study/model'
import { documentId, type Slot } from './model'

export type Candidate = {
  title: string
  url: string | null
  pageCount: number | null
  hash: string | null
  blob: Blob | null
  sourceHash?: string | null
}
export type Mapping = { version: string; oldNumbers: number[] }
export function remapQuestions(rows: Row[], topicId: string, mapping: Mapping): Mutation[] {
  const topic = rows.find((row) => row.id === topicId)
  if (!topic || versionOf(topic) !== mapping.version)
    throw new Error('A versão da lista mudou. Confira a numeração novamente.')
  const questions = activeQuestions(topic, rows)
  const byNumber = new Map(questions.map((q) => [q.number, q]))
  const { oldNumbers } = mapping
  if (
    oldNumbers.length !== questions.length ||
    new Set(oldNumbers).size !== oldNumbers.length ||
    oldNumbers.some((n) => !byNumber.has(n))
  ) {
    throw new Error(
      'Informe cada número da lista atual exatamente uma vez, na ordem em que aparece no novo PDF.',
    )
  }
  return oldNumbers.flatMap((oldNumber, i) =>
    oldNumber === i + 1
      ? []
      : [
          {
            kind: 'question',
            id: byNumber.get(oldNumber)!.id,
            patch: { number: i + 1, page: null },
          },
        ],
  )
}

function releaseUnused(rows: Row[], id: string, assetId: string | null | undefined): Mutation[] {
  if (!assetId || !rows.some((r) => r.kind === 'asset' && r.id === assetId)) return []
  if (rows.some((r) => r.kind === 'document' && r.id !== id && r.assetId === assetId)) return []
  return [{ kind: 'asset', id: assetId, patch: { deleted: true, blob: null } }]
}
export function materialChanges(
  rows: Row[],
  topicId: string,
  slot: Slot,
  previousVersion: string | undefined,
  candidate: Candidate | null,
  newList: boolean,
  mapping?: Mapping,
  expectedListVersion?: string,
): Mutation[] {
  const id = documentId(topicId, slot)
  const old = rows.find((row) => row.id === id)
  const topic = rows.find((row) => row.id === topicId)
  if (slot !== 'theory' && expectedListVersion && (!topic || versionOf(topic) !== expectedListVersion)) {
    throw new Error(
      'A lista de exercícios mudou em outra aba. Reabra o material para conferir a versão atual.',
    )
  }
  if (old?.versionId !== previousVersion)
    throw new Error('O material mudou em outra aba. Confira a versão atual antes de continuar.')
  if (!candidate)
    return old
      ? [{ kind: 'document', id, patch: { deleted: true } }, ...releaseUnused(rows, id, old.assetId)]
      : []
  const assetId = candidate.hash ? 'asset:' + candidate.hash : null
  const ops: Mutation[] = []
  if (assetId && candidate.blob && !rows.some((row) => row.id === assetId && hasAssetBytes(row))) {
    ops.push({
      kind: 'asset',
      id: assetId,
      patch: { deleted: false, hash: candidate.hash, size: candidate.blob.size, blob: candidate.blob },
    })
  }
  const sourceHash = candidate.sourceHash || candidate.hash || null
  const changedAtSource = sourceHash && old?.sourceHash && sourceHash !== old.sourceHash
  const same =
    old &&
    !changedAtSource &&
    ((assetId && old.assetId === assetId) ||
      (sourceHash && sourceHash === old.sourceHash) ||
      (!old.assetId && candidate.url && old.url === candidate.url))
  ops.push({
    kind: 'document',
    id,
    patch: {
      deleted: false,
      topicId,
      slot,
      assetId,
      sourceHash,
      title: candidate.title,
      url: candidate.url || (same ? old.url : null) || null,
      pageCount: candidate.pageCount,
      versionId: same ? old.versionId : crypto.randomUUID(),
    },
  })
  if (old?.assetId !== assetId) ops.push(...releaseUnused(rows, id, old?.assetId))
  if (newList && slot !== 'theory') {
    ops.push({ kind: 'topic', id: topicId, patch: newListPatch() })
    // A key belonging to the previous exercises must never be silently shown for a fresh list.
    const otherId = documentId(topicId, slot === 'answers' ? 'questions' : 'answers')
    const other = rows.find((row) => row.id === otherId)
    if (other) {
      ops.push({ kind: 'document', id: otherId, patch: { deleted: true } })
      if (
        other.assetId &&
        other.assetId !== assetId &&
        !rows.some(
          (r) => r.kind === 'document' && r.id !== id && r.id !== otherId && r.assetId === other.assetId,
        )
      ) {
        ops.push({ kind: 'asset', id: other.assetId, patch: { deleted: true, blob: null } })
      }
    }
  }
  if (!newList && mapping && slot !== 'theory') ops.push(...remapQuestions(rows, topicId, mapping))
  return ops
}
export async function saveMaterial(
  topicId: string,
  slot: Slot,
  previousVersion: string | undefined,
  candidate: Candidate | null,
  newList = false,
  mapping?: Mapping,
  expectedListVersion?: string,
) {
  await atomic((rows) =>
    materialChanges(
      rows,
      topicId,
      slot,
      previousVersion,
      candidate,
      newList,
      mapping,
      expectedListVersion,
    ),
  )
}
