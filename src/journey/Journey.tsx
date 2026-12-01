import { useEffect, useId, useMemo, useRef, useState } from 'react'
import {
  BookMarked,
  Check,
  CheckCheck,
  ChevronDown,
  Circle,
  Clock3,
  FileText,
  Flag,
  Flower2,
  Leaf,
  MapPin,
  Mountain,
  Printer,
  Sprout,
  Sunrise,
  Target,
  X,
} from 'lucide-react'
import { useRows, type Row } from '../db'
import { dateAt as civil } from '../calendar'
import { duration, focusTotals, localDayKey, MIN, TIMER_ID } from '../focus/engine'
import { summary, formatRate, studyIndex } from '../study/metrics'
import { Landscape } from './Landscape'
import '../focus/focus.css'
import './journey.css'

function dateText(date: Date) {
  return date.toLocaleDateString('pt-BR', { day: 'numeric', month: 'long' })
}
function goalCount(days: Record<string, number>, goal: number) {
  return Object.values(days).filter((ms) => ms >= goal).length
}
function status(complete: boolean, begun: boolean, empty: boolean) {
  return empty ? 'Sem conteúdos' : complete ? 'Concluído' : begun ? 'Em andamento' : 'Não iniciado'
}

interface ReportProps {
  stats: ReturnType<typeof summary>
  total: number
  topics: Row[]
  difficult: Row[]
  name: string
  period: string
  goals: number
  ready: number
  finishedDays: number
}
function Report(p: ReportProps) {
  const { stats: s } = p
  const report = useRef<HTMLDivElement>(null)
  const [printError, setPrintError] = useState('')
  function printReport() {
    if (!report.current) return
    const frame = document.createElement('iframe')
    frame.title = 'Impressão do relatório'
    frame.setAttribute('aria-hidden', 'true')
    Object.assign(frame.style, {
      position: 'fixed',
      bottom: '0',
      right: '0',
      width: '1px',
      height: '1px',
      border: '0',
      opacity: '0',
    })
    document.body.append(frame)
    const doc = frame.contentDocument
    if (!doc || !frame.contentWindow) {
      frame.remove()
      setPrintError('Use o menu de impressão do navegador para salvar o relatório.')
      return
    }
    doc.title = 'Relatório de preparação · Matemática para ' + p.name
    doc.documentElement.lang = 'pt-BR'
    const style = doc.createElement('style')
    style.textContent =
      '@page{margin:20mm}body{font:14px/1.5 system-ui,sans-serif;color:#253e31}h2{font-size:26px}dt{color:#4c6252}dd{font-weight:650;margin:0 0 8px}dl{display:grid;grid-template-columns:1.5fr 1fr;gap:4px}a{color:inherit;text-decoration:none}li{margin:4px}'
    doc.head.append(style)
    doc.body.append(doc.importNode(report.current, true))
    const win = frame.contentWindow
    win.addEventListener('afterprint', () => frame.remove(), { once: true })
    window.setTimeout(() => {
      try {
        win.focus()
        win.print()
      } catch {
        frame.remove()
        setPrintError('Use o menu de impressão do navegador para salvar o relatório.')
      }
    }, 100)
  }
  const evolution = s.rate != null && s.initialRate != null ? s.rate - s.initialRate : null
  return (
    <>
      <div className="journey-report" ref={report}>
        <h2>Relatório de preparação</h2>
        <p>
          {p.name} · {p.period}
        </p>
        <dl>
          {[
            ['Preparação', p.ready + '%'],
            ['Conteúdos concluídos', s.completed + ' de ' + p.topics.length],
            ['Dias concluídos', p.finishedDays + ' de 9'],
            ['Teorias estudadas', s.studied],
            ['Questões resolvidas', s.solved],
            ['Questões corrigidas', s.corrected],
            ['Total de tentativas', s.attempts],
            ['Aproveitamento inicial', formatRate(s.initialRate)],
            ['Aproveitamento atual', formatRate(s.rate)],
            [
              'Variação de aproveitamento',
              evolution === null
                ? 'Ainda sem dados'
                : (evolution > 0 ? '+' : '') +
                  Number(evolution.toFixed(1)).toLocaleString('pt-BR') +
                  ' pontos percentuais',
            ],
            ['Questões recuperadas', s.recovered],
            ['Erros atuais', s.wrong],
            ['Dúvidas em aberto', s.doubts],
            ['Tempo líquido de estudo', duration(p.total)],
            ['Metas diárias atingidas', p.goals],
          ].map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
        <h3>Conteúdos para revisar</h3>
        {p.difficult.length ? (
          <ul>
            {p.difficult.map((t) => (
              <li key={t.id}>
                {t.title} · Dia {t.day}
              </li>
            ))}
          </ul>
        ) : (
          <p>Nenhum conteúdo marcado para revisão.</p>
        )}
      </div>
      <button className="jf-button" onClick={printReport}>
        <Printer size={16} />
        Imprimir ou salvar PDF
      </button>
      {printError && <p role="alert">{printError}</p>}
    </>
  )
}

export function Journey() {
  const rows = useRows()
  const cfg = rows.find((r) => r.id === 'settings')
  const start = cfg?.startDate || '2026-12-01',
    end = localDayKey(civil(start, 8).getTime())
  const [now, setNow] = useState(Date.now),
    today = localDayKey(now)
  const active = !!rows.find((r) => r.id === TIMER_ID)?.active
  useEffect(() => {
    const tick = () => setNow(Date.now())
    const timeout = window.setInterval(tick, active ? 10000 : 60000)
    window.addEventListener('focus', tick)
    return () => {
      clearInterval(timeout)
      window.removeEventListener('focus', tick)
    }
  }, [active])
  const topics = useMemo(
    () => rows.filter((r) => r.kind === 'topic').sort((a, b) => a.day - b.day || a.order - b.order),
    [rows],
  )
  const stats = useMemo(() => summary(topics, rows), [topics, rows])
  const days = useMemo(
    () =>
      Array.from({ length: 9 }, (_, i) => {
        const n = i + 1,
          items = topics.filter((t) => t.day === n),
          s = summary(items, rows),
          date = civil(start, i)
        const complete = !!items.length && s.completed === items.length,
          begun = Boolean(s.completed || s.studied || s.attempts)
        return {
          n,
          items,
          s,
          complete,
          begun,
          date,
          today: today === localDayKey(date.getTime()),
          pct: items.length ? Math.round((100 * s.completed) / items.length) : 0,
        }
      }),
    [rows, topics, start, today],
  )
  const [selected, setSelected] = useState(() => days.find((d) => d.today)?.n || 1),
    detail = days[selected - 1]
  const [difficulties, setDifficulties] = useState(false),
    [reportOpen, setReportOpen] = useState(today > end)
  const reportId = useId(),
    difficultId = useId()
  const focus = useMemo(() => focusTotals(rows, now), [rows, now])
  const goal = (cfg?.dailyGoal || 180) * MIN
  const goals = goalCount(focus.days, goal),
    finishedDays = days.filter((d) => d.complete).length
  const ready = topics.length ? Math.round((100 * stats.completed) / topics.length) : 0
  const questionDifficult = useMemo(
    () =>
      new Set(
        studyIndex(topics, rows)
          .filter((q) => q.needsReview)
          .map((q) => q.question.topicId),
      ),
    [topics, rows],
  )
  const difficult = topics.filter(
    (t) => t.review || t.difficulty === 'Difícil' || questionDifficult.has(t.id),
  )
  const bars = [
    ...new Set([...days.map((d) => localDayKey(d.date.getTime())), ...Object.keys(focus.days)]),
  ].sort()
  const max = Math.max(goal, ...Object.values(focus.days))
  const [barDay, setBarDay] = useState('')
  const displayDay = barDay || (bars.includes(today) ? today : bars[0])
  const achievements = [
    {
      label: 'Primeiro conteúdo',
      how: 'Conclua um conteúdo.',
      done: stats.completed >= 1,
      Icon: Sprout,
    },
    {
      label: 'Primeiro dia',
      how: 'Conclua todos os conteúdos de um dia.',
      done: finishedDays >= 1,
      Icon: Sunrise,
    },
    { label: 'Meta de foco', how: 'Alcance sua meta diária de estudo.', done: goals >= 1, Icon: Clock3 },
    {
      label: 'Questão recuperada',
      how: 'Acerte uma questão em que já errou.',
      done: stats.recovered >= 1,
      Icon: CheckCheck,
    },
    {
      label: 'Metade da trilha',
      how: 'Conclua pelo menos 9 conteúdos.',
      done: stats.completed >= 9,
      Icon: Flower2,
    },
    {
      label: 'Trilha completa',
      how: 'Conclua todos os 17 conteúdos.',
      done: stats.completed >= 17,
      Icon: Mountain,
    },
  ]
  return (
    <section className="journey-page">
      <header className="jf-heading">
        <div>
          <p>Seu percurso de revisão</p>
          <h1>Jornada</h1>
        </div>
        <button
          className="jf-button"
          onClick={() => {
            setReportOpen(true)
            requestAnimationFrame(() =>
              document.getElementById(reportId)?.scrollIntoView({ block: 'start' }),
            )
          }}
        >
          <FileText size={17} />
          Ver relatório
        </button>
      </header>
      <section className="journey-atlas" aria-label="Sua trilha">
        <div className="journey-frame">
          <Landscape stops={days} select={setSelected} selected={selected} portrait={false} />
          <Landscape stops={days} select={setSelected} selected={selected} portrait />
        </div>
        <aside className="journey-detail" aria-live="polite">
          <div className="trail-date">
            <MapPin size={16} />
            {dateText(detail.date)}
            {detail.today ? ' · Hoje' : ''}
          </div>
          <h2>Dia {detail.n}</h2>
          <p className="trail-state">
            {detail.complete ? <Check size={16} /> : <Circle size={11} />}{' '}
            {status(detail.complete, detail.begun, !detail.items.length)}
          </p>
          <div className="trail-topic-list">
            {detail.items.map((t) => (
              <div key={t.id}>
                <BookMarked size={15} />
                {t.title}
              </div>
            ))}
            {!detail.items.length && <span>Nenhum conteúdo neste dia.</span>}
          </div>
          <div className="trail-tally">
            <span>
              {detail.s.completed} de {detail.items.length} concluídos
            </span>
            <b>{detail.pct}%</b>
          </div>
          <progress aria-label={'Progresso do Dia ' + detail.n} max="100" value={detail.pct} />
          <small>
            {detail.items.reduce((sum, t) => sum + (t.questionCount || 0), 0)} questões cadastradas
          </small>
          <a href={'#/dia/' + detail.n} className="jf-primary">
            Estudar dia {detail.n}
          </a>
        </aside>
      </section>
      <section className="jf-panel journey-indicators">
        <h2>
          <Flag size={19} />
          Progresso da revisão
        </h2>
        <div className="journey-metrics">
          {[
            [ready + '%', 'Preparação'],
            [stats.completed + '/' + topics.length, 'Conteúdos concluídos'],
            [stats.studied, 'Teorias estudadas'],
            [finishedDays + '/9', 'Dias concluídos'],
            [stats.solved, 'Questões resolvidas'],
            [stats.corrected, 'Questões corrigidas'],
            [formatRate(stats.rate), 'Taxa de acertos'],
            [stats.recovered, 'Questões recuperadas'],
          ].map(([value, label]) => (
            <div key={label}>
              <strong className={value === 'Ainda sem dados' ? 'no-data' : ''}>{value}</strong>
              <span>{label}</span>
            </div>
          ))}
        </div>
      </section>
      <div className="journey-lower">
        <section className="jf-panel">
          <h2>
            <Clock3 size={19} />
            Tempo de estudo
          </h2>
          <p className="journey-chart-label">
            <b>{duration(focus.total)}</b> líquidos · Meta diária de {duration(goal)}
          </p>
          <div className="journey-bars" aria-label="Tempo líquido por data civil">
            {bars.map((date) => {
              const val = focus.days[date] || 0
              return (
                <button
                  key={date}
                  type="button"
                  onClick={() => setBarDay(date)}
                  aria-label={dateText(civil(date)) + ', ' + duration(val)}
                  aria-pressed={displayDay === date}
                >
                  <span className="bar-bed">
                    <i style={{ height: (100 * val) / max + '%' }} />
                  </span>
                  <span>{date.slice(-2)}</span>
                </button>
              )
            })}
          </div>
          <small aria-live="polite">
            {dateText(civil(displayDay))} · {duration(focus.days[displayDay] || 0)} de estudo
          </small>
        </section>
        <section className="jf-panel">
          <h2>
            <Leaf size={19} />
            Conquistas
          </h2>
          <ul className="achievement-list">
            {achievements.map((a) => (
              <li key={a.label} title={a.how} className={a.done ? 'earned' : ''}>
                <a.Icon size={17} />
                <span>{a.label}</span>
                {a.done ? <Check size={15} aria-label="Alcançada" /> : <small>A alcançar</small>}
              </li>
            ))}
          </ul>
        </section>
      </div>
      <section className="jf-panel journey-review">
        <div>
          <h2>
            <Target size={19} />
            Dificuldades
          </h2>
          <p>
            {difficult.length
              ? difficult.length + ' conteúdo(s) com revisão pendente.'
              : 'As dificuldades aparecerão aqui ao registrar erros, dúvidas ou conteúdos difíceis.'}
          </p>
        </div>
        <button
          className="jf-button"
          onClick={() => setDifficulties(!difficulties)}
          aria-controls={difficultId}
          aria-expanded={difficulties}
        >
          Revisar minhas dificuldades
          <ChevronDown size={16} />
        </button>
        {difficulties && (
          <div id={difficultId} className="journey-difficult-list">
            {difficult.map((t) => (
              <a key={t.id} href={'#/dia/' + t.day + '?topic=' + encodeURIComponent(t.id)}>
                {t.title}
                <span>
                  Dia {t.day} ·{' '}
                  {[
                    t.difficulty === 'Difícil' ? 'Difícil' : '',
                    t.review ? 'Revisão adicional' : '',
                    questionDifficult.has(t.id) ? 'Questões para rever' : '',
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
              </a>
            ))}
            <a href="#/erros">Abrir caderno de erros</a>
          </div>
        )}
      </section>
      {reportOpen && (
        <section className="jf-panel report-panel" id={reportId}>
          <button
            className="report-close"
            aria-label="Fechar relatório"
            onClick={() => setReportOpen(false)}
          >
            <X size={19} />
          </button>
          <Report
            stats={stats}
            ready={ready}
            finishedDays={finishedDays}
            total={focus.total}
            topics={topics}
            difficult={difficult}
            name={cfg?.studentName || 'Joicy'}
            goals={goals}
            period={dateText(civil(start)) + ' a ' + dateText(civil(start, 8))}
          />
        </section>
      )}
    </section>
  )
}
