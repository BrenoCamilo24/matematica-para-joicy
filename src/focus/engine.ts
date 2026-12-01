import type { Row } from '../db'

export type Mode = 'free' | 'custom' | 'pomodoro'
export interface TimerConfig {
  mode: Mode
  focusMinutes: number
  breakMinutes: number
  cycles: number
}
export interface Span {
  start: number
  end: number | null
  type: 'focus' | 'rest'
  cycle: number
}
export interface Session {
  id: string
  mode: Mode
  config: TimerConfig
  topicId: string
  startedAt: number
  updatedAt: number
  spans: Span[]
  pausedAt: number | null
  pauses: { start: number; end: number | null }[]
  clockIssue: boolean
  reviewed?: boolean
}
export interface Finished {
  session: Session
  startedAt: number
  endedAt: number
}
export const TIMER_ID = 'timer-active'
export const MIN = 60000
const DAY = 24 * 60 * MIN

function finiteTime(value: number) {
  return Number.isSafeInteger(value) && value >= 0 && value <= 8.64e15
}
function checkTime(value: number) {
  if (!finiteTime(value)) throw Error('O relógio deste dispositivo precisa ser ajustado.')
}
function checkMinutes(value: number, min: number, max: number) {
  if (!Number.isInteger(value) || value < min || value > max)
    throw Error(`Escolha um valor inteiro entre ${min} e ${max}.`)
}

function plan(session: Session, start: number, cycle: number): Span[] {
  return [
    {
      type: 'focus',
      cycle,
      start,
      end: session.mode === 'free' ? null : start + session.config.focusMinutes * MIN,
    },
  ]
}

export function startSession(config: TimerConfig, topicId: string, now: number, id: string): Session {
  checkTime(now)
  if (!['pomodoro', 'custom', 'free'].includes(config.mode))
    throw Error('Modalidade de foco desconhecida.')
  if (config.mode !== 'free') {
    checkMinutes(config.focusMinutes, 1, 720)
    checkMinutes(config.breakMinutes, 0, 180)
    checkMinutes(config.cycles, 1, 20)
  }
  const session: Session = {
    id,
    mode: config.mode,
    config: { ...config },
    topicId,
    startedAt: now,
    updatedAt: now,
    spans: [],
    pausedAt: null,
    pauses: [],
    clockIssue: false,
  }
  let cursor = now
  for (let cycle = 1; cycle <= (session.mode === 'free' ? 1 : config.cycles); cycle++) {
    if (cycle > 1 && config.breakMinutes > 0) {
      const end = cursor + config.breakMinutes * MIN
      session.spans.push({ type: 'rest', start: cursor, end, cycle: cycle - 1 })
      cursor = end
    }
    const [span] = plan(session, cursor, cycle)
    session.spans.push(span)
    cursor = span.end ?? cursor
  }
  return session
}

export function guardClock(session: Session, now: number, skew = false): Session {
  const last = session.updatedAt
  if (session.clockIssue || session.pausedAt !== null) return session
  let safeAt = last
  if (finiteTime(now) && now >= last && !skew) {
    if (session.mode !== 'free') return session
    const open = session.spans[session.spans.length - 1]
    if (open && now - last <= DAY && now - open.start <= DAY) return session
    safeAt = open ? Math.min(last, open.start + DAY) : last
  }
  return {
    ...session,
    pausedAt: safeAt,
    clockIssue: true,
    pauses: [...session.pauses, { start: safeAt, end: null }],
  }
}

export function inspect(session: Session, now: number) {
  const safe = guardClock(session, now)
  const at = Math.max(safe.startedAt, safe.pausedAt ?? now)
  const current = safe.spans.find((span) => span.start <= at && (span.end === null || at < span.end))
  const ranges = elapsedSpans(safe, at)
  const focused = ranges.reduce((sum, s) => sum + (s.type === 'focus' ? s.end! - s.start : 0), 0)
  const total = ranges.reduce((sum, s) => sum + s.end! - s.start, 0)
  const until = safe.spans[safe.spans.length - 1]?.end
  return {
    current,
    at,
    focused,
    total,
    remaining: current?.end == null ? null : Math.max(0, current.end - at),
    ended: !current && until != null && at >= until,
    clockIssue: safe.clockIssue,
  }
}
function elapsedSpans(s: Session, at: number): Span[] {
  return s.spans
    .filter((p) => p.start < at)
    .map((p) => ({ ...p, end: Math.min(at, p.end ?? at) }))
    .filter((p) => p.end! > p.start)
}

export function pause(s: Session, now: number): Session {
  const safe = guardClock(s, now)
  if (safe.pausedAt !== null || inspect(safe, now).ended) return safe
  return { ...safe, updatedAt: now, pausedAt: now, pauses: [...safe.pauses, { start: now, end: null }] }
}
export function resume(s: Session, now: number): Session {
  if (s.pausedAt === null) return s
  checkTime(now)
  if (now < s.pausedAt)
    throw Error('Ajuste o relógio ou encerre esta sessão e revise o tempo registrado.')
  const pauseTime = s.pausedAt,
    delay = now - pauseTime
  const previous = elapsedSpans(s, pauseTime)
  const future = s.spans
    .filter((p) => p.end === null || p.end > pauseTime)
    .map((p) => ({
      ...p,
      start: Math.max(p.start, pauseTime) + delay,
      end: p.end === null ? null : p.end + delay,
    }))
  return {
    ...s,
    pausedAt: null,
    updatedAt: now,
    clockIssue: false,
    spans: [...previous, ...future],
    pauses: s.pauses.map((p) => (p.end === null ? { ...p, end: now } : p)),
  }
}
export function changeRest(s: Session, now: number, extra: number | 'skip'): Session {
  const { current, at } = inspect(s, now)
  if (!current || s.pausedAt !== null || current.type !== 'rest' || current.end === null) return s
  const newEnd = extra === 'skip' ? at : current.end + extra
  const shift = newEnd - current.end
  if (!Number.isFinite(shift) || newEnd < at) throw Error('Duração do descanso inválida.')
  return {
    ...s,
    updatedAt: now,
    spans: s.spans.map((p) =>
      p === current
        ? { ...p, end: newEnd }
        : p.start >= current.end!
          ? { ...p, start: p.start + shift, end: p.end === null ? null : p.end + shift }
          : p,
    ),
  }
}

export function addCycle(s: Session, now: number): Session {
  if (s.mode === 'free' || s.config.cycles >= 20 || inspect(s, now).ended) return s
  const end = s.spans[s.spans.length - 1].end!
  const restEnd = end + s.config.breakMinutes * MIN
  const rest: Span[] =
    restEnd > end ? [{ type: 'rest', start: end, end: restEnd, cycle: s.config.cycles }] : []
  return {
    ...s,
    updatedAt: Math.max(s.updatedAt, now),
    config: { ...s.config, cycles: s.config.cycles + 1 },
    spans: [...s.spans, ...rest, ...plan(s, restEnd, s.config.cycles + 1)],
  }
}

export function finish(s: Session, now: number): Finished {
  const safe = guardClock(s, now)
  const at = safe.pausedAt ?? now
  const finalEnd = safe.spans[safe.spans.length - 1]?.end
  const endedAt = Math.max(safe.startedAt, Math.min(finalEnd ?? at, at))
  const session = {
    ...safe,
    spans: elapsedSpans(safe, endedAt),
    pausedAt: null,
    pauses: safe.pauses
      .filter((p) => p.start < endedAt)
      .map((p) => ({ ...p, end: Math.min(p.end ?? endedAt, endedAt) })),
    updatedAt: endedAt,
  }
  return { session, startedAt: safe.startedAt, endedAt }
}

export function trimStudy(s: Session, ms: number): Session {
  if (!Number.isFinite(ms) || ms < 0) throw Error('Informe uma duração válida.')
  const spans: Span[] = []
  let rest = ms
  for (const p of s.spans) {
    if (p.end === null) throw Error('Finalize a sessão antes de revisar o tempo.')
    if (p.type === 'rest') {
      spans.push(p)
      continue
    }
    const use = Math.min(rest, p.end - p.start)
    if (use > 0) spans.push({ ...p, end: p.start + use })
    rest -= use
  }
  if (rest > 1000) throw Error('O total revisto precisa caber nos períodos de foco registrados.')
  return { ...s, spans, reviewed: true }
}

export function recoverImportedTimer(row: Row, exportedAt: number) {
  const s = row.active as Session | null
  if (row.kind !== 'timer' || !s || !s.id || !Array.isArray(s.spans)) return null
  return { kind: 'session', id: s.id, patch: { ...finish(s, exportedAt), importedActive: true } }
}

export function localDayKey(time: number) {
  const d = new Date(time)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
export function focusTotals(rows: Row[], now = Date.now()) {
  const intervals: [number, number][] = []
  const sessions = new Map<string, Span[]>()
  for (const r of rows) {
    if (r.kind === 'session' && r.session?.spans) sessions.set(r.id, r.session.spans)
  }
  const active = rows.find((r) => r.id === TIMER_ID)?.active as Session | undefined
  if (active && !sessions.has(active.id)) sessions.set(active.id, finish(active, now).session.spans)
  for (const spans of sessions.values())
    for (const p of spans) {
      if (
        p.type === 'focus' &&
        finiteTime(p.start) &&
        p.end != null &&
        finiteTime(p.end) &&
        p.end > p.start &&
        p.end - p.start <= DAY
      )
        intervals.push([p.start, p.end])
    }
  intervals.sort((a, b) => a[0] - b[0])
  const merged: [number, number][] = []
  for (const i of intervals) {
    const last = merged[merged.length - 1]
    if (last && i[0] <= last[1]) last[1] = Math.max(last[1], i[1])
    else merged.push([...i])
  }
  const days: Record<string, number> = {}
  let total = 0
  for (const [a, b] of merged) {
    total += b - a
    let cursor = a
    while (cursor < b) {
      const d = new Date(cursor),
        midnight = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime()
      const end = Math.min(midnight, b),
        key = localDayKey(cursor)
      days[key] = (days[key] || 0) + end - cursor
      cursor = end
    }
  }
  return { days, total }
}
export function dailyFocusMs(rows: Row[], now = Date.now()) {
  return focusTotals(rows, now).days[localDayKey(now)] || 0
}
export function timeText(ms: number) {
  const seconds = Math.max(0, Math.ceil(ms / 1000)),
    hours = Math.floor(seconds / 3600)
  const minutes = Math.floor(seconds / 60) % 60
  return `${hours ? hours + ':' : ''}${String(minutes).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`
}
export function duration(ms: number) {
  const min = Math.floor(Math.max(0, ms) / MIN),
    h = Math.floor(min / 60)
  return h ? `${h}h${min % 60 ? ' ' + (min % 60) + ' min' : ''}` : `${min} min`
}
