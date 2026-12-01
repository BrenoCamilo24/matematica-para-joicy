import { useMemo, useState } from 'react'
import {
  ArrowLeft,
  BookOpen,
  CheckCheck,
  CircleHelp,
  Leaf,
  ListRestart,
  NotebookPen,
  RotateCcw,
  SlidersHorizontal,
} from 'lucide-react'
import { useRows, type Row } from '../db'
import { questionPdfHref, resultLabel, studyIndex, type Result } from './model'
import { QuestionEditor } from './Questions'
import { toolHref } from './actions'
import './study.css'

type Entry = ReturnType<typeof studyIndex>[number]
const resultName = (r?: Row) =>
  r?.resolved ? resultLabel[r.result as Result] || 'Resolvida' : 'Pendente'

export function Errors() {
  const rows = useRows()
  const topics = useMemo(() => rows.filter((t) => t.kind === 'topic'), [rows])
  const states = useMemo(() => studyIndex(topics, rows), [topics, rows])
  const [filter, setFilter] = useState('Todas')
  const [day, setDay] = useState(0)
  const [topicId, setTopicId] = useState('')
  const [difficulty, setDifficulty] = useState('')
  const [filterOpen, setFilterOpen] = useState(false)
  const [queue, setQueue] = useState<{ id: string; attempt?: string }[]>([])
  const [index, setIndex] = useState(0)
  const [finished, setFinished] = useState(false)
  const exam = !!rows.find((r) => r.id === 'settings')?.examMode
  const byId = new Map(topics.map((t) => [t.id, t]))
  const filteredTopics = topics.filter(
    (t) =>
      (!day || day === t.day) &&
      (!difficulty || t.difficulty === difficulty) &&
      (!topicId || t.id === topicId),
  )
  const allowed = new Set(filteredTopics.map((t) => t.id))
  const results = states.filter(
    (s) =>
      allowed.has(s.question.topicId) &&
      (s.hadError || s.question.doubt) &&
      (filter === 'Todas' ||
        (filter === 'Erradas' && s.latest?.result === 'wrong') ||
        (filter === 'Com dúvida' && s.question.doubt) ||
        (filter === 'Recuperadas' && s.recovered) ||
        (filter === 'Pendentes' && s.needsReview)),
  )
  const pending = results.filter((s) => s.needsReview)
  const current = states.find((s) => s.question.id === queue[index]?.id)
  const currentTopic = current && byId.get(current.question.topicId)
  const reviewTopics = filteredTopics.filter((t) => t.review || t.difficulty === 'Difícil')
  function begin(list: Entry[]) {
    setQueue(list.map((s) => ({ id: s.question.id, attempt: s.latest?.id })))
    setIndex(0)
    setFinished(false)
  }
  function next() {
    if (index + 1 < queue.length) setIndex(index + 1)
    else setFinished(true)
  }
  return (
    <div className="study-page">
      <a className="study-back" href="#/revisao">
        <ArrowLeft size={16} />
        Revisão
      </a>
      <div className="study-page-head">
        <div>
          <p className="study-kicker">Revisão de exercícios</p>
          <h1>Caderno de erros</h1>
        </div>
        <button
          className="study-button"
          aria-expanded={filterOpen}
          onClick={() => setFilterOpen(!filterOpen)}
        >
          <SlidersHorizontal size={16} />
          Filtros
        </button>
      </div>
      {filterOpen && (
        <div className="study-filters">
          <label>
            Dia
            <select
              value={day}
              onChange={(e) => {
                setDay(Number(e.target.value))
                setTopicId('')
              }}
            >
              <option value="0">Todos os dias</option>
              {Array.from({ length: 9 }, (_, i) => (
                <option key={i} value={i + 1}>
                  Dia {i + 1}
                </option>
              ))}
            </select>
          </label>
          <label>
            Conteúdo
            <select value={topicId} onChange={(e) => setTopicId(e.target.value)}>
              <option value="">Todos os conteúdos</option>
              {topics
                .filter((t) => !day || t.day === day)
                .map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title}
                  </option>
                ))}
            </select>
          </label>
          <label>
            Dificuldade
            <select value={difficulty} onChange={(e) => setDifficulty(e.target.value)}>
              <option value="">Todas</option>
              {['Fácil', 'Médio', 'Difícil'].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
        </div>
      )}
      <div className="study-segments" aria-label="Filtrar situação">
        {['Todas', 'Erradas', 'Com dúvida', 'Recuperadas', 'Pendentes'].map((s) => (
          <button key={s} aria-pressed={filter === s} onClick={() => setFilter(s)}>
            {s}
          </button>
        ))}
      </div>
      {queue.length ? (
        <div className="study-recovery">
          <div className="study-between">
            <h2>
              <ListRestart size={21} />
              Modo recuperação
            </h2>
            <button className="study-text" onClick={() => setQueue([])}>
              Fechar
            </button>
          </div>
          {finished ? (
            <p>
              Sessão de recuperação encerrada.{' '}
              {queue.filter((q) => states.find((s) => s.question.id === q.id)?.recovered).length} de{' '}
              {queue.length} {queue.length === 1 ? 'questão recuperada' : 'questões recuperadas'}.
            </p>
          ) : current && currentTopic ? (
            <>
              <p>
                {index + 1} de {queue.length} · Dia {currentTopic.day} · {currentTopic.title}
              </p>
              <QuestionEditor
                key={current.question.id}
                topic={currentTopic}
                rows={rows}
                question={current.question}
                recoveryOf={queue[index]?.attempt}
                exam={exam}
                onNext={next}
                nextLabel={index + 1 === queue.length ? 'Concluir sessão' : 'Próxima questão'}
              />
            </>
          ) : (
            <button className="study-button" onClick={next}>
              Pular questão arquivada
            </button>
          )}
        </div>
      ) : (
        pending.length > 0 && (
          <div className="study-between study-recovery">
            <span>
              {pending.length} {pending.length === 1 ? 'questão' : 'questões'} para revisar
            </span>
            <button className="study-button study-primary" onClick={() => begin(pending)}>
              <RotateCcw size={16} />
              Iniciar recuperação
            </button>
          </div>
        )
      )}
      {results.map((s) => {
        const t = byId.get(s.question.topicId)!
        const linkedNotes = rows.filter((r) => r.kind === 'note' && r.questionId === s.question.id)
        const sketches = rows.filter((r) => r.kind === 'sketch' && r.questionId === s.question.id)
        return (
          <article key={s.question.id} className="study-error-card">
            <div className="study-between">
              <div>
                <p className="study-kicker">
                  Dia {t.day} · {t.title}
                </p>
                <h2>Questão {s.question.number}</h2>
              </div>
              <span className="study-badge">
                {s.recovered ? (
                  <>
                    <CheckCheck size={16} />
                    Recuperada
                  </>
                ) : s.question.doubt ? (
                  <>
                    <CircleHelp size={16} />
                    Com dúvida
                  </>
                ) : (
                  'Para revisar'
                )}
              </span>
            </div>
            <p>
              {s.history.length} {s.history.length === 1 ? 'tentativa' : 'tentativas'}
              {!exam && (
                <>
                  {' '}
                  · Inicial: {resultName(s.initial)} · Atual: {resultName(s.latest)}
                </>
              )}
              {s.latest?.at && ' · ' + new Date(s.latest.at).toLocaleDateString('pt-BR')}
            </p>
            {(s.latest?.note || linkedNotes.length > 0) && (
              <p className="study-note-preview">
                {s.latest?.note || linkedNotes[0]?.body || linkedNotes[0]?.title}
              </p>
            )}
            <div className="study-utilities">
              <a href={questionPdfHref(t.id, s.question.id, 'questions', s.question.page)}>
                <BookOpen size={15} />
                Questões
              </a>
              {!exam && <a href={questionPdfHref(t.id, s.question.id, 'answers')}>Gabarito</a>}
              <a href={toolHref('notes', t, s.question)}>
                <NotebookPen size={15} />
                Notas ({linkedNotes.length})
              </a>
              <a href={toolHref('sketch', t, s.question)}>Rascunhos ({sketches.length})</a>
              <button onClick={() => begin([s])}>Revisar questão</button>
            </div>
          </article>
        )
      })}
      {!results.length && (
        <div className="study-empty">
          <Leaf size={29} />
          <h2>
            {states.some((s) => s.hadError || s.question.doubt)
              ? 'Nenhuma questão neste filtro'
              : 'Seu caderno está em dia'}
          </h2>
          <p>
            {states.some((s) => s.hadError || s.question.doubt)
              ? 'Altere os filtros para consultar outros registros.'
              : 'As questões marcadas como erradas ou com dúvida aparecerão aqui para você refazer.'}
          </p>
        </div>
      )}
      {reviewTopics.length > 0 && (
        <section className="study-related">
          <h2>Conteúdos para revisar</h2>
          {reviewTopics.map((t) => (
            <a key={t.id} href={`#/dia/${t.day}?topic=${encodeURIComponent(t.id)}`}>
              Dia {t.day} · {t.title}
            </a>
          ))}
        </section>
      )}
    </div>
  )
}
