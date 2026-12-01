import { useEffect, useRef, useState } from 'react'
import { getRow, put, type Row } from '../db'
import { holdUpdate } from '../pwa'
export function context() {
  const params = new URLSearchParams(location.hash.split('?')[1] || '')
  const record = (key: string, kind: string) => {
    const value = getRow(params.get(key) || '')
    return value?.kind === kind ? value : undefined
  }
  const topic = record('topic', 'topic')
  const question = record('question', 'question')
  const attempt = record('attempt', 'attempt')
  const note = record('note', 'note')
  const topicId = topic?.id || question?.topicId || attempt?.topicId || note?.topicId || ''
  const questionId = question && question.topicId === topicId ? question.id : ''
  return {
    topicId,
    questionId,
    attemptId:
      attempt && attempt.topicId === topicId && attempt.questionId === questionId ? attempt.id : '',
    noteId: note && (!topicId || note.topicId === topicId) ? note.id : '',
  }
}
export function toolHref(tool: string, ctx = context()) {
  const query = new URLSearchParams()
  if (ctx.topicId) query.set('topic', ctx.topicId)
  if (ctx.questionId) query.set('question', ctx.questionId)
  if (ctx.attemptId) query.set('attempt', ctx.attemptId)
  if (ctx.noteId) query.set('note', ctx.noteId)
  return '#/ferramentas/' + tool + (query.size ? '?' + query : '')
}
export function matches(row: Row, c = context()) {
  return (
    (!c.topicId || c.topicId === row.topicId) &&
    (!c.questionId || c.questionId === row.questionId) &&
    (!c.attemptId || c.attemptId === row.attemptId)
  )
}
// Selection is a lightweight navigation preference. All study content stays in IndexedDB.
export function useSelection(kind: string) {
  const key = 'joicy-selection:' + kind + ':' + Object.values(context()).join(':')
  const [id, setId] = useState<string>(() => {
    try {
      return localStorage.getItem(key) || ''
    } catch {
      return ''
    }
  })
  function select(next: string) {
    setId(next)
    try {
      localStorage.setItem(key, next)
    } catch {
      /* The in-memory selection stays available. */
    }
  }
  return [id, select] as const
}
export function message(err: unknown) {
  return err instanceof Error ? err.message : 'Não foi possível salvar a alteração.'
}
export function useTask() {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const active = useRef(false)
  const run = async (task: () => Promise<unknown>) => {
    if (active.current) return
    active.current = true
    setBusy(true)
    setError('')
    try {
      await task()
    } catch (e) {
      setError(message(e))
    } finally {
      active.current = false
      setBusy(false)
    }
  }
  return { error, busy, run }
}
type Patch = Record<string, unknown>
type DetachedDraft = { flush: () => Promise<void>; fields: () => Patch }
// If storage fails while the editor is closed, reopening it can recover the draft.
// Retain the writer as well, since drawing operations use a per-sheet stroke queue.
const detached = new Map<string, DetachedDraft>()
export function useAutosave(row: Row, persist?: (patch: Patch) => Promise<void>) {
  const previous = useRef(detached.get(row.id))
  const onLeave = useRef<DetachedDraft>()
  const release = useRef<() => void>()
  const pending = useRef<Patch>({})
  const inFlight = useRef<Promise<void>>(Promise.resolve())
  const alive = useRef(true)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const [draft, setDraft] = useState<Patch>(() => previous.current?.fields() || {})
  const [status, setStatus] = useState('')
  const versions = useRef(new Map<string, number>())
  function flush() {
    clearTimeout(timer.current)
    // Read the current draft under the queue. An earlier failed write stays eligible
    // for the next retry, and delayed writes can never overwrite newer field values.
    inFlight.current = inFlight.current
      .catch(() => {})
      .then(async () => {
        if (!previous.current && !Object.keys(pending.current).length) return
        try {
          if (previous.current) {
            await previous.current.flush()
            previous.current = undefined
          }
          const patch = { ...pending.current }
          if (Object.keys(patch).length) {
            const savedVersions = new Map(versions.current)
            if (persist) await persist(patch)
            else await put(row.kind, row.id, patch)
            for (const key of Object.keys(patch)) {
              if (savedVersions.get(key) === versions.current.get(key)) delete pending.current[key]
            }
          }
          if (!Object.keys(pending.current).length) {
            if (detached.get(row.id) === onLeave.current) detached.delete(row.id)
            release.current?.()
            release.current = undefined
            if (alive.current) {
              setStatus('Salvo neste dispositivo')
              setDraft({})
            }
          }
        } catch (e) {
          if (alive.current) setStatus(message(e) + ' Tente salvar novamente.')
          throw e
        }
      })
    return inFlight.current
  }
  // Editors are keyed by the row ID. Flush as soon as Safari hides the page.
  useEffect(() => {
    alive.current = true
    if (previous.current) void flush().catch(() => {})
    const hide = () => {
      if (document.hidden) void flush().catch(() => {})
    }
    document.addEventListener('visibilitychange', hide)
    return () => {
      alive.current = false
      document.removeEventListener('visibilitychange', hide)
      if (previous.current || Object.keys(pending.current).length) {
        onLeave.current = {
          flush,
          fields: () => ({ ...previous.current?.fields(), ...pending.current }),
        }
        detached.set(row.id, onLeave.current)
      }
      void flush().catch(() => {})
    }
  }, [row.id])
  function edit(patch: Patch, immediate = false) {
    if (!Object.keys(patch).length) return
    release.current ??= holdUpdate()
    for (const key of Object.keys(patch)) versions.current.set(key, (versions.current.get(key) || 0) + 1)
    pending.current = { ...pending.current, ...patch }
    setDraft((old) => ({ ...old, ...patch }))
    setStatus('Salvando…')
    clearTimeout(timer.current)
    if (immediate) void flush().catch(() => {})
    else timer.current = setTimeout(() => void flush().catch(() => {}), 320)
  }
  return { value: { ...row, ...draft } as Row, status, edit, flush }
}
