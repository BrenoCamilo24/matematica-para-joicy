import { describe, expect, it } from 'vitest'
import {
  addCycle,
  changeRest,
  dailyFocusMs,
  finish,
  focusTotals,
  guardClock,
  inspect,
  localDayKey,
  MIN,
  pause,
  recoverImportedTimer,
  resume,
  startSession,
  TIMER_ID,
  trimStudy,
  type Session,
  type TimerConfig,
} from './engine'
import { transition } from './actions'
import type { Row } from '../db'
const t = Date.UTC(2026, 11, 2, 12),
  config: TimerConfig = { mode: 'pomodoro', focusMinutes: 50, breakMinutes: 10, cycles: 3 }
const begin = (cfg = config, time = t) => startSession(cfg, 'topic-01', time, 'session-a')
const timer = (s: Session) => ({ kind: 'timer', id: TIMER_ID, active: s })
const saved = (s: Session, now: number) => ({ kind: 'session', id: s.id, ...finish(s, now) })
const minutes = (n: number) => t + n * MIN

describe('Cronômetro persistente e histórico', () => {
  it('inicia sem tempo estudado e reabre minutos depois', () => {
    const s = begin()
    expect(inspect(s, t).focused).toBe(0)
    expect(inspect(JSON.parse(JSON.stringify(s)), minutes(18))).toMatchObject({
      focused: 18 * MIN,
      remaining: 32 * MIN,
      current: { cycle: 1, type: 'focus' },
    })
  })
  it('reconstitui vários ciclos e descansos sem depender de contagens de tela', () => {
    const s = begin()
    expect(inspect(s, minutes(57))).toMatchObject({
      current: { type: 'rest' },
      focused: 50 * MIN,
      remaining: 3 * MIN,
    })
    expect(inspect(s, minutes(126))).toMatchObject({
      current: { cycle: 3, type: 'focus' },
      focused: 106 * MIN,
    })
  })
  it('limita foco e encerramento ao fim previsto', () => {
    const s = begin(),
      now = minutes(470)
    expect(inspect(s, now)).toMatchObject({ ended: true, focused: 150 * MIN, total: 170 * MIN })
    expect(finish(s, now).endedAt).toBe(minutes(170))
  })
  it('pausa durante fechamento, retoma, mantém descansos e marcos de transição', () => {
    const s = pause(begin(), minutes(12))
    expect(inspect(s, minutes(80))).toMatchObject({ focused: 12 * MIN, remaining: 38 * MIN })
    const next = resume(s, minutes(80))
    expect(next.pauses).toEqual([{ start: minutes(12), end: minutes(80) }])
    expect(inspect(next, minutes(130))).toMatchObject({
      current: { type: 'focus', cycle: 2 },
      focused: 52 * MIN,
    })
    expect(
      finish(next, minutes(500))
        .session.spans.filter((p) => p.type === 'focus')
        .reduce((n, p) => n + p.end! - p.start, 0),
    ).toBe(150 * MIN)
  })
  it('tolera pausa exatamente entre foco e descanso', () => {
    const s = resume(pause(begin(), minutes(50)), minutes(150))
    expect(inspect(s, minutes(151))).toMatchObject({
      focused: 50 * MIN,
      current: { type: 'rest' },
      remaining: 9 * MIN,
    })
  })
  it('pula e prolonga descanso sem transformá-lo em estudo', () => {
    const s = changeRest(begin(), minutes(52), 5 * MIN)
    expect(inspect(s, minutes(63))).toMatchObject({ current: { type: 'rest' }, remaining: 2 * MIN })
    const n = changeRest(s, minutes(63), 'skip')
    expect(inspect(n, minutes(70))).toMatchObject({ current: { cycle: 2 }, focused: 57 * MIN })
  })
  it('inclui um novo ciclo apenas no futuro', () => {
    const s = addCycle(begin(), minutes(3))
    expect(inspect(s, minutes(180))).toMatchObject({
      current: { type: 'focus', cycle: 4 },
      focused: 150 * MIN,
    })
  })
  it('permite personalizar períodos sem pausas e cronômetro livre', () => {
    const c = begin({ mode: 'custom', focusMinutes: 11, cycles: 2, breakMinutes: 0 })
    expect(inspect(c, minutes(17))).toMatchObject({ remaining: 5 * MIN, focused: 17 * MIN })
    const f = begin({ ...config, mode: 'free' })
    expect(inspect(f, minutes(81))).toMatchObject({ remaining: null, focused: 81 * MIN })
  })
  it('intercepta horário negativo, retrocesso e discrepância monotônica', () => {
    const s = begin()
    expect(() => begin(config, -12)).toThrow()
    expect(guardClock(s, t - 1)).toMatchObject({ clockIssue: true, pausedAt: t })
    expect(guardClock(s, minutes(200), true)).toMatchObject({ clockIssue: true, pausedAt: t })
    expect(focusTotals([timer(s)], t - 100).total).toBe(0)
  })
  it('permite confirmação da última marca segura ou correção posterior', () => {
    const f = begin({ ...config, mode: 'free' }),
      paused = guardClock(f, minutes(1600))
    expect(paused.clockIssue).toBe(true)
    const n = resume(paused, minutes(1600))
    expect(inspect(n, minutes(1610)).focused).toBe(10 * MIN)
    const corrected = trimStudy(finish(n, minutes(1610)).session, 6 * MIN)
    expect(focusTotals([{ kind: 'session', id: n.id, session: corrected }]).total).toBe(6 * MIN)
  })
  it('divide a sessão entre dois dias civis locais', () => {
    const a = new Date(2026, 11, 1, 23, 50).getTime(),
      end = a + 35 * MIN,
      s = begin({ ...config, mode: 'free' }, a)
    const row = saved(s, end),
      nextDay = localDayKey(end)
    expect(focusTotals([row], end).days).toEqual({ [localDayKey(a)]: 10 * MIN, [nextDay]: 25 * MIN })
    expect(dailyFocusMs([row], end)).toBe(25 * MIN)
  })
  it('usa datas civis do fuso vigente mantendo o tempo absoluto', () => {
    const original = process.env.TZ
    try {
      const at = Date.UTC(2026, 11, 2, 1, 50),
        end = at + 40 * MIN,
        row = saved(begin({ ...config, mode: 'free' }, at), end)
      process.env.TZ = 'UTC'
      const utc = focusTotals([row], end)
      process.env.TZ = 'America/Sao_Paulo'
      const br = focusTotals([row], end)
      expect(br.total).toBe(utc.total)
      // Some worker runtimes pin TZ at startup. Civil-day conversion is always based on the active runtime.
      expect(br.days[localDayKey(at)]).toBe(40 * MIN)
    } finally {
      if (original === undefined) delete process.env.TZ
      else process.env.TZ = original
    }
  })
  it('reaberturas repetidas mantêm um único histórico', () => {
    const s = begin(),
      rows: Row[] = [timer(s)]
    const cmd = { type: 'sync' as const, id: s.id }
    const updates = transition(rows, cmd, minutes(500))
    expect(updates).toHaveLength(2)
    const after = updates.map((u) => ({ kind: u.kind, id: u.id, ...u.patch }))
    expect(transition(after, cmd, minutes(550))).toEqual([])
    expect(focusTotals(after, minutes(600)).total).toBe(150 * MIN)
  })
  it('recusa início concorrente e controles de outra sessão', () => {
    const s = begin()
    expect(() =>
      transition([timer(s)], { type: 'start', id: 'new', topicId: '', config }, minutes(2)),
    ).toThrow(/sessão/i)
    expect(transition([timer(s)], { type: 'discard', id: 'outra' }, minutes(4))).toEqual([])
  })
  it('converte um timer importado em histórico fechado sem criar outra sessão ativa', () => {
    const s = begin(),
      exportedAt = minutes(61),
      u = recoverImportedTimer(timer(s), exportedAt)!
    expect(u).toMatchObject({
      kind: 'session',
      id: s.id,
      patch: { importedActive: true, endedAt: exportedAt },
    })
    const row = { kind: u.kind, id: u.id, ...u.patch }
    expect(focusTotals([row, row], minutes(90)).total).toBe(51 * MIN)
  })
  it('deduplica intervalos contrapostos entre sessões transferidas', () => {
    const s = begin({ ...config, mode: 'free' }),
      other = startSession(s.config, '', minutes(20), 'session-b')
    expect(focusTotals([saved(s, minutes(45)), saved(other, minutes(60))], minutes(225)).total).toBe(
      60 * MIN,
    )
  })
  it('não conserva tempo descartado e valida a configuração', () => {
    const s = begin(),
      after = transition([timer(s)], { type: 'discard', id: s.id }, minutes(19))
    expect(after).toEqual([{ kind: 'timer', id: TIMER_ID, patch: { active: null } }])
    expect(() => begin({ ...config, cycles: 0 })).toThrow()
  })
})
