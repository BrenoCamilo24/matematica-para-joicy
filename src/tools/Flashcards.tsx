import { useState } from 'react'
import { Check, CircleHelp, Layers3, Pencil, Plus, RotateCcw, Trash2 } from 'lucide-react'
import { put, remove, useRows, type Row } from '../db'
import { context, useTask } from './context'
import { studyOrder, type Flash, type Review } from './review'
import { TopicField } from './Notebook'
export default function Flashcards() {
  const ctx = context(),
    cards = useRows('flashcard').filter((c) => !ctx.topicId || c.topicId === ctx.topicId),
    reviews = useRows('flashcardReview')
  const task = useTask(),
    [editing, setEditing] = useState<Record<string, any> | null>(null)
  const [priority, setPriority] = useState(true),
    [deck, setDeck] = useState<string[] | null>(null),
    [flipped, flip] = useState(false),
    [sessionHits, setHits] = useState(0),
    [total, setTotal] = useState(0)
  const index = deck?.findIndex((id) => cards.some((c) => c.id === id)) ?? -1
  const current = index >= 0 && deck ? cards.find((c) => c.id === deck[index]) : undefined
  function start() {
    const ids = studyOrder(
      cards.map((c) => ({ id: c.id, difficulty: c.difficulty }) as Flash),
      reviews.map((r) => ({ cardId: r.cardId, at: r.at, remembered: r.remembered }) as Review),
      priority,
    )
    setDeck(ids)
    setTotal(ids.length)
    setHits(0)
    flip(false)
    setEditing(null)
  }
  function mark(remembered: boolean) {
    if (!current || !deck) return
    void task.run(async () => {
      await put('flashcardReview', crypto.randomUUID(), {
        cardId: current.id,
        remembered,
        at: Date.now(),
      })
      if (remembered) setHits((prev) => prev + 1)
      setDeck(deck.slice(index + 1))
      flip(false)
    })
  }
  function edit(row?: Row) {
    setEditing(
      row
        ? { ...row }
        : { id: crypto.randomUUID(), front: '', back: '', difficulty: 'Média', topicId: ctx.topicId },
    )
  }
  return (
    <section className="jt-box">
      {deck !== null ? (
        <>
          <div className="jt-bar">
            <h2>
              <Layers3 /> Revisão de cartões
            </h2>
            <button onClick={() => setDeck(null)}>Voltar à coleção</button>
          </div>
          {current && deck ? (
            <div className="jt-studycard">
              <small>
                Cartão {total - deck.length + index + 1} de {total} · {flipped ? 'Verso' : 'Frente'}
              </small>
              <h3>{flipped ? current.back : current.front}</h3>
              {flipped ? (
                <div className="jt-actions">
                  <button onClick={() => mark(false)} disabled={task.busy}>
                    <CircleHelp size={17} /> Não lembrei
                  </button>
                  <button className="jt-primary" onClick={() => mark(true)} disabled={task.busy}>
                    <Check size={17} /> Lembrei
                  </button>
                </div>
              ) : (
                <button onClick={() => flip(true)}>
                  <RotateCcw size={16} /> Virar cartão
                </button>
              )}
            </div>
          ) : (
            <div className="jt-studycard">
              <Check />
              <h3>Revisão concluída</h3>
              <p>
                Você lembrou de {sessionHits} de {total} cartões.
              </p>
              <button onClick={() => setDeck(null)}>Concluir</button>
            </div>
          )}
        </>
      ) : (
        <>
          <div className="jt-bar">
            <h2>
              <Layers3 /> Minha coleção
            </h2>
            <button onClick={() => edit()} className="jt-primary" disabled={Boolean(editing)}>
              <Plus size={17} /> Novo cartão
            </button>
          </div>
          {editing && (
            <form
              className="jt-inset jt-editor"
              onSubmit={(e) => {
                e.preventDefault()
                void task.run(async () => {
                  const { id, front, back, difficulty, topicId } = editing
                  if (!front.trim() || !back.trim()) throw new Error('Preencha os dois lados do cartão.')
                  await put('flashcard', id, {
                    front: front.trim(),
                    back: back.trim(),
                    difficulty,
                    topicId,
                  })
                  setEditing(null)
                })
              }}
            >
              {(['front', 'back'] as const).map((k) => (
                <label key={k}>
                  {k === 'front' ? 'Frente' : 'Verso'}
                  <textarea
                    aria-label={k === 'front' ? 'Frente' : 'Verso'}
                    rows={2}
                    maxLength={6000}
                    required
                    value={editing[k]}
                    onChange={(e) => setEditing({ ...editing, [k]: e.target.value })}
                  />
                </label>
              ))}
              <div className="jt-two">
                <TopicField
                  value={editing.topicId}
                  disabled={Boolean(ctx.topicId)}
                  onChange={(topicId) => setEditing({ ...editing, topicId })}
                />
                <label>
                  Dificuldade
                  <select
                    value={editing.difficulty}
                    onChange={(e) => setEditing({ ...editing, difficulty: e.target.value })}
                  >
                    {['Fácil', 'Média', 'Difícil'].map((d) => (
                      <option key={d}>{d}</option>
                    ))}
                  </select>
                </label>
              </div>
              <div className="jt-actions">
                <button disabled={task.busy} className="jt-primary">
                  Salvar cartão
                </button>
                <button type="button" onClick={() => setEditing(null)}>
                  Cancelar
                </button>
              </div>
            </form>
          )}
          {cards.length > 0 ? (
            <>
              <div className="jt-actions jt-reviewbar">
                <label className="jt-check">
                  <input
                    type="checkbox"
                    checked={priority}
                    onChange={(e) => setPriority(e.target.checked)}
                  />{' '}
                  Priorizar dificuldades
                </label>
                <button disabled={Boolean(editing)} onClick={start}>
                  Revisar todos ({cards.length})
                </button>
              </div>
              <div className="jt-cardgrid">
                {cards.map((c) => {
                  const history = reviews.filter((r) => r.cardId === c.id).sort((a, b) => b.at - a.at)
                  return (
                    <article className="jt-inset" key={c.id}>
                      <small>{c.difficulty}</small>
                      <h3>{c.front}</h3>
                      <details>
                        <summary>Verso e histórico ({history.length})</summary>
                        <p>{c.back}</p>
                        {history.length > 0 ? (
                          <ul>
                            {history.map((h) => (
                              <li key={h.id}>
                                {new Date(h.at).toLocaleString('pt-BR')} ·{' '}
                                {h.remembered ? 'Lembrei' : 'Não lembrei'}
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <p>Primeira revisão pendente.</p>
                        )}
                      </details>
                      <div className="jt-actions">
                        <button disabled={Boolean(editing)} onClick={() => edit(c)}>
                          <Pencil size={15} /> Editar
                        </button>
                        <button
                          className="jt-icon"
                          aria-label="Excluir cartão"
                          onClick={() => {
                            if (confirm('Excluir este cartão?')) void task.run(() => remove(c.id))
                          }}
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </article>
                  )
                })}
              </div>
            </>
          ) : (
            !editing && <p>Crie seu primeiro cartão com uma pergunta na frente e a resposta no verso.</p>
          )}
        </>
      )}
      {task.error && <p role="alert">{task.error}</p>}
    </section>
  )
}
