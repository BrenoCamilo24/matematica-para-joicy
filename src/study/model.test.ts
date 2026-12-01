import { describe, it, expect } from 'vitest'
import type { Row } from '../db'
import {
  activeQuestions,
  attemptsFor,
  formatRate,
  moveTopic,
  newListPatch,
  recordAttempt,
  resizeQuestions,
  studyIndex,
  summary,
  type Mutation,
} from './model'

const topic: Row = { kind: 'topic', id: 't', title: 'Geometria', day: 1, order: 0, theory: false }
const other: Row = { kind: 'topic', id: 'u', title: 'Álgebra', day: 1, order: 1, theory: false }
function apply(rows: Row[], ops: Mutation[]) {
  const map = new Map(rows.map((row) => [row.id, row]))
  for (const op of ops) map.set(op.id, { ...map.get(op.id), ...op.patch, id: op.id, kind: op.kind })
  return [...map.values()]
}
function setup(size: number) {
  const rows = apply([topic, other], resizeQuestions(topic, [topic, other], size))
  return { t: rows.find((r) => r.id === topic.id)!, rows, questions: activeQuestions(topic, rows) }
}

describe('Questões e progresso', () => {
  it('mantém vazio o aproveitamento sem registros', () => {
    expect(summary([topic], [])).toMatchObject({
      completed: 0,
      studied: 0,
      solved: 0,
      corrected: 0,
      rate: null,
      initialRate: null,
      attempts: 0,
    })
    expect(formatRate(null)).toBe('Ainda sem dados')
  })
  it('gera uma identidade estável para cada exercício', () => {
    const { rows, questions } = setup(3)
    expect(questions.map((q) => q.number)).toEqual([1, 2, 3])
    expect(new Set(questions.map((q) => q.id)).size).toBe(3)
    expect(activeQuestions(topic, apply(rows, resizeQuestions(topic, rows, 4))).slice(0, 3)).toEqual(
      questions,
    )
  })
  it('conta as resoluções únicas sem incluir tentativas pendentes no aproveitamento', () => {
    const {
      t,
      rows,
      questions: [q, r],
    } = setup(2)
    const next = apply(rows, [
      recordAttempt(t, q, [], 'pending', true),
      recordAttempt(t, r, [], 'correct', true),
    ])
    expect(summary([t], next)).toMatchObject({ solved: 2, corrected: 1, attempts: 2, rate: 100 })
  })
  it('separa correção de lançamento de uma nova tentativa', () => {
    const {
      t,
      rows,
      questions: [q],
    } = setup(1)
    const first = apply(rows, [recordAttempt(t, q, [], 'wrong', false)])
    const edited = apply(first, [recordAttempt(t, q, attemptsFor(q.id, first), 'correct', false)])
    expect(summary([t], edited)).toMatchObject({ attempts: 1, wrong: 0, recovered: 0, initialRate: 100 })
    const second = apply(first, [recordAttempt(t, q, attemptsFor(q.id, first), 'correct', true)])
    expect(summary([t], second)).toMatchObject({
      solved: 1,
      corrected: 1,
      attempts: 2,
      recovered: 1,
      initialRate: 0,
      rate: 100,
    })
  })
  it('uma questão já errada e refeita aguarda nova correção e permanece em recuperação', () => {
    const {
      t,
      rows,
      questions: [q],
    } = setup(1)
    const first = apply(rows, [recordAttempt(t, q, [], 'wrong', false)])
    const retry = apply(first, [recordAttempt(t, q, attemptsFor(q.id, first), 'pending', true)])
    expect(summary([t], retry)).toMatchObject({
      solved: 1,
      corrected: 0,
      initialRate: 0,
      rate: null,
      wrong: 0,
    })
    expect(studyIndex([t], retry)[0].needsReview).toBe(true)
  })
  it('preserva a dúvida independentemente do resultado', () => {
    const {
      t,
      rows,
      questions: [q],
    } = setup(1)
    const corrected = apply(rows, [
      { id: q.id, kind: 'question', patch: { doubt: true } },
      recordAttempt(t, q, [], 'correct', false),
    ])
    expect(summary([t], corrected)).toMatchObject({ correct: 1, doubts: 1, rate: 100 })
    expect(studyIndex([t], corrected)[0].needsReview).toBe(true)
  })
  it('exige teoria estudada e todos corrigidos, independentemente de erros', () => {
    const {
      t,
      rows,
      questions: [q],
    } = setup(1)
    const edited = apply(rows, [recordAttempt(t, q, [], 'wrong', false)])
    expect(summary([t], edited).completed).toBe(0)
    expect(summary([{ ...t, theory: true }], edited).completed).toBe(1)
    expect(summary([{ ...topic, theory: true }], []).completed).toBe(0)
  })
  it('reconhece conclusão manual justificada e permite desfazê-la', () => {
    const manual = { ...topic, manualCompletion: { reason: 'Revisão oral concluída', at: '2026-12-01' } }
    expect(summary([manual], []).completed).toBe(1)
    expect(summary([{ ...manual, manualCompletion: null }], []).completed).toBe(0)
    expect(summary([{ ...manual, manualCompletion: { reason: ' ' } }], []).completed).toBe(0)
  })
  it('arquiva apenas as questões excedentes e reativa o histórico da mesma lista', () => {
    const {
      t,
      rows,
      questions: [, q],
    } = setup(2)
    const edited = apply(rows, [recordAttempt(t, q, [], 'correct', true)])
    const reduced = apply(edited, resizeQuestions(t, edited, 1))
    expect(summary([t], reduced).solved).toBe(0)
    expect(attemptsFor(q.id, reduced)).toHaveLength(1)
    const increased = apply(reduced, resizeQuestions(t, reduced, 2))
    expect(summary([t], increased).solved).toBe(1)
  })
  it('isola versões anteriores sem apagar registros', () => {
    const {
      t,
      rows,
      questions: [q],
    } = setup(1)
    const edited = apply(rows, [recordAttempt(t, q, [], 'wrong', false)])
    const replacement = { ...t, ...newListPatch() }
    const next = apply(edited, resizeQuestions(replacement, edited, 1))
    expect(attemptsFor(q.id, next)).toHaveLength(1)
    expect(studyIndex([replacement], next)).toHaveLength(1)
    expect(summary([replacement], next)).toMatchObject({ wrong: 0, initialRate: null, attempts: 0 })
  })
  it('valida a quantidade antes de alterar a lista', () => {
    for (const invalid of [-1, 0.1, 1001, Infinity, NaN])
      expect(() => resizeQuestions(topic, [], invalid)).toThrow()
  })
  it('reordena e muda temas de dia sem afetar os registros relacionados', () => {
    const {
      t,
      rows,
      questions: [q],
    } = setup(1)
    const edited = apply(rows, [recordAttempt(t, q, [], 'correct', true)])
    const swapped = apply(edited, moveTopic(t, edited, 1, 1))
    expect(swapped.find((r) => r.id === t.id)?.order).toBe(1)
    const moved = apply(swapped, moveTopic(t, swapped, 2))
    expect(moved.find((r) => r.id === t.id)).toMatchObject({ day: 2, id: t.id, title: t.title })
    expect(summary([t], moved).correct).toBe(1)
  })
  it('preserva as identidades ao trocar a numeração', () => {
    const {
      t,
      rows,
      questions: [one, two],
    } = setup(2)
    const next = apply(rows, [
      recordAttempt(t, one, [], 'correct', true),
      { kind: 'question', id: one.id, patch: { number: 2 } },
      { kind: 'question', id: two.id, patch: { number: 1 } },
    ])
    const states = studyIndex([t], next)
    expect(states[0].solved).toBe(false)
    expect(states[1].question.number).toBe(2)
    expect(states[1].latest.result).toBe('correct')
  })
  it('exclui outros conteúdos do resumo de um dia', () => {
    const sr = setup(1)
    const second = apply(sr.rows, resizeQuestions(other, sr.rows, 1))
    const another = activeQuestions(other, second)[0]
    const recorded = apply(second, [recordAttempt(other, another, [], 'correct', true)])
    expect(summary([sr.t], recorded).solved).toBe(0)
    expect(summary([other], recorded).solved).toBe(1)
  })
})
