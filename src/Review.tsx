import { useEffect, useMemo, useState } from 'react'
import {
  ArrowUpRight,
  BookMarked,
  BookOpen,
  CalendarDays,
  Check,
  CheckCircle2,
  Circle,
  Clock3,
  Filter,
  Grid2X2,
  LayoutList,
  ListChecks,
  Search,
  SlidersHorizontal,
  Star,
  Sun,
  X,
} from 'lucide-react'
import { put, useRows, type Row } from './db'
import { summary } from './study/metrics'
import { dailyFocusMs } from './focus/engine'
import { asLocalDate, calendarDistance, countdown, dateAt, formatDate, noAccent } from './calendar'
import landscape from './assets/serra.webp'
const pictures = import.meta.glob('./assets/dia-*.webp', {
  eager: true,
  query: '?url',
  import: 'default',
}) as Record<string, string>
const days = Array.from({ length: 9 }, (_, i) => i + 1)
function Progress({ value, label }: { value: number; label: string }) {
  return (
    <div
      className="track"
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(Math.max(0, Math.min(100, value)))}
    >
      <span style={{ width: Math.max(0, Math.min(value, 100)) + '%' }} />
    </div>
  )
}
export function Review({ settings: s, favorites = false }: { settings: Row; favorites?: boolean }) {
  const rows = useRows()
  const topics = useMemo(
    () => rows.filter((r) => r.kind === 'topic').sort((a, b) => a.order - b.order),
    [rows],
  )
  const totals = useMemo(() => summary(topics, rows), [topics, rows])
  const [introError, setIntroError] = useState('')
  const [query, setQuery] = useState(''),
    [view, setView] = useState('grid'),
    [filters, setFilters] = useState(false),
    [status, setStatus] = useState('all')
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30000)
    return () => clearInterval(timer)
  }, [])
  const dayNumber = calendarDistance(asLocalDate(s.startDate), now) + 1
  const targetDay = Math.min(9, Math.max(1, dayNumber))
  const elapsed = dailyFocusMs(rows, now.getTime()) / 60000
  const todayText = formatDate(now, { weekday: 'long', day: 'numeric', month: 'long' })
  const hour = now.getHours(),
    greeting = hour < 12 ? 'Bom dia' : hour < 18 ? 'Boa tarde' : 'Boa noite'
  const daySets = days.map((day) => {
    const group = topics.filter((t) => t.day === day),
      stats = summary(group, rows),
      progress = group.length ? Math.round((stats.completed / group.length) * 100) : 0
    const started = stats.studied > 0 || stats.solved > 0 || stats.completed > 0
    return {
      day,
      group,
      stats,
      progress,
      status: progress === 100 ? 'done' : started ? 'active' : 'todo',
    }
  })
  const queryKeys = noAccent(query).split(/\s+/).filter(Boolean)
  const visible = daySets
    .map((d) => {
      const matched = d.group.filter((t) => {
        if (favorites && !t.favorite) return false
        if (queryKeys.length === 0) return true
        const notes = rows
          .filter((r) => r.topicId === t.id && ['note', 'attempt', 'question'].includes(r.kind))
          .map((r) => [r.title, r.body, r.note].filter(Boolean).join(' '))
          .join(' ')
        const searchText = noAccent(
          [
            'dia ' + d.day,
            t.title,
            t.difficulty || 'Ainda não avaliado',
            t.favorite ? 'favorito' : '',
            notes,
          ].join(' '),
        )
        return queryKeys.every((k) => searchText.includes(k))
      })
      return { ...d, matched }
    })
    .filter(
      (d) =>
        ((!favorites && !queryKeys.length) || d.matched.length > 0) &&
        (status === 'all' || d.status === status),
    )
  const resume =
    typeof s.resume === 'string' &&
    /^\/(?:dia\/[1-9]|pdf\/[\w:-]+\/(?:theory|questions|answers))(?:[?].*)?$/.test(s.resume)
      ? s.resume
      : null
  const link = resume ?? '/dia/' + targetDay
  const goal = Number(s.dailyGoal) || 180
  return (
    <div className="review-page">
      {!favorites && (
        <>
          <section className="welcome" style={{ backgroundImage: 'url(' + landscape + ')' }}>
            <div className="welcome-content">
              <div className="date-kicker">
                <Sun size={15} />
                {todayText}
              </div>
              <h1>
                {greeting}, <em>{s.address === 'Meu amor' ? 'meu amor' : s.address}</em>!
              </h1>
              {s.motivation !== false && (
                <p>{s.motivationText || 'Um conteúdo de cada vez, no seu ritmo.'}</p>
              )}
              <a className="btn primary begin" href={'#' + link}>
                <BookOpen size={17} />
                {resume ? 'Continuar de onde parei' : 'Começar a revisão'}
              </a>
            </div>
            <div className="exam-chip">
              <CalendarDays size={15} />
              {countdown(s.examDate, now)}
            </div>
          </section>
          <div className="stats-strip">
            <article className="stat">
              <div className="stat-head">
                <span className="icon-box green">
                  <BookMarked />
                </span>
                <span>Progresso geral</span>
              </div>
              <div className="stat-data">
                <strong>
                  {totals.completed}
                  <small> / {topics.length}</small>
                </strong>
                <span>conteúdos concluídos</span>
              </div>
              <Progress
                value={(totals.completed / Math.max(1, topics.length)) * 100}
                label="Progresso geral"
              />
            </article>
            <article className="stat">
              <div className="stat-head">
                <span className="icon-box clay">
                  <Clock3 />
                </span>
                <span>Meta diária</span>
              </div>
              <div className="stat-data">
                <strong>
                  {Math.floor(elapsed)}
                  <small> / {goal} min</small>
                </strong>
                <span>de estudo</span>
              </div>
              <Progress value={(elapsed / goal) * 100} label="Meta diária" />
            </article>
            <article className="stat">
              <div className="stat-head">
                <span className="icon-box gold">
                  <ListChecks />
                </span>
                <span>Questões resolvidas</span>
              </div>
              <div className="stat-data">
                <strong>{totals.solved}</strong>
                <span>{totals.solved === 1 ? 'questão resolvida' : 'questões resolvidas'}</span>
              </div>
              <div className="stat-hint">
                <span className="tiny-dot" />
                {totals.corrected} {totals.corrected === 1 ? 'corrigida' : 'corrigidas'}
              </div>
            </article>
          </div>
        </>
      )}
      <section aria-labelledby="plan-title" className="plan">
        <div className="plan-title">
          <div>
            <div className="section-eyebrow">
              <span />
              {favorites ? 'Biblioteca' : 'Planejamento'}
            </div>
            <h2 id="plan-title">{favorites ? 'Meus favoritos' : 'Plano de revisão'}</h2>
            <p>
              {favorites ? 'Os conteúdos que você marcou com estrela.' : '9 dias'}
              {!favorites && (
                <>
                  <b className="dot-divider">·</b>
                  {topics.length} conteúdos<b className="dot-divider">·</b>
                  {formatDate(dateAt(s.startDate), { day: 'numeric', month: 'short' }).replace(
                    ' de ',
                    ' ',
                  )}{' '}
                  a{' '}
                  {formatDate(dateAt(s.startDate, 8), { day: 'numeric', month: 'short' }).replace(
                    ' de ',
                    ' ',
                  )}
                </>
              )}
            </p>
          </div>
          <div className="view-toggle" aria-label="Visualização">
            <button
              type="button"
              aria-label="Ver em grade"
              aria-pressed={view === 'grid'}
              onClick={() => setView('grid')}
            >
              <Grid2X2 size={17} />
            </button>
            <button
              type="button"
              aria-label="Ver em lista"
              aria-pressed={view === 'list'}
              onClick={() => setView('list')}
            >
              <LayoutList size={18} />
            </button>
          </div>
        </div>
        <div className="plan-toolbar">
          <div className="search-field">
            <Search size={18} />
            <input
              aria-label="Buscar conteúdos ou dias"
              placeholder="Buscar conteúdos ou dias..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            {query && (
              <button aria-label="Limpar busca" onClick={() => setQuery('')}>
                <X size={16} />
              </button>
            )}
          </div>
          <button
            className={'btn small filter-button' + (status !== 'all' ? ' chosen' : '')}
            type="button"
            onClick={() => setFilters(!filters)}
            aria-expanded={filters}
          >
            <SlidersHorizontal size={16} />
            Filtros{status !== 'all' && <Check size={13} />}
          </button>
        </div>
        {filters && (
          <div className="filter-options">
            <Filter size={16} />
            {[
              ['all', 'Todos'],
              ['todo', 'Não iniciados'],
              ['active', 'Em andamento'],
              ['done', 'Concluídos'],
            ].map(([v, l]) => (
              <button key={v} aria-pressed={v === status} onClick={() => setStatus(v)}>
                {l}
              </button>
            ))}
            <a href={favorites ? '#/revisao' : '#/favoritos'}>
              <Star size={15} />
              {favorites ? 'Todos os conteúdos' : 'Favoritos'}
            </a>
          </div>
        )}
        <div className={'day-grid ' + (view === 'list' ? 'list' : '')}>
          {visible.map((d) => {
            const today = d.day === dayNumber,
              date = dateAt(s.startDate, d.day - 1)
            const names = d.matched.map((t) => t.title)
            const defaults = names.every((t) => /^Conteúdo \d+$/.test(t))
            const line =
              defaults && names.length > 1
                ? 'Conteúdos ' + names.map((t) => t.replace('Conteúdo ', '')).join(' e ')
                : names.join(' · ')
            const label =
              d.status === 'done' ? 'Concluído' : d.status === 'active' ? 'Em andamento' : 'Não iniciado'
            const target =
              (favorites || queryKeys.length) && d.matched[0]
                ? '?topic=' + encodeURIComponent(d.matched[0].id)
                : ''
            return (
              <a
                key={d.day}
                className={'day-card' + (today ? ' today' : '')}
                href={'#/dia/' + d.day + target}
                aria-label={'Dia ' + d.day + ', ' + (line || 'sem conteúdos') + ', ' + label}
              >
                <div className="day-top">
                  <div className="day-date">
                    <CalendarDays size={14} />
                    {formatDate(date, { day: '2-digit', month: 'short' }).replace(/ de /g, ' ')}
                  </div>
                  {today && <span className="today-tag">Hoje</span>}
                </div>
                <img
                  src={pictures['./assets/dia-' + d.day + '.webp']}
                  className="day-art"
                  alt=""
                  decoding="async"
                />
                <h3>Dia {String(d.day).padStart(2, '0')}</h3>
                <p>{line || 'Sem conteúdos neste dia'}</p>
                <div className="day-progress">
                  <span>
                    {d.stats.completed} de {d.group.length} concluídos
                  </span>
                  <span>{d.progress}%</span>
                </div>
                <Progress value={d.progress} label={'Conclusão do dia ' + d.day} />
                <div className="card-end">
                  <span className={'state-pill ' + d.status}>
                    {d.status === 'done' ? (
                      <CheckCircle2 />
                    ) : d.status === 'active' ? (
                      <Clock3 />
                    ) : (
                      <Circle />
                    )}
                    {label}
                  </span>
                  <ArrowUpRight size={17} />
                </div>
              </a>
            )
          })}
        </div>
        {visible.length === 0 && (
          <div className="empty-panel">
            {favorites ? <Star /> : <Search />}
            <h3>
              {favorites && !topics.some((t) => t.favorite)
                ? 'Seu primeiro favorito começa em um conteúdo'
                : 'Nenhum resultado encontrado'}
            </h3>
            <p>
              {favorites && !topics.some((t) => t.favorite)
                ? 'Abra um dia e toque na estrela ao lado do título.'
                : 'Tente outro nome, dia ou filtro.'}
            </p>
            <a
              className="btn"
              href="#/revisao"
              onClick={() => {
                setStatus('all')
                setQuery('')
              }}
            >
              Ver plano de revisão
            </a>
          </div>
        )}
      </section>
      {!favorites && !s.introSeen && (
        <aside className="first-steps">
          <BookOpen size={22} />
          <div>
            <h3>Primeiros passos</h3>
            <p>Veja como cadastrar seus PDFs, corrigir questões e guardar um backup.</p>
          </div>
          <a href="#/ajuda" className="btn small">
            Abrir guia
          </a>
          <button
            className="icon-btn"
            aria-label="Pular introdução"
            onClick={() =>
              void put('settings', 'settings', { introSeen: true }).catch((e) =>
                setIntroError(String(e)),
              )
            }
          >
            <X size={17} />
          </button>
          {introError && <p role="alert">{introError}</p>}
        </aside>
      )}
    </div>
  )
}
