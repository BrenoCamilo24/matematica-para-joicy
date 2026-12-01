import 'fake-indexeddb/auto'
import { beforeAll, expect, it } from 'vitest'
import { getRow, getRows, initDB, type Row } from '../db'
import { saveStudy } from './actions'
import { activeQuestions, recordAttempt, resizeQuestions, summary, attemptsFor } from './model'

beforeAll(async () => {
  await initDB()
})

it('grava a mudança de conclusão e os registros relacionados na mesma operação', async () => {
  const t = getRow('topic-01')!
  await saveStudy(t.id, (rows) => [
    ...resizeQuestions(t, rows, 1),
    { kind: 'topic', id: t.id, patch: { theory: true } },
  ])
  const current = getRow(t.id)!
  const q = activeQuestions(current, getRows())[0]
  await saveStudy(t.id, [recordAttempt(current, q, [], 'wrong', true)])
  expect(getRows('completion').filter((r) => r.topicId === t.id)).toMatchObject([
    { completed: true, method: 'automatic' },
  ])
  await saveStudy(t.id, [recordAttempt(current, q, attemptsFor(q.id, getRows()), 'pending', true)])
  expect(
    getRows('completion')
      .filter((r) => r.topicId === t.id)
      .map((r) => r.completed)
      .sort(),
  ).toEqual([false, true])
  expect(summary([getRow(t.id)!], getRows())).toMatchObject({ corrected: 0, attempts: 2, completed: 0 })
})

it('preserva a sequência de duas novas tentativas concorrentes', async () => {
  const t = getRow('topic-02')!
  await saveStudy(t.id, (rows) => resizeQuestions(t, rows, 1))
  const q = activeQuestions(t, getRows())[0]
  const retry = (rows: Row[]) => [recordAttempt(t, q, attemptsFor(q.id, rows), 'pending', true)]
  await Promise.all([saveStudy(t.id, retry), saveStudy(t.id, retry)])
  expect(attemptsFor(q.id, getRows()).map((r) => r.sequence)).toEqual([1, 2])
})

it('reverte toda a edição se algum registro relacionado for inválido', async () => {
  const t = getRow('topic-03')!
  await expect(
    saveStudy(t.id, [
      { kind: 'topic', id: t.id, patch: { theory: true } },
      { kind: 'question', id: t.id, patch: { number: 1 } },
    ]),
  ).rejects.toThrow()
  expect(getRow(t.id)?.theory).toBe(false)
})
