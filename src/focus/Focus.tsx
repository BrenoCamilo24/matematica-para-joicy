import { useEffect, useRef, useState } from 'react'
import {
  AlarmClock,
  Check,
  ChevronDown,
  ChevronUp,
  Clock3,
  Coffee,
  Flag,
  Hourglass,
  Leaf,
  Pause,
  Play,
  Plus,
  RotateCcw,
  SkipForward,
  SlidersHorizontal,
  Sprout,
  Timer,
  X,
} from 'lucide-react'
import { put, useRows, type Row } from '../db'
import {
  dailyFocusMs,
  duration,
  inspect,
  MIN,
  timeText,
  TIMER_ID,
  trimStudy,
  type Mode,
  type Session,
} from './engine'
import { run, type Command } from './actions'
import './focus.css'

function useTimerView(active?: Session) {
  const [now, setNow] = useState(Date.now)
  const [error, setError] = useState('')
  const last = useRef({ wall: Date.now(), mono: performance.now() })
  const syncing = useRef(false)
  useEffect(() => {
    if (!active) return
    let listening = true
    function tick(checkSkew: boolean) {
      if (!listening || document.hidden) return
      const wall = Date.now(),
        mono = performance.now(),
        prior = last.current
      const skew = checkSkew && Math.abs(wall - prior.wall - (mono - prior.mono)) > 90000
      last.current = { wall, mono }
      setNow(wall)
      const state = inspect(active!, wall)
      if (
        !syncing.current &&
        (state.ended ||
          (!active!.clockIssue && state.clockIssue) ||
          (active!.pausedAt === null && (skew || wall - active!.updatedAt >= MIN)))
      ) {
        syncing.current = true
        void run({ type: 'sync', id: active!.id, skew })
          .catch((e) => {
            if (listening) setError(String(e.message || e))
          })
          .finally(() => {
            syncing.current = false
          })
      }
    }
    const refresh = () => tick(false)
    refresh()
    const timer = window.setInterval(() => tick(true), 500)
    window.addEventListener('pageshow', refresh)
    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      listening = false
      clearInterval(timer)
      window.removeEventListener('pageshow', refresh)
      window.removeEventListener('focus', refresh)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [active])
  const execute = async (command: Command) => {
    try {
      setError('')
      await run(command)
      setNow(Date.now())
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível salvar a sessão.')
    }
  }
  return { now, error, execute, setError }
}

const modes: { id: Mode; label: string; icon: typeof Timer }[] = [
  { id: 'pomodoro', label: 'Pomodoro', icon: Timer },
  { id: 'custom', label: 'Personalizada', icon: SlidersHorizontal },
  { id: 'free', label: 'Livre', icon: Hourglass },
]
const labelFor = (mode: Mode) => modes.find((m) => m.id === mode)?.label || 'Foco'
const dateFmt = (t: number) =>
  new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(t)

export function Focus() {
  const rows = useRows(),
    settings = rows.find((r) => r.id === 'settings')
  const active = rows.find((r) => r.id === TIMER_ID)?.active as Session | undefined
  const { now, error, execute, setError } = useTimerView(active)
  const [mode, setMode] = useState<Mode>('pomodoro')
  const [focus, setFocus] = useState(settings?.focusMinutes ?? 50)
  const [rest, setRest] = useState(settings?.breakMinutes ?? 10)
  const [cycles, setCycles] = useState(4),
    [topic, setTopic] = useState('')
  const [discard, setDiscard] = useState(false)
  const [revising, setRevising] = useState(''),
    [correctTime, setCorrectTime] = useState('')
  const config = active?.config ?? { mode, focusMinutes: focus, breakMinutes: rest, cycles }
  const state = active ? inspect(active, now) : undefined
  const isRest = state?.current?.type === 'rest',
    paused = active?.pausedAt != null
  const timerText = timeText(
    state ? (state.remaining ?? state.focused) : mode === 'free' ? 0 : focus * MIN,
  )
  const status = active
    ? paused
      ? 'Sessão pausada'
      : isRest
        ? 'Descanso'
        : 'Em foco'
    : 'Pronta para começar'
  const topics = rows
    .filter((r) => r.kind === 'topic')
    .sort((a, b) => a.day - b.day || a.order - b.order)
  const sessions = rows
    .filter((r) => r.kind === 'session' && r.session)
    .sort((a, b) => b.startedAt - a.startedAt)
  const today = dailyFocusMs(rows, now),
    goal = (settings?.dailyGoal || 180) * MIN
  const act = (type: 'pause' | 'resume' | 'finish' | 'discard' | 'cycle' | 'skip' | 'extend') => {
    if (active) void execute({ type, id: active.id })
  }
  function setPreset(m: Mode) {
    setMode(m)
    setFocus(m === 'custom' ? 30 : (settings?.focusMinutes ?? 50))
    setRest(m === 'custom' ? 0 : (settings?.breakMinutes ?? 10))
    setCycles(m === 'custom' ? 1 : 4)
  }
  async function correct(row: Row) {
    const value = Number(correctTime.replace(',', '.'))
    try {
      if (!correctTime.trim()) throw Error('Informe quantos minutos foram estudados.')
      const original = row.originalSpans ?? row.session.spans
      const session = trimStudy({ ...row.session, spans: original }, Math.round(value * MIN))
      await put('session', row.id, { originalSpans: row.originalSpans ?? row.session.spans, session })
      setRevising('')
      setError('')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível corrigir o tempo.')
    }
  }
  const ratio =
    state?.remaining != null && state.current?.end != null
      ? 1 - state.remaining / (state.current.end - state.current.start || 1)
      : 0
  return (
    <section className="focus-page">
      <header className="jf-heading">
        <div>
          <p>Seu tempo de estudo</p>
          <h1>Foco</h1>
        </div>
        <Leaf size={27} strokeWidth={1.6} />
      </header>
      <div className="focus-layout">
        <article className="focus-card">
          <div className="focus-modes" aria-label="Modalidade">
            {modes.map((m) => (
              <button
                key={m.id}
                disabled={!!active}
                aria-pressed={config.mode === m.id}
                onClick={() => setPreset(m.id)}
              >
                <m.icon size={16} />
                {m.label}
              </button>
            ))}
          </div>
          <div className={`focus-dial ${isRest ? 'is-rest' : ''}`}>
            <svg viewBox="0 0 248 248" aria-hidden="true">
              <circle className="dial-track" cx="124" cy="124" r="112" />
              <circle
                className="dial-value"
                cx="124"
                cy="124"
                r="112"
                strokeDasharray="704"
                strokeDashoffset={704 * (1 - ratio)}
              />
            </svg>
            <div>
              {isRest ? <Coffee size={24} /> : <Sprout size={26} />}
              <strong role="timer">{timerText}</strong>
              <span>{status}</span>
            </div>
          </div>
          <p className="focus-caption">
            {active
              ? active.mode === 'free'
                ? 'Tempo livre de estudo'
                : `Ciclo ${state?.current?.cycle ?? config.cycles} de ${config.cycles}`
              : config.mode === 'free'
                ? 'Conte o tempo no seu ritmo'
                : `${config.focusMinutes} min de foco${config.cycles > 1 && config.breakMinutes > 0 ? ' · ' + config.breakMinutes + ' min de descanso' : ''}`}
          </p>
          <div className="focus-actions">
            {active ? (
              <>
                <button className="jf-primary" onClick={() => act(paused ? 'resume' : 'pause')}>
                  {paused ? <Play size={17} /> : <Pause size={17} />} {paused ? 'Retomar' : 'Pausar'}
                </button>
                <button
                  className="jf-button"
                  onClick={() => {
                    setDiscard(false)
                    act('finish')
                  }}
                >
                  <Check size={16} />
                  Finalizar
                </button>
              </>
            ) : (
              <button
                className="jf-primary"
                onClick={() =>
                  void execute({
                    type: 'start',
                    config: {
                      mode,
                      focusMinutes: Number(focus),
                      breakMinutes: Number(rest),
                      cycles: Number(cycles),
                    },
                    topicId: topic,
                    id: crypto.randomUUID(),
                  })
                }
              >
                <Play size={16} />
                Iniciar sessão
              </button>
            )}
          </div>
          {active && (
            <div className="focus-more">
              {isRest && !paused && (
                <>
                  <button onClick={() => act('skip')}>
                    <SkipForward size={15} />
                    Pular descanso
                  </button>
                  <button onClick={() => act('extend')}>
                    <Plus size={15} />5 min de descanso
                  </button>
                </>
              )}
              {active.mode !== 'free' && config.cycles < 20 && (
                <button onClick={() => act('cycle')}>
                  <Plus size={15} />
                  Acrescentar ciclo
                </button>
              )}
              <button onClick={() => setDiscard(true)}>
                <X size={15} />
                Cancelar sessão
              </button>
            </div>
          )}
          {active && discard && (
            <div className="jf-notice" role="alert">
              Descartar o tempo desta sessão?
              <div className="focus-actions">
                <button className="jf-button" onClick={() => setDiscard(false)}>
                  Manter sessão
                </button>
                <button
                  className="jf-button"
                  onClick={() => {
                    setDiscard(false)
                    act('discard')
                  }}
                >
                  Descartar tempo
                </button>
              </div>
            </div>
          )}
          {state?.clockIssue && (
            <div className="jf-notice" role="alert">
              O relógio mudou ou a sessão livre ficou mais de um dia sem atualização. O tempo foi pausado
              na última marca segura. Você pode retomar ou finalizar e revisar os minutos no histórico.
            </div>
          )}
        </article>
        <aside className="focus-side">
          <div className="jf-panel">
            <h2>
              <Flag size={19} />
              Meta de hoje
            </h2>
            <strong className="focus-goal">
              {duration(today)} <small>de {duration(goal)}</small>
            </strong>
            <progress
              aria-label="Progresso da meta diária de foco"
              max={goal}
              value={Math.min(today, goal)}
            />
          </div>
          <div className="jf-panel">
            <h2>
              <SlidersHorizontal size={19} />
              {active ? 'Sessão atual' : 'Ajustes da sessão'}
            </h2>
            {active ? (
              <dl>
                <dt>Conteúdo</dt>
                <dd>{topics.find((r) => r.id === active.topicId)?.title || 'Estudo livre'}</dd>
                <dt>Tempo de foco</dt>
                <dd>{duration(state!.focused)}</dd>
                <dt>Duração da sessão</dt>
                <dd>{duration(Math.max(0, now - active.startedAt))}</dd>
                {active.mode !== 'free' && (
                  <>
                    <dt>Próxima etapa</dt>
                    <dd>
                      {isRest
                        ? 'Foco'
                        : (state?.current?.cycle ?? 0) < config.cycles
                          ? config.breakMinutes
                            ? `Descanso de ${config.breakMinutes} min`
                            : 'Novo ciclo'
                          : 'Fim da sessão'}
                    </dd>
                  </>
                )}
              </dl>
            ) : (
              <>
                <label>
                  Vincular conteúdo
                  <select value={topic} onChange={(e) => setTopic(e.target.value)}>
                    <option value="">Estudo livre</option>
                    {topics.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.title} · Dia {t.day}
                      </option>
                    ))}
                  </select>
                </label>
                {mode !== 'free' && (
                  <div className="focus-inputs">
                    <label>
                      Foco (min)
                      <input
                        type="number"
                        min="1"
                        max="720"
                        value={focus}
                        onChange={(e) => setFocus(e.target.value)}
                      />
                    </label>
                    <label>
                      Descanso (min)
                      <input
                        type="number"
                        min="0"
                        max="180"
                        value={rest}
                        onChange={(e) => setRest(e.target.value)}
                      />
                    </label>
                    <label>
                      Ciclos
                      <input
                        type="number"
                        min="1"
                        max="20"
                        value={cycles || ''}
                        onChange={(e) => setCycles(Number(e.target.value))}
                      />
                    </label>
                  </div>
                )}
              </>
            )}
          </div>
        </aside>
      </div>
      {error && (
        <p className="jf-notice" role="alert">
          {error}
        </p>
      )}
      <div className="jf-panel focus-history">
        <h2>
          <Clock3 size={19} />
          Histórico de foco
        </h2>
        {!sessions.length ? (
          <p>Suas sessões finalizadas aparecerão aqui.</p>
        ) : (
          sessions.map((row) => {
            const net = (row.session as Session).spans.reduce(
              (sum, p) => sum + (p.type === 'focus' && p.end ? p.end - p.start : 0),
              0,
            )
            return (
              <div className="history-entry" key={row.id}>
                <div>
                  <strong>
                    {labelFor(row.session.mode)} · {duration(net)}
                  </strong>
                  <small>
                    {dateFmt(row.startedAt)}
                    {row.session.reviewed ? ' · Tempo revisado' : ''}
                    {row.importedActive ? ' · Recuperada de backup' : ''}
                  </small>
                </div>
                {revising === row.id ? (
                  <div className="history-edit">
                    <label>
                      Minutos estudados
                      <input
                        aria-label="Minutos estudados"
                        type="number"
                        min="0"
                        step="any"
                        value={correctTime}
                        onChange={(e) => setCorrectTime(e.target.value)}
                      />
                    </label>
                    <button className="jf-button" onClick={() => void correct(row)}>
                      Salvar
                    </button>
                    <button className="jf-button" onClick={() => setRevising('')}>
                      Fechar
                    </button>
                  </div>
                ) : (
                  <button
                    className="jf-button"
                    onClick={() => {
                      setRevising(row.id)
                      setCorrectTime(String(Math.floor((net / MIN) * 100) / 100))
                    }}
                  >
                    <RotateCcw size={15} />
                    Revisar tempo
                  </button>
                )}
              </div>
            )
          })
        )}
      </div>
    </section>
  )
}
function FloatingActive({ active, rows }: { active: Session; rows: Row[] }) {
  const { now, error, execute } = useTimerView(active)
  const [fold, setFold] = useState(false)
  const state = inspect(active, now),
    paused = active.pausedAt !== null
  return (
    <div className={`focus-float ${fold ? 'folded' : ''}`}>
      <button
        aria-label={fold ? 'Expandir cronômetro' : 'Recolher cronômetro'}
        onClick={() => setFold(!fold)}
      >
        {fold ? <ChevronDown size={16} /> : <ChevronUp size={16} />}
      </button>
      <a href="#/foco" aria-label="Abrir cronômetro">
        <AlarmClock size={17} />
        <b>{timeText(state.remaining ?? state.focused)}</b>
        {!fold && (
          <span>
            {paused ? 'Pausado' : state.current?.type === 'rest' ? 'Descanso' : 'Em foco'}
            {rows.find((r) => r.id === active.topicId)?.title
              ? ' · ' + rows.find((r) => r.id === active.topicId)?.title
              : ''}
          </span>
        )}
      </a>
      {!fold && (
        <button
          aria-label={paused ? 'Retomar cronômetro' : 'Pausar cronômetro'}
          onClick={() => void execute({ type: paused ? 'resume' : 'pause', id: active.id })}
        >
          {paused ? <Play size={16} /> : <Pause size={16} />}
        </button>
      )}
      {error && <span role="alert">{error}</span>}
    </div>
  )
}
export function FloatingTimer() {
  const rows = useRows()
  const active = rows.find((r) => r.id === TIMER_ID)?.active
  return active && !location.hash.startsWith('#/foco') ? (
    <FloatingActive active={active} rows={rows} />
  ) : null
}
