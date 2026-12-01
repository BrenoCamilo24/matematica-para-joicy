import { describe, expect, it } from 'vitest'
import { materialChanges, type Candidate } from './materials'
import type { Row } from '../db'

const hash = 'a'.repeat(64),
  oldHash = 'b'.repeat(64)
const newPDF: Candidate = {
  title: 'Material',
  url: null,
  pageCount: 2,
  hash,
  blob: new Blob(['%PDF-1.7 teste']),
}
const oldPDF: Row = {
  kind: 'document',
  id: 'doc:t1:questions',
  topicId: 't1',
  slot: 'questions',
  versionId: 'v1',
  assetId: 'asset:' + oldHash,
}
const oldAsset: Row = {
  kind: 'asset',
  id: 'asset:' + oldHash,
  hash: oldHash,
  blob: new Blob(['antigo']),
}
const key: Row = { ...oldPDF, id: 'doc:t1:answers', slot: 'answers' }

describe('transações de documentos', () => {
  it('adiciona os metadados e o binário de forma indivisível', () => {
    const ops = materialChanges([], 't1', 'theory', undefined, newPDF, false)
    expect(ops).toHaveLength(2)
    expect(ops.map((row) => row.kind)).toEqual(['asset', 'document'])
    expect(ops[1].patch.assetId).toBe(ops[0].id)
  })
  it('reutiliza o hash existente em diferentes espaços', () => {
    const asset = { ...oldAsset, id: 'asset:' + hash, hash }
    const ops = materialChanges([asset], 't2', 'theory', undefined, newPDF, false)
    expect(ops).toHaveLength(1)
    expect(ops[0].patch.assetId).toBe(asset.id)
  })
  it('restaura a leitura de uma transferência rápida ao importar o hash correspondente', () => {
    const ops = materialChanges(
      [{ ...oldPDF, assetId: 'asset:' + hash }],
      't1',
      'questions',
      'v1',
      newPDF,
      false,
    )
    expect(ops.find((op) => op.kind === 'document')?.patch.versionId).toBe('v1')
  })
  it('preserva tentativas e não descarta um binário ainda referenciado', () => {
    const ops = materialChanges([oldPDF, oldAsset, key], 't1', 'questions', 'v1', newPDF, false)
    expect(ops.some((op) => op.kind === 'topic')).toBe(false)
    expect(ops.some((op) => op.id === oldAsset.id)).toBe(false)
    expect(ops.find((op) => op.kind === 'document')?.patch.versionId).not.toBe('v1')
  })
  it('desvincula o antigo gabarito e inicia uma nova versão sem alterar as tentativas', () => {
    const attempt = { kind: 'attempt', id: 'attempt1', topicId: 't1' }
    const ops = materialChanges([oldPDF, oldAsset, key, attempt], 't1', 'questions', 'v1', newPDF, true)
    expect(ops.find((op) => op.id === key.id)?.patch.deleted).toBe(true)
    expect(ops.find((op) => op.kind === 'topic')?.patch.questionCount).toBe(0)
    expect(ops.some((op) => op.id === attempt.id)).toBe(false)
  })
  it('libera somente o último vínculo e bloqueia substituição após mudança concorrente', () => {
    const unlink = materialChanges([oldPDF, oldAsset, key], 't1', 'questions', 'v1', null, false)
    expect(unlink).toHaveLength(1)
    const last = materialChanges([oldPDF, oldAsset], 't1', 'questions', 'v1', null, false)
    expect(last.find((op) => op.id === oldAsset.id)?.patch.blob).toBeNull()
    expect(() => materialChanges([oldPDF], 't1', 'questions', 'outro', null, false)).toThrow(/outra aba/)
  })
})

describe('remapeamento de uma lista reordenada', () => {
  const topic: Row = { kind: 'topic', id: 't1', questionCount: 3 }
  const rows = [
    topic,
    oldPDF,
    ...[1, 2, 3].map((number) => ({
      kind: 'question',
      id: 'q' + number,
      topicId: 't1',
      version: 'v1',
      number,
    })),
  ]
  it('mantém os IDs ligados a tentativas, anotações e rascunhos', () => {
    const ops = materialChanges(rows, 't1', 'questions', 'v1', newPDF, false, {
      version: 'v1',
      oldNumbers: [3, 2, 1],
    })
    expect(ops.filter((op) => op.kind === 'question')).toEqual([
      { kind: 'question', id: 'q3', patch: { number: 1, page: null } },
      { kind: 'question', id: 'q1', patch: { number: 3, page: null } },
    ])
  })
  it('recusa mapeamento incompleto ou duplicado e versão obsoleta antes de escrever', () => {
    for (const oldNumbers of [
      [1, 1, 3],
      [1, 2],
      [1, 2, 4],
    ])
      expect(() =>
        materialChanges(rows, 't1', 'questions', 'v1', newPDF, false, { version: 'v1', oldNumbers }),
      ).toThrow()
    expect(() =>
      materialChanges(rows, 't1', 'questions', 'v1', newPDF, false, {
        version: 'v2',
        oldNumbers: [1, 2, 3],
      }),
    ).toThrow()
  })
})

it('gera nova versão quando um endereço remoto passa a apontar para outro PDF', () => {
  const url = 'https://example.org/lista.pdf'
  const doc = { ...oldPDF, assetId: null, url, sourceHash: oldHash }
  const candidate: Candidate = {
    title: 'Lista',
    url,
    pageCount: 2,
    blob: null,
    hash: null,
    sourceHash: hash,
  }
  const changed = materialChanges([doc], 't1', 'questions', 'v1', candidate, false)
  expect(changed[0].patch.versionId).not.toBe('v1')
  expect(changed[0].patch.sourceHash).toBe(hash)
})
