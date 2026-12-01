import { atomic, type Row } from '../db'
import {
  addCycle,
  changeRest,
  finish,
  guardClock,
  inspect,
  MIN,
  pause,
  resume,
  startSession,
  TIMER_ID,
  type Session,
  type TimerConfig,
} from './engine'

export type Command =
  | { type: 'start'; config: TimerConfig; topicId: string; id: string }
  | {
      type: 'pause' | 'resume' | 'finish' | 'discard' | 'cycle' | 'skip' | 'extend' | 'sync'
      id: string
      skew?: boolean
    }

export function transition(rows: Row[], command: Command, now: number) {
  const current = rows.find((r) => r.id === TIMER_ID)?.active as Session | null
  const write = (active: Session | null) => ({ kind: 'timer', id: TIMER_ID, patch: { active } })
  if (command.type === 'start') {
    if (current) throw Error('Uma sessão já está em andamento. Retome-a para continuar.')
    return [write(startSession(command.config, command.topicId, now, command.id))]
  }
  if (!current || current.id !== command.id) return []
  if (command.type === 'discard') return [write(null)]
  let next = guardClock(current, now, command.skew)
  if (command.type === 'finish' || inspect(next, now).ended) {
    return [{ kind: 'session', id: next.id, patch: finish(next, now) }, write(null)]
  }
  switch (command.type) {
    case 'pause':
      next = pause(next, now)
      break
    case 'resume':
      next = resume(next, now)
      break
    case 'cycle':
      next = addCycle(next, now)
      break
    case 'skip':
      next = changeRest(next, now, 'skip')
      break
    case 'extend':
      next = changeRest(next, now, 5 * MIN)
      break
    case 'sync':
      if (!next.clockIssue && next.pausedAt === null && now - next.updatedAt >= MIN)
        next = { ...next, updatedAt: now }
      break
  }
  return current === next ? [] : [write(next)]
}
export async function run(command: Command) {
  await atomic((rows) => transition(rows, command, Date.now()))
}
