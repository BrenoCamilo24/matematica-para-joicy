import { useState } from 'react'
import { ArrowDown, ArrowUp } from 'lucide-react'
import { getRow, getRows, type Row } from '../db'
import {
  activeQuestions,
  attemptsFor,
  moveTopic,
  resizeQuestions,
  resultLabel,
  type Result,
  versionOf,
} from './model'
import { saveStudy, toolHref } from './actions'
import { Feedback, StudyDialog, useAction } from './common'

export function TopicSettings({
  topic,
  rows,
  onClose,
}: {
  topic: Row
  rows: Row[]
  onClose: () => void
}) {
  const [title, setTitle] = useState(topic.title)
  const [day, setDay] = useState(topic.day)
  const [size, setSize] = useState(String(topic.questionCount || 0))
  const [difficulty, setDifficulty] = useState(topic.difficulty || '')
  const [review, setReview] = useState(Boolean(topic.review))
  const [manual, setManual] = useState(Boolean(topic.manualCompletion))
  const [reason, setReason] = useState(topic.manualCompletion?.reason || '')
  const others = rows.filter((t) => t.kind === 'topic' && t.day === day && t.id !== topic.id)
  const [initialPosition] = useState(() =>
    rows
      .filter((t) => t.kind === 'topic' && t.day === topic.day)
      .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))
      .findIndex((t) => t.id === topic.id),
  )
  const [position, setPosition] = useState(initialPosition)
  const state = useAction()
  async function save() {
    const dbRows = getRows(),
      current = getRow(topic.id)!
    const n = Number(size)
    if (!title.trim()) throw Error('Dê um nome a este conteúdo.')
    if (!size.trim() || !Number.isInteger(n) || n < 0 || n > 1000)
      throw Error('Informe de 0 a 1.000 questões.')
    if (manual && !reason.trim()) throw Error('Escreva a justificativa da conclusão manual.')
    const currentQuestions = activeQuestions(current, dbRows)
    if (
      n < currentQuestions.length &&
      !window.confirm(
        `Arquivar as questões ${n + 1} a ${currentQuestions.length}? As tentativas, dúvidas e anotações ficarão disponíveis no histórico. Aumentar novamente esta mesma lista reativa os registros.`,
      )
    )
      return
    const countChanges =
      n === current.questionCount || (!current.questionCount && !n)
        ? []
        : resizeQuestions(current, dbRows, n)
    const manualCompletion = manual
      ? current.manualCompletion?.reason === reason.trim()
        ? current.manualCompletion
        : { reason: reason.trim(), at: new Date().toISOString() }
      : null
    await saveStudy(topic.id, [
      ...countChanges,
      ...(day !== topic.day || position !== initialPosition
        ? moveTopic(current, dbRows, day, position)
        : []),
      {
        kind: 'topic',
        id: topic.id,
        patch: { title: title.trim(), difficulty, review, manualCompletion },
      },
    ])
    if (day !== current.day) window.location.hash = `/dia/${day}?topic=${encodeURIComponent(topic.id)}`
    onClose()
  }
  const archived = rows.filter(
    (r) =>
      r.kind === 'question' && r.topicId === topic.id && (r.archived || r.version !== versionOf(topic)),
  )
  return (
    <StudyDialog title="Editar conteúdo" onClose={onClose}>
      <form
        className="study-form"
        onSubmit={(e) => {
          e.preventDefault()
          void state.run(save)
        }}
      >
        <label>
          Nome do conteúdo
          <input required maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} />
        </label>
        <div className="study-two">
          <label>
            Dia de estudo
            <select
              value={day}
              onChange={(e) => {
                const v = Number(e.target.value)
                setDay(v)
                setPosition(
                  rows.filter((t) => t.kind === 'topic' && t.day === v && t.id !== topic.id).length,
                )
              }}
            >
              {Array.from({ length: 9 }, (_, i) => (
                <option key={i} value={i + 1}>
                  Dia {i + 1}
                </option>
              ))}
            </select>
          </label>
          <label>
            Posição no dia
            <select value={position} onChange={(e) => setPosition(Number(e.target.value))}>
              {Array.from({ length: others.length + 1 }, (_, i) => (
                <option key={i} value={i}>
                  {' '}
                  {i + 1}º lugar
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="study-two">
          <label>
            Quantidade de questões
            <input
              type="number"
              min="0"
              max="1000"
              step="1"
              value={size}
              onChange={(e) => setSize(e.target.value)}
              required
            />
          </label>
          <label>
            Dificuldade
            <select value={difficulty} onChange={(e) => setDifficulty(e.target.value)}>
              <option value="">Ainda não avaliado</option>
              {['Fácil', 'Médio', 'Difícil'].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
        </div>
        <label className="study-check">
          <input type="checkbox" checked={review} onChange={(e) => setReview(e.target.checked)} />
          Revisar este conteúdo novamente
        </label>
        <details open={manual || undefined}>
          <summary>Conclusão manual</summary>
          <label className="study-check">
            <input type="checkbox" checked={manual} onChange={(e) => setManual(e.target.checked)} />
            Marcar como concluído
          </label>
          {manual && (
            <label>
              Justificativa
              <textarea
                required
                maxLength={2000}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Por que este conteúdo está concluído?"
              />
            </label>
          )}
        </details>
        {archived.length > 0 && (
          <details>
            <summary>Questões arquivadas ({archived.length})</summary>
            <div className="study-archived">
              {archived.map((q) => (
                <details key={q.id}>
                  <summary>
                    Questão {q.number} ·{' '}
                    {q.version === versionOf(topic) ? 'Lista atual' : 'Lista anterior'} ·{' '}
                    {attemptsFor(q.id, rows).length} tentativa(s)
                  </summary>
                  <ul>
                    {attemptsFor(q.id, rows).map((a) => (
                      <li key={a.id}>
                        {new Date(a.at).toLocaleString('pt-BR')} · {resultLabel[a.result as Result]}
                        {a.doubt && ' · Com dúvida'}
                        {a.note && ' · ' + a.note}
                        <div className="study-utilities">
                          <a href={toolHref('notes', topic, q, a)}>Anotações da tentativa</a>
                          <a href={toolHref('sketch', topic, q, a)}>Rascunhos da tentativa</a>
                        </div>
                      </li>
                    ))}
                  </ul>
                </details>
              ))}
            </div>
          </details>
        )}
        <Feedback message={state.error} />
        <div className="study-flex study-submit">
          <button type="button" className="study-button" onClick={onClose}>
            Cancelar
          </button>
          <button className="study-button study-primary" disabled={state.pending}>
            {state.pending ? 'Salvando…' : 'Salvar alterações'}
          </button>
        </div>
      </form>
    </StudyDialog>
  )
}

/** Swapping displayed numbers preserves each exercise's stable identity and its history. */
export function ReorderQuestions({
  topic,
  rows,
  onClose,
}: {
  topic: Row
  rows: Row[]
  onClose: () => void
}) {
  const questions = activeQuestions(topic, rows)
  const [order, setOrder] = useState(questions.map((q) => q.id))
  const state = useAction()
  const swap = (index: number, n: number) => {
    const next = [...order]
    ;[next[index], next[n]] = [next[n], next[index]]
    setOrder(next)
  }
  return (
    <StudyDialog title="Reordenar questões" onClose={onClose}>
      <p>
        Mova cada exercício para a posição correspondente no novo PDF. Suas tentativas e anotações
        acompanham o exercício.
      </p>
      <div className="study-archived">
        {order.map((id, i) => (
          <div className="study-between" key={id}>
            <span>
              {i + 1}. Exercício anteriormente nº {rows.find((q) => q.id === id)?.number}
            </span>
            <span className="study-flex">
              <button
                className="study-icon"
                aria-label={'Mover questão para cima, posição ' + (i + 1)}
                disabled={i === 0}
                onClick={() => swap(i, i - 1)}
              >
                <ArrowUp size={16} />
              </button>
              <button
                className="study-icon"
                aria-label={'Mover questão para baixo, posição ' + (i + 1)}
                disabled={i === order.length - 1}
                onClick={() => swap(i, i + 1)}
              >
                <ArrowDown size={16} />
              </button>
            </span>
          </div>
        ))}
      </div>
      <Feedback message={state.error} />
      <button
        className="study-button study-primary"
        disabled={state.pending}
        onClick={() =>
          state.run(async () => {
            await saveStudy(
              topic.id,
              order.map((id, i) => ({ kind: 'question', id, patch: { number: i + 1 } })),
            )
            onClose()
          })
        }
      >
        Salvar nova ordem
      </button>
    </StudyDialog>
  )
}
