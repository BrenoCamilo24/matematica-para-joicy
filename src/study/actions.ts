import { atomic, type Row } from '../db'
import { summary, type Mutation } from './model'

type Edits = Mutation[] | ((rows: Row[]) => Mutation[])

/** Re-read records under the write lock so simultaneous tabs cannot double-log a transition. */
export async function saveStudy(topicId: string, edit: Edits) {
  await atomic((rows) => {
    const changes = typeof edit === 'function' ? edit(rows) : edit
    if (!changes.length) return []
    const snapshot = new Map(rows.map((row) => [row.id, row]))
    const previous = snapshot.get(topicId)
    if (!previous) throw new Error('Este conteúdo deixou de estar disponível. Reabra o dia.')
    for (const { kind, id, patch } of changes) {
      snapshot.set(id, { ...snapshot.get(id), ...patch, id, kind })
    }
    const next = snapshot.get(topicId)!
    const oldStatus = summary([previous], rows).completed
    const nextStatus = summary([next], [...snapshot.values()]).completed
    const manualChanged =
      previous.manualCompletion?.reason !== next.manualCompletion?.reason ||
      previous.manualCompletion?.at !== next.manualCompletion?.at
    if (oldStatus === nextStatus && !manualChanged) return changes
    return [
      ...changes,
      {
        kind: 'completion',
        id: crypto.randomUUID(),
        patch: {
          topicId,
          at: new Date().toISOString(),
          version: next.questionVersion || 'v1',
          completed: Boolean(nextStatus),
          method: next.manualCompletion ? 'manual' : 'automatic',
          reason: next.manualCompletion?.reason || '',
        },
      },
    ]
  })
}

export function toolHref(tool: string, topic: Row, question?: Row, attempt?: Row) {
  const search = new URLSearchParams({ topic: topic.id })
  if (question) search.set('question', question.id)
  if (attempt) search.set('attempt', attempt.id)
  return `#/ferramentas/${tool}?${search}`
}
