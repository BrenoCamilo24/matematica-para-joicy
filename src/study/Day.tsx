import { useEffect, useState } from 'react'
import {
  ArrowLeft,
  BookMarked,
  BookOpen,
  Check,
  CheckCheck,
  ChevronDown,
  Circle,
  CircleCheck,
  ClipboardCheck,
  FileQuestion,
  FileText,
  GraduationCap,
  GripVertical,
  Heart,
  NotebookPen,
  PencilLine,
  PencilRuler,
  Settings2,
  Star,
} from 'lucide-react'
import { getRow, hasAssetBytes, put, useRows, type Row } from '../db'
import { dateAt, formatDate } from '../calendar'
import { activeQuestions, formatRate, moveTopic, summary } from './model'
import { saveStudy, toolHref } from './actions'
import { Questions } from './Questions'
import { ReorderQuestions, TopicSettings } from './TopicSettings'
import { Feedback, StudyDialog, useAction } from './common'
import './study.css'

function TopicCard({
  topic,
  rows,
  expanded,
  toggle,
  exam,
  drag,
  onDrag,
  onDrop,
}: {
  topic: Row
  rows: Row[]
  expanded: boolean
  toggle: () => void
  exam: boolean
  drag: string | null
  onDrag: (id: string | null) => void
  onDrop: () => void
}) {
  const [editor, setEditor] = useState<'settings' | 'order' | null>(null)
  const state = useAction()
  const stats = summary([topic], rows)
  const count = topic.questionCount || 0
  const completed = Boolean(stats.completed)
  const started = topic.theory || stats.attempts > 0
  const status = completed ? 'Concluído' : started ? 'Em andamento' : 'Não iniciado'
  const documents = [
    { slot: 'theory', label: 'Teoria', Icon: BookOpen },
    { slot: 'questions', label: 'Questões', Icon: FileQuestion },
    ...(!exam ? [{ slot: 'answers', label: 'Gabarito', Icon: ClipboardCheck }] : []),
  ]
  return (
    <article className={'study-topic' + (expanded ? ' expanded' : '')}>
      <div
        className="study-topic-head"
        onDragOver={(e) => {
          if (drag && drag !== topic.id) {
            e.preventDefault()
            e.dataTransfer.dropEffect = 'move'
          }
        }}
        onDrop={(e) => {
          if (drag && drag !== topic.id) {
            e.preventDefault()
            onDrop()
          }
        }}
      >
        <span
          draggable
          className="study-grip"
          title="Arraste para reordenar ou mudar de dia"
          aria-hidden="true"
          onDragStart={(e) => {
            e.dataTransfer.effectAllowed = 'move'
            e.dataTransfer.setData('text/plain', topic.id)
            onDrag(topic.id)
          }}
          onDragEnd={() => onDrag(null)}
        >
          <GripVertical size={16} />
        </span>
        <button type="button" className="study-topic-toggle" aria-expanded={expanded} onClick={toggle}>
          <span className="study-topic-icon">{completed ? <CircleCheck /> : <BookMarked />}</span>
          <span>
            <strong>{topic.title}</strong>
            <small>
              {status} · {topic.difficulty || 'Dificuldade a avaliar'}
            </small>
          </span>
          <ChevronDown size={19} className="study-chevron" />
        </button>
        <button
          type="button"
          className={'study-icon favorite' + (topic.favorite ? ' chosen' : '')}
          aria-label={topic.favorite ? 'Remover dos favoritos' : 'Adicionar aos favoritos'}
          aria-pressed={Boolean(topic.favorite)}
          onClick={() =>
            state.run(() => put('topic', topic.id, { favorite: !getRow(topic.id)?.favorite }))
          }
        >
          <Star size={19} fill={topic.favorite ? 'currentColor' : 'none'} />
        </button>
        <button
          type="button"
          className="study-icon"
          aria-label={'Editar ' + topic.title}
          onClick={() => setEditor('settings')}
        >
          <Settings2 size={18} />
        </button>
      </div>
      {expanded && (
        <div className="study-topic-body">
          <div className="study-doc-grid">
            {documents.map(({ slot, label, Icon }) => {
              const doc = rows.find(
                (r) => r.kind === 'document' && r.topicId === topic.id && r.slot === slot,
              )
              const local =
                doc?.assetId && rows.some((r) => r.id === doc.assetId && hasAssetBytes(r))
              return (
                <a
                  key={slot}
                  href={'#/pdf/' + encodeURIComponent(topic.id) + '/' + slot}
                  className={'study-doc ' + slot}
                >
                  <Icon size={22} />
                  <strong>{label}</strong>
                  <small>
                    {local
                      ? 'PDF disponível offline'
                      : doc?.url
                        ? 'PDF por link'
                        : doc?.assetId
                          ? 'Importar cópia local'
                          : 'Adicionar PDF'}
                  </small>
                </a>
              )
            })}
          </div>
          <div className="study-between study-theory">
            <button
              type="button"
              className="study-button"
              aria-pressed={Boolean(topic.theory)}
              onClick={() =>
                state.run(() =>
                  saveStudy(topic.id, [
                    { kind: 'topic', id: topic.id, patch: { theory: !getRow(topic.id)?.theory } },
                  ]),
                )
              }
            >
              {topic.theory ? <CheckCheck size={17} /> : <Circle size={16} />}Teoria estudada
            </button>
            <div className="study-utilities">
              <a href={toolHref('notes', topic)}>
                <NotebookPen size={16} />
                Anotações
              </a>
              <a href={toolHref('sketch', topic)}>
                <PencilLine size={16} />
                Rascunho
              </a>
              <a href={toolHref('', topic)}>
                <PencilRuler size={16} />
                Outras ferramentas
              </a>
            </div>
          </div>
          <div className="study-stats">
            <div>
              <span>Resolvidas</span>
              <strong>
                {stats.solved}
                <small> / {count}</small>
              </strong>
            </div>
            <div>
              <span>Corrigidas</span>
              <strong>
                {stats.corrected}
                <small> / {count}</small>
              </strong>
            </div>
            <div>
              <span>Acertos</span>
              <strong className={stats.rate === null ? 'study-nodata' : ''}>
                {formatRate(stats.rate)}
              </strong>
            </div>
            <div>
              <span>Dúvidas</span>
              <strong>{stats.doubts}</strong>
            </div>
          </div>
          <Questions topic={topic} rows={rows} exam={exam} onConfigure={() => setEditor('settings')} />
          {activeQuestions(topic, rows).length > 1 && (
            <button className="study-text" onClick={() => setEditor('order')}>
              Reordenar questões
            </button>
          )}
        </div>
      )}
      <Feedback message={state.error} />
      {editor === 'settings' && (
        <TopicSettings topic={topic} rows={rows} onClose={() => setEditor(null)} />
      )}
      {editor === 'order' && (
        <ReorderQuestions topic={topic} rows={rows} onClose={() => setEditor(null)} />
      )}
    </article>
  )
}

function Exam({ settings, rows }: { settings: Row | undefined; rows: Row[] }) {
  const [dialog, setDialog] = useState(false)
  const [calculator, setCalculator] = useState(settings?.examCalculator ?? true)
  const state = useAction()
  const active = Boolean(settings?.examMode)
  const attempts = rows.filter(
    (r) => r.kind === 'attempt' && r.examId && r.examId === settings?.lastExam,
  )
  const latest = new Map<string, Row>()
  for (const a of attempts) {
    const old = latest.get(a.questionId)
    if (!old || a.sequence > old.sequence || (a.sequence === old.sequence && a.id > old.id))
      latest.set(a.questionId, a)
  }
  const resolved = [...latest.values()].filter((a) => a.resolved)
  const corrected = resolved.filter((a) => a.result === 'correct' || a.result === 'wrong')
  return (
    <div>
      <button
        className={'study-button' + (active ? ' study-primary' : '')}
        onClick={() => setDialog(true)}
      >
        <GraduationCap size={17} />
        {active ? 'Encerrar modo prova' : 'Modo prova'}
      </button>
      {dialog && (
        <StudyDialog
          title={active ? 'Encerrar modo prova' : 'Modo prova'}
          onClose={() => setDialog(false)}
        >
          <p>
            {active
              ? 'Ao encerrar, você poderá consultar o gabarito e corrigir suas respostas no painel.'
              : 'Pratique com o gabarito oculto. Registre as questões resolvidas e marque as dúvidas para conferir ao terminar.'}
          </p>
          {!active && (
            <label className="study-check">
              <input
                type="checkbox"
                checked={calculator}
                onChange={(e) => setCalculator(e.target.checked)}
              />
              Permitir calculadora durante a prova
            </label>
          )}
          {!active && settings?.lastExam && (
            <div className="study-exam-result">
              <h3>Última prova</h3>
              <p>
                {resolved.length} {resolved.length === 1 ? 'resolvida' : 'resolvidas'} ·{' '}
                {corrected.length} {corrected.length === 1 ? 'corrigida' : 'corrigidas'} ·{' '}
                {formatRate(
                  corrected.length
                    ? (corrected.filter((a) => a.result === 'correct').length * 100) / corrected.length
                    : null,
                )}{' '}
                de aproveitamento
              </p>
            </div>
          )}
          <Feedback message={state.error} />
          <button
            className="study-button study-primary"
            disabled={state.pending}
            onClick={() =>
              state.run(async () => {
                await put(
                  'settings',
                  'settings',
                  active
                    ? { examMode: false, lastExam: settings?.examId, examId: null }
                    : { examMode: true, examId: crypto.randomUUID(), examCalculator: calculator },
                )
                setDialog(false)
              })
            }
          >
            {active ? 'Encerrar e corrigir' : 'Começar prova'}
          </button>
        </StudyDialog>
      )}
    </div>
  )
}

export function Day({ day }: { day: number }) {
  const rows = useRows()
  const settings = rows.find((r) => r.id === 'settings')
  const topics = rows
    .filter((t) => t.kind === 'topic' && t.day === day)
    .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))
  const query = new URLSearchParams(location.hash.split('?')[1] || '')
  const routeTopic = query.get('topic')
  const [overrides, setOverrides] = useState<Record<string, boolean>>({})
  const [drag, setDrag] = useState<string | null>(null)
  const state = useAction()
  const stats = summary(topics, rows)
  useEffect(() => {
    setOverrides(routeTopic ? { [routeTopic]: true } : {})
    const current = location.hash.slice(1)
    if (getRow('settings')?.resume !== current)
      void state.run(() => put('settings', 'settings', { resume: current }))
    // The URL is the navigation source when restoring a browser history entry.
  }, [day, routeTopic])
  function toggle(topic: Row, open: boolean) {
    setOverrides((prev) => ({ ...prev, [topic.id]: open }))
    void state.run(() =>
      saveStudy(topic.id, [
        { kind: 'topic', id: topic.id, patch: { expanded: open } },
        {
          kind: 'settings',
          id: 'settings',
          patch: { resume: open ? `/dia/${day}?topic=${encodeURIComponent(topic.id)}` : `/dia/${day}` },
        },
      ]),
    )
  }
  function dropTopic(targetDay: number, index?: number) {
    const id = drag
    setDrag(null)
    if (!id) return
    void state.run(() =>
      saveStudy(id, (live) => {
        const item = live.find((row) => row.id === id && row.kind === 'topic')
        if (!item) throw Error('O conteúdo deixou de estar disponível.')
        return moveTopic(item, live, targetDay, index)
      }),
    )
  }
  const date = dateAt(settings?.startDate || '2026-12-01', day - 1)
  const dateLabel = Number.isNaN(date.getTime())
    ? ''
    : formatDate(date, { weekday: 'long', day: 'numeric', month: 'long' })
  return (
    <div className="study-page">
      <a className="study-back" href="#/revisao">
        <ArrowLeft size={16} />
        Revisão
      </a>
      <div className="study-page-head">
        <div>
          <p className="study-kicker">{dateLabel}</p>
          <h1>Dia {day}</h1>
        </div>
        <Exam settings={settings} rows={rows} />
      </div>
      {settings?.examMode && (
        <aside className="study-hint">
          <GraduationCap size={18} />
          Modo prova em andamento. O gabarito ficará disponível ao encerrar.
        </aside>
      )}
      <div className="study-day-progress">
        <span>
          <FileText size={16} />
          {topics.length} conteúdo{topics.length !== 1 ? 's' : ''}
        </span>
        <span>
          <Check size={16} />
          {stats.completed} concluído{stats.completed !== 1 ? 's' : ''}
        </span>
        <progress value={stats.completed} max={topics.length || 1} aria-label="Progresso do dia" />
      </div>
      {drag && (
        <div className="study-drop-days">
          <p>Solte o conteúdo no dia desejado</p>
          <div>
            {Array.from({ length: 9 }, (_, i) => (
              <span
                key={i}
                onDragOver={(e) => {
                  e.preventDefault()
                  e.dataTransfer.dropEffect = 'move'
                }}
                onDrop={(e) => {
                  e.preventDefault()
                  dropTopic(i + 1)
                }}
              >
                Dia {i + 1}
              </span>
            ))}
          </div>
        </div>
      )}
      {topics.map((t, i) => {
        const expanded = overrides[t.id] ?? (routeTopic === t.id || (t.expanded ?? i === 0))
        return (
          <TopicCard
            key={t.id}
            topic={t}
            rows={rows}
            expanded={expanded}
            toggle={() => toggle(t, !expanded)}
            drag={drag}
            onDrag={setDrag}
            onDrop={() => dropTopic(day, i)}
            exam={Boolean(settings?.examMode)}
          />
        )
      })}
      {!topics.length && (
        <div className="study-empty">
          <BookOpen />
          <h2>Dia livre no planejamento</h2>
          <p>Para trazer um conteúdo para este dia, abra o cartão dele e edite o dia de estudo.</p>
        </div>
      )}
      <Feedback message={state.error} />
      {settings?.motivation !== false && (
        <div className="study-signoff">
          <Heart size={14} />
          {settings?.motivationText || 'Um conteúdo de cada vez.'}
        </div>
      )}
    </div>
  )
}
