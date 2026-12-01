import type { Row } from '../db'

export type Mutation = { kind: string; id: string; patch: Record<string, unknown> }
export type Result = 'correct' | 'wrong' | 'pending'
export const resultLabel: Record<Result, string> = {
  correct: 'Correta',
  wrong: 'Errada',
  pending: 'Aguardando correção',
}
export const versionOf = (topic: Row): string => topic.questionVersion || 'v1'
export const questionId = (topic: Row, number: number) => `q:${topic.id}:${versionOf(topic)}:${number}`
export const newListPatch = () => ({
  questionVersion: crypto.randomUUID(),
  questionCount: 0,
  manualCompletion: null,
  selectedQuestion: null,
})

export function activeQuestions(topic: Row, rows: Row[]) {
  return rows
    .filter(
      (r) =>
        r.kind === 'question' && r.topicId === topic.id && r.version === versionOf(topic) && !r.archived,
    )
    .sort((a, b) => a.number - b.number)
}

export function attemptsFor(questionId: string, rows: Row[]) {
  return rows.filter((r) => r.kind === 'attempt' && r.questionId === questionId).sort(compareAttempts)
}

function compareAttempts(a: Row, b: Row) {
  return a.sequence - b.sequence || a.id.localeCompare(b.id)
}

function isCorrected(attempt?: Row) {
  return attempt?.resolved && (attempt.result === 'correct' || attempt.result === 'wrong')
}

export function questionState(question: Row, history: Row[]) {
  const valid = history.filter((a) => a.resolved)
  const latest = history[history.length - 1]
  const initial = valid.find(isCorrected)
  const hadError = valid.some((a) => a.result === 'wrong')
  return {
    question,
    latest,
    initial,
    history,
    hadError,
    solved: valid.length > 0,
    corrected: Boolean(isCorrected(latest)),
    recovered: hadError && latest?.resolved && latest.result === 'correct',
    needsReview: Boolean(question.doubt || (hadError && latest?.result !== 'correct')),
  }
}

export function studyIndex(topics: Row[], rows: Row[]) {
  const allowed = new Map(topics.map((t) => [t.id, versionOf(t)]))
  const groups = new Map<string, Row[]>()
  for (const row of rows) {
    if (row.kind === 'attempt' && allowed.get(row.topicId) === row.version) {
      const history = groups.get(row.questionId) || []
      history.push(row)
      groups.set(row.questionId, history)
    }
  }
  const states = rows
    .filter((r) => r.kind === 'question' && !r.archived && allowed.get(r.topicId) === r.version)
    .sort((a, b) => a.number - b.number)
    .map((q) => questionState(q, (groups.get(q.id) || []).sort(compareAttempts)))
  return states
}

export function summary(topics: Row[], rows: Row[]) {
  const states = studyIndex(topics, rows)
  const totals = new Map<string, { size: number; corrected: number }>()
  let solved = 0,
    corrected = 0,
    correct = 0,
    doubts = 0,
    attempts = 0,
    recovered = 0,
    initialCorrect = 0,
    initialTotal = 0
  for (const state of states) {
    const id = state.question.topicId
    const tally = totals.get(id) || { size: 0, corrected: 0 }
    tally.size++
    if (state.corrected) {
      tally.corrected++
      corrected++
    }
    totals.set(id, tally)
    if (state.solved) solved++
    if (state.corrected && state.latest.result === 'correct') correct++
    if (state.question.doubt) doubts++
    if (state.recovered) recovered++
    attempts += state.history.length
    if (state.initial) {
      initialTotal++
      if (state.initial.result === 'correct') initialCorrect++
    }
  }
  const completed = topics.filter((t) => {
    if (t.manualCompletion?.reason?.trim()) return true
    const tally = totals.get(t.id)
    return Boolean(
      t.theory &&
        tally &&
        tally.size > 0 &&
        tally.size === t.questionCount &&
        tally.corrected === tally.size,
    )
  }).length
  return {
    completed,
    studied: topics.filter((t) => t.theory).length,
    solved,
    corrected,
    correct,
    wrong: corrected - correct,
    doubts,
    attempts,
    recovered,
    initialRate: initialTotal ? (100 * initialCorrect) / initialTotal : null,
    rate: corrected ? (100 * correct) / corrected : null,
  }
}

export function resizeQuestions(topic: Row, rows: Row[], size: number): Mutation[] {
  if (!Number.isSafeInteger(size) || size < 0 || size > 1000)
    throw Error('Informe um número inteiro entre 0 e 1.000.')
  const questions = rows.filter(
    (q) => q.kind === 'question' && q.topicId === topic.id && q.version === versionOf(topic),
  )
  const byNumber = new Map(questions.map((q) => [q.number, q]))
  const changes: Mutation[] = []
  for (let n = 1; n <= size; n++) {
    const existing = byNumber.get(n)
    if (!existing)
      changes.push({
        kind: 'question',
        id: questionId(topic, n),
        patch: {
          number: n,
          topicId: topic.id,
          version: versionOf(topic),
          archived: false,
          doubt: false,
        },
      })
    else if (existing.archived)
      changes.push({ kind: 'question', id: existing.id, patch: { archived: false } })
  }
  for (const q of questions) {
    if (q.number > size && !q.archived)
      changes.push({ kind: 'question', id: q.id, patch: { archived: true } })
  }
  changes.push({
    kind: 'topic',
    id: topic.id,
    patch: {
      questionCount: size,
      selectedQuestion: size ? byNumber.get(1)?.id || questionId(topic, 1) : null,
    },
  })
  return changes
}

export function recordAttempt(
  topic: Row,
  question: Row,
  history: Row[],
  result: Result,
  fresh: boolean,
): Mutation {
  const previous = history[history.length - 1]
  if (previous && !fresh)
    return {
      kind: 'attempt',
      id: previous.id,
      patch: { resolved: true, result, doubt: Boolean(question.doubt) },
    }
  return {
    kind: 'attempt',
    id: crypto.randomUUID(),
    patch: {
      topicId: topic.id,
      questionId: question.id,
      version: versionOf(topic),
      sequence: (previous?.sequence || 0) + 1,
      at: new Date().toISOString(),
      resolved: true,
      result,
      doubt: Boolean(question.doubt),
      note: '',
      sketchId: null,
    },
  }
}

export function moveTopic(topic: Row, all: Row[], day: number, index?: number): Mutation[] {
  if (!Number.isInteger(day) || day < 1 || day > 9) throw Error('Dia fora do planejamento.')
  const inDay = (n: number) =>
    all
      .filter((t) => t.kind === 'topic' && t.day === n && t.id !== topic.id)
      .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))
  const destination = inDay(day)
  destination.splice(
    index === undefined ? destination.length : Math.min(destination.length, Math.max(0, index)),
    0,
    topic,
  )
  const orderChanges = (list: Row[], onDay: number): Mutation[] =>
    list.flatMap((item, order) =>
      item.day === onDay && item.order === order
        ? []
        : [{ kind: 'topic', id: item.id, patch: { day: onDay, order } }],
    )
  return [
    ...orderChanges(destination, day),
    ...(day === topic.day ? [] : orderChanges(inDay(topic.day), topic.day)),
  ]
}

export const formatRate = (n: number | null) => (n === null ? 'Ainda sem dados' : `${Math.round(n)}%`)

export function questionPdfHref(
  topicId: string,
  questionId: string,
  slot: 'questions' | 'answers',
  page?: number,
) {
  const query = new URLSearchParams({ question: questionId })
  if (slot === 'questions' && page && Number.isInteger(page) && page > 0 && page <= 100000)
    query.set('page', String(page))
  return `#/pdf/${encodeURIComponent(topicId)}/${slot}?${query}`
}
