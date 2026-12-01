import { useEffect, useRef, useState } from 'react'
import {
  BookOpen,
  Calculator,
  Check,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  Clock3,
  FilePenLine,
  History,
  PencilLine,
  RotateCcw,
  X,
} from 'lucide-react'
import { batch, put, type Row } from '../db'
import {
  activeQuestions,
  attemptsFor,
  recordAttempt,
  questionPdfHref,
  resultLabel,
  type Result,
  versionOf,
} from './model'
import { saveStudy, toolHref } from './actions'
import { Feedback, useAction } from './common'

function AttemptNote({ attempt }: { attempt: Row }) {
  const [text, setText] = useState<string>(attempt.note || '')
  const [error, setError] = useState('')
  const draft = useRef<string | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>()
  const mounted = useRef(true)
  const attemptId = attempt.id
  function flush() {
    clearTimeout(timer.current)
    const note = draft.current
    if (note === null) return
    draft.current = null
    void put('attempt', attemptId, { note })
      .then(() => {
        if (mounted.current) setError('')
      })
      .catch((e) => {
        if (!mounted.current) return
        if (draft.current === null) draft.current = note
        setError(e instanceof Error ? e.message : 'Não foi possível salvar a nota.')
      })
  }
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      flush()
    }
  }, [attemptId])
  return (
    <div>
      <label>
        Nota desta tentativa
        <textarea
          value={text}
          maxLength={12000}
          onChange={(event) => {
            const value = event.target.value
            setText(value)
            draft.current = value
            clearTimeout(timer.current)
            timer.current = setTimeout(flush, 350)
          }}
          onBlur={flush}
        />
      </label>
      <Feedback message={error} />
      {error && (
        <button type="button" className="study-text" onClick={flush}>
          Tentar salvar a nota
        </button>
      )}
    </div>
  )
}

type Props = {
  topic: Row
  rows: Row[]
  question: Row
  exam: boolean
  recoveryOf?: string
  onNext?: () => void
  nextLabel?: string
}
export function QuestionEditor({ topic, rows, question, exam, recoveryOf, onNext, nextLabel }: Props) {
  const history = attemptsFor(question.id, rows)
  const latest = history[history.length - 1]
  const state = useAction()
  const [page, setPage] = useState(question.page?.toString() || '')
  const [historyOpen, setHistoryOpen] = useState(false)
  useEffect(() => {
    setPage(question.page?.toString() || '')
  }, [question.id, question.page])
  async function update(result: Result, fresh = false) {
    await saveStudy(topic.id, (rows) => {
      const currentTopic = rows.find((r) => r.id === topic.id)!
      const current = rows.find((r) => r.id === question.id)
      if (!current || current.archived || current.version !== versionOf(currentTopic))
        throw Error('A lista mudou. Reabra o conteúdo.')
      const histories = attemptsFor(current.id, rows)
      const currentSettings = rows.find((r) => r.id === 'settings')
      const examId = currentSettings?.examMode ? currentSettings.examId : null
      if (examId && result !== 'pending') throw Error('Encerre o modo prova para corrigir as questões.')
      const last = histories[histories.length - 1]
      const freshEntry =
        fresh ||
        Boolean(recoveryOf && last?.id === recoveryOf) ||
        Boolean(examId && last?.examId !== examId)
      const change = recordAttempt(currentTopic, current, histories, result, freshEntry)
      if (examId) change.patch.examId = examId
      return [change]
    })
  }
  async function toggleDoubt() {
    await saveStudy(topic.id, (rows) => {
      const value = !rows.find((r) => r.id === question.id)?.doubt
      const history = attemptsFor(question.id, rows)
      const last = history[history.length - 1]
      return [
        { kind: 'question', id: question.id, patch: { doubt: value } },
        ...(last ? [{ kind: 'attempt', id: last.id, patch: { doubt: value } }] : []),
      ]
    })
  }
  const questionDocs = questionPdfHref(topic.id, question.id, 'questions', Number(page))
  const related = rows.filter(
    (r) => r.questionId === question.id && (r.kind === 'note' || r.kind === 'sketch'),
  )
  // A sheet started while solving a pending exercise stays reachable after correction.
  function currentTool(tool: 'sketch' | 'notes') {
    const records = related.filter((r) => r.kind === (tool === 'sketch' ? 'sketch' : 'note'))
    const workBeforeAttempt = records.some((r) => !r.attemptId)
    const workOnAttempt = latest && records.some((r) => r.attemptId === latest.id)
    return toolHref(tool, topic, question, workOnAttempt || !workBeforeAttempt ? latest : undefined)
  }

  return (
    <section className="study-editor" aria-label={`Registros da questão ${question.number}`}>
      <div className="study-editor-head">
        <div>
          <span className="study-meta">{latest ? `Tentativa ${latest.sequence}` : 'Pendente'}</span>
          <h4>Questão {question.number}</h4>
        </div>
        <button
          type="button"
          className={'study-button' + (question.doubt ? ' study-doubt' : '')}
          aria-pressed={Boolean(question.doubt)}
          disabled={state.pending}
          onClick={() => state.run(toggleDoubt)}
        >
          <CircleHelp size={16} />
          {question.doubt ? 'Com dúvida' : 'Marcar dúvida'}
        </button>
      </div>
      <div className="study-flex">
        <button
          type="button"
          disabled={state.pending}
          className="study-button"
          aria-pressed={Boolean(latest?.resolved)}
          onClick={() => state.run(() => update('pending'))}
        >
          <CheckCheck size={16} />
          {latest?.resolved ? 'Resolvida' : 'Marcar resolvida'}
        </button>
        {!exam && (
          <>
            <button
              type="button"
              className="study-button"
              aria-pressed={latest?.result === 'correct'}
              disabled={state.pending}
              onClick={() => state.run(() => update('correct'))}
            >
              <Check size={16} />
              Correta
            </button>
            <button
              type="button"
              className="study-button"
              aria-pressed={latest?.result === 'wrong'}
              disabled={state.pending}
              onClick={() => state.run(() => update('wrong'))}
            >
              <X size={16} />
              Errada
            </button>
          </>
        )}
        {latest && (
          <button
            type="button"
            className="study-button"
            disabled={state.pending}
            onClick={() => state.run(() => update('pending', true))}
          >
            <RotateCcw size={15} />
            Nova tentativa
          </button>
        )}
      </div>
      <div className="study-flex study-utilities">
        <a href={questionDocs}>
          <BookOpen size={15} />
          Questões em PDF
        </a>
        {!exam && <a href={questionPdfHref(topic.id, question.id, 'answers')}>Gabarito</a>}
        <a href={currentTool('notes')}>
          <FilePenLine size={15} />
          Anotações
        </a>
        <a href={currentTool('sketch')}>
          <PencilLine size={15} />
          Rascunho
        </a>
        {(!exam || rows.find((r) => r.id === 'settings')?.examCalculator) && (
          <a href={toolHref('calculator', topic, question, latest)}>
            <Calculator size={15} />
            Calculadora
          </a>
        )}
        <button type="button" aria-expanded={historyOpen} onClick={() => setHistoryOpen(!historyOpen)}>
          <History size={15} />
          Histórico ({history.length})
        </button>
      </div>
      {historyOpen && (
        <div className="study-history">
          {!history.length && <p>As tentativas aparecem aqui quando você registrar a resolução.</p>}
          <ol>
            {[...history].reverse().map((a) => (
              <li key={a.id}>
                <strong>Tentativa {a.sequence}</strong> ·{' '}
                {exam ? 'Resolvida' : resultLabel[a.result as Result] || 'Pendente'}
                {a.doubt ? ' · Com dúvida' : ''}
                <small>
                  {new Date(a.at).toLocaleString('pt-BR')}
                  {a.note && ' · ' + a.note}
                </small>
                <span className="study-utilities">
                  <a href={toolHref('notes', topic, question, a)}>
                    Notas desta tentativa (
                    {related.filter((r) => r.kind === 'note' && r.attemptId === a.id).length})
                  </a>
                  <a href={toolHref('sketch', topic, question, a)}>
                    Rascunhos desta tentativa (
                    {related.filter((r) => r.kind === 'sketch' && r.attemptId === a.id).length})
                  </a>
                </span>
              </li>
            ))}
          </ol>
          {related.length > 0 && (
            <div className="study-utilities">
              <a href={toolHref('notes', topic, question)}>Todas as notas da questão</a>
              <a href={toolHref('sketch', topic, question)}>Todos os rascunhos da questão</a>
            </div>
          )}
          {latest && <AttemptNote key={latest.id} attempt={latest} />}
          <label>
            Página da questão no PDF
            <input
              type="number"
              min="1"
              max="100000"
              placeholder="Ex.: 3"
              value={page}
              onChange={(e) => setPage(e.target.value)}
              onBlur={() => {
                void state.run(async () => {
                  const n = Number(page)
                  if (page && !(Number.isInteger(n) && n >= 1 && n <= 100000))
                    throw Error('Informe uma página inteira positiva.')
                  await put('question', question.id, { page: page ? n : null })
                })
              }}
            />
          </label>
          {latest && (
            <button
              type="button"
              className="study-button"
              disabled={state.pending}
              onClick={() =>
                state.run(async () => {
                  if (
                    !window.confirm(
                      'Marcar esta tentativa como pendente e retirar sua correção? O histórico das outras tentativas será preservado.',
                    )
                  )
                    return
                  await saveStudy(topic.id, [
                    { kind: 'attempt', id: latest.id, patch: { resolved: false, result: 'pending' } },
                  ])
                })
              }
            >
              Desfazer resolução desta tentativa
            </button>
          )}
        </div>
      )}
      {onNext && (
        <button type="button" className="study-next" onClick={onNext}>
          {nextLabel || 'Próxima questão'}
          <ChevronRight size={16} />
        </button>
      )}
      <Feedback message={state.error} />
    </section>
  )
}

export function Questions({
  topic,
  rows,
  exam,
  onConfigure,
}: {
  topic: Row
  rows: Row[]
  exam: boolean
  onConfigure: () => void
}) {
  const questions = activeQuestions(topic, rows)
  const query = new URLSearchParams(window.location.hash.split('?')[1] || '')
  const navQuestion = query.get('topic') === topic.id ? query.get('question') : null
  const [choice, setChoice] = useState<string | null>(navQuestion)
  useEffect(() => {
    setChoice(navQuestion)
  }, [navQuestion, topic.id])
  const index = Math.max(
    0,
    questions.findIndex((q) => q.id === (choice || topic.selectedQuestion)),
  )
  const selected = questions[index]
  const [selectionError, setSelectionError] = useState('')
  function select(id: string) {
    setChoice(id)
    const params = new URLSearchParams({ topic: topic.id, question: id })
    const route = `/dia/${topic.day}?${params}`
    window.history.replaceState(window.history.state, '', '#' + route)
    setSelectionError('')
    void batch([
      { kind: 'topic', id: topic.id, patch: { selectedQuestion: id, expanded: true } },
      { kind: 'settings', id: 'settings', patch: { resume: route } },
    ]).catch((e) =>
      setSelectionError(e instanceof Error ? e.message : 'Não foi possível salvar a seleção.'),
    )
  }
  const histories = new Map<string, Row>()
  rows.forEach((a) => {
    if (a.kind !== 'attempt' || a.topicId !== topic.id || a.version !== versionOf(topic)) return
    const last = histories.get(a.questionId)
    if (!last || a.sequence > last.sequence || (a.sequence === last.sequence && a.id > last.id))
      histories.set(a.questionId, a)
  })
  const pageStart = Math.floor(index / 48) * 48
  return (
    <div className="study-questions">
      <div className="study-between">
        <h3>Painel de questões</h3>
        <button type="button" className="study-text" onClick={onConfigure}>
          {questions.length ? 'Editar lista' : 'Cadastrar questões'}
        </button>
      </div>
      {!selected ? (
        <p className="study-hint">
          <Clock3 size={17} />
          Cadastre a quantidade de exercícios da sua lista para começar.
        </p>
      ) : (
        <>
          <div className="study-grid-q">
            {questions.slice(pageStart, pageStart + 48).map((q) => {
              const last = histories.get(q.id)
              const status = !last?.resolved
                ? 'Pendente'
                : exam
                  ? 'Resolvida'
                  : resultLabel[last.result as Result]
              const cls = !last?.resolved ? '' : exam ? 'pending' : last.result
              return (
                <button
                  type="button"
                  key={q.id}
                  className={'study-num ' + cls}
                  title={status}
                  aria-label={`Questão ${q.number}, ${status}${q.doubt ? ', com dúvida' : ''}`}
                  aria-pressed={selected.id === q.id}
                  onClick={() => select(q.id)}
                >
                  {q.number}
                  {q.doubt ? (
                    <span aria-hidden="true">?</span>
                  ) : (
                    last?.resolved && (
                      <span aria-hidden="true">
                        {exam || last.result === 'pending' ? '•' : last.result === 'correct' ? '✓' : '×'}
                      </span>
                    )
                  )}
                </button>
              )
            })}
          </div>
          {questions.length > 48 && (
            <div className="study-flex study-pages">
              <button
                className="study-button"
                type="button"
                disabled={!pageStart}
                onClick={() => select(questions[pageStart - 1].id)}
              >
                <ChevronLeft size={16} />
                Anterior
              </button>
              <span>
                {pageStart + 1}–{Math.min(questions.length, pageStart + 48)} de {questions.length}
              </span>
              <button
                className="study-button"
                type="button"
                disabled={pageStart + 48 >= questions.length}
                onClick={() => select(questions[pageStart + 48].id)}
              >
                Próxima
                <ChevronRight size={16} />
              </button>
            </div>
          )}
          <QuestionEditor
            key={selected.id}
            topic={topic}
            rows={rows}
            question={selected}
            exam={exam}
            onNext={index < questions.length - 1 ? () => select(questions[index + 1].id) : undefined}
          />
        </>
      )}
      <Feedback message={selectionError} />
    </div>
  )
}
