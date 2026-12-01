import { useEffect, useRef, useState } from 'react'
import katex from 'katex'
import 'katex/dist/katex.min.css'
import { Pencil, Plus, Star, Trash2 } from 'lucide-react'
import { put, remove, useRows, type Row } from '../db'
import { TopicField } from './Notebook'
import { context, useTask } from './context'
function MathText({ value, latex }: { value: string; latex: boolean }) {
  const el = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!el.current) return
    if (!latex) {
      el.current.textContent = value
      return
    }
    try {
      katex.render(value.slice(0, 5000), el.current, {
        throwOnError: true,
        trust: false,
        strict: 'warn',
        maxExpand: 300,
        maxSize: 12,
        output: 'htmlAndMathml',
      })
    } catch {
      el.current.textContent = value
    }
  }, [value, latex])
  return <div ref={el} className="jt-formula-math" />
}
export default function Formulas() {
  const ctx = context(),
    rows = useRows('formula').filter((r) => !ctx.topicId || r.topicId === ctx.topicId),
    topics = useRows('topic')
  const [fav, setFav] = useState(false)
  const [editing, setEditing] = useState<Record<string, any> | null>(null)
  const task = useTask()
  const list = rows.filter((r) => !fav || r.favorite)
  function start(r?: Row) {
    setEditing(
      r
        ? { ...r }
        : {
            id: crypto.randomUUID(),
            title: '',
            expression: '',
            explanation: '',
            example: '',
            topicId: ctx.topicId,
            latex: false,
            favorite: false,
          },
    )
  }
  const change = (key: string, value: string | boolean) =>
    setEditing((old) => (old ? { ...old, [key]: value } : null))
  return (
    <div className="jt-box">
      <div className="jt-bar">
        <div className="jt-segments">
          <button onClick={() => setFav(false)} aria-pressed={!fav}>
            Todas
          </button>
          <button onClick={() => setFav(true)} aria-pressed={fav}>
            Favoritas
          </button>
        </div>
        <button className="jt-primary" onClick={() => start()} disabled={Boolean(editing)}>
          <Plus size={16} /> Nova fórmula
        </button>
      </div>
      {editing && (
        <form
          className="jt-editor jt-inset"
          onSubmit={(e) => {
            e.preventDefault()
            void task.run(async () => {
              const { id, title, expression, explanation, example, topicId, latex, favorite } = editing
              if (!title.trim() || !expression.trim()) throw new Error('Preencha o título e a fórmula.')
              await put('formula', id, {
                title: title.trim(),
                expression: expression.trim(),
                explanation,
                example,
                topicId,
                latex,
                favorite,
              })
              setEditing(null)
            })
          }}
        >
          <label>
            Título
            <input
              autoFocus
              required
              maxLength={180}
              value={editing.title}
              onChange={(e) => change('title', e.target.value)}
            />
          </label>
          <label>
            Fórmula
            <input
              required
              maxLength={5000}
              value={editing.expression}
              placeholder="A = πr²"
              onChange={(e) => change('expression', e.target.value)}
            />
          </label>
          <label className="jt-check">
            <input
              type="checkbox"
              checked={editing.latex}
              onChange={(e) => change('latex', e.target.checked)}
            />{' '}
            Usar LaTeX
          </label>
          {editing.latex && editing.expression && <MathText value={editing.expression} latex />}
          <label>
            Explicação
            <textarea
              aria-label="Explicação"
              rows={3}
              value={editing.explanation}
              onChange={(e) => change('explanation', e.target.value)}
            />
          </label>
          <label>
            Exemplo (opcional)
            <input value={editing.example} onChange={(e) => change('example', e.target.value)} />
          </label>
          <TopicField
            value={editing.topicId}
            disabled={Boolean(ctx.topicId)}
            onChange={(v) => change('topicId', v)}
          />
          <div className="jt-actions">
            <button className="jt-primary" disabled={task.busy}>
              Salvar fórmula
            </button>
            <button type="button" onClick={() => setEditing(null)}>
              Cancelar
            </button>
          </div>
        </form>
      )}
      {task.error && <p role="alert">{task.error}</p>}
      {!list.length && !editing && (
        <p>
          {fav
            ? 'Marque a estrela de uma fórmula para encontrá-la aqui.'
            : 'Inclua uma fórmula e o exemplo que ajuda você a lembrá-la.'}
        </p>
      )}
      <div className="jt-cardgrid">
        {list.map((r) => (
          <article className="jt-inset" key={r.id}>
            <div className="jt-bar">
              <small>{topics.find((t) => t.id === r.topicId)?.title || 'Geral'}</small>
              <button
                className="jt-icon"
                aria-label={r.favorite ? 'Remover dos favoritos' : 'Favoritar fórmula'}
                aria-pressed={r.favorite}
                onClick={() => void task.run(() => put('formula', r.id, { favorite: !r.favorite }))}
              >
                <Star size={17} fill={r.favorite ? 'currentColor' : 'none'} />
              </button>
            </div>
            <h3>{r.title}</h3>
            <MathText value={r.expression} latex={r.latex} />
            {r.explanation && <p>{r.explanation}</p>}
            {r.example && (
              <p>
                <strong>Exemplo</strong>
                <br />
                {r.example}
              </p>
            )}
            <div className="jt-actions">
              <button disabled={Boolean(editing)} onClick={() => start(r)}>
                <Pencil size={15} /> Editar
              </button>
              <button
                className="jt-icon"
                aria-label={'Excluir ' + r.title}
                onClick={() => {
                  if (confirm('Excluir esta fórmula?')) void task.run(() => remove(r.id))
                }}
              >
                <Trash2 size={16} />
              </button>
            </div>
          </article>
        ))}
      </div>
    </div>
  )
}
