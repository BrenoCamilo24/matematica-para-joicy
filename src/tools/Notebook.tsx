import { BookOpen, Check, FilePenLine, PencilLine, Plus, Trash2 } from 'lucide-react'
import { put, remove, useRows, type Row } from '../db'
import { context, matches, toolHref, useAutosave, useSelection, useTask } from './context'

export function TopicField({
  value,
  onChange,
  disabled = false,
}: {
  value: string
  onChange: (id: string) => void
  disabled?: boolean
}) {
  const topics = useRows('topic')
    .slice()
    .sort((a, b) => a.day - b.day || a.order - b.order)
  return (
    <label>
      Conteúdo
      <select disabled={disabled} value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">Geral</option>
        {topics.map((t) => (
          <option key={t.id} value={t.id}>
            Dia {t.day} · {t.title}
          </option>
        ))}
      </select>
    </label>
  )
}
const categories = [
  'Anotação geral',
  'Dúvida',
  'Conceito importante',
  'Fórmula',
  'Observação sobre questão',
]
function NoteEditor({ row, onDelete }: { row: Row; onDelete: () => void }) {
  const { value, edit, flush, status } = useAutosave(row)
  const task = useTask()
  const ctx = {
    ...context(),
    topicId: value.topicId || '',
    questionId: value.questionId || '',
    attemptId: value.attemptId || '',
    noteId: row.id,
  }
  return (
    <section className="jt-box jt-editor">
      <div className="jt-bar">
        <h2>
          <FilePenLine /> Editar anotação
        </h2>
        <button
          className="jt-icon"
          aria-label="Excluir anotação"
          disabled={task.busy}
          onClick={() => {
            if (confirm('Excluir esta anotação? Os rascunhos serão preservados.'))
              void task.run(async () => {
                await flush()
                await remove(row.id)
                onDelete()
              })
          }}
        >
          <Trash2 size={17} />
        </button>
      </div>
      <label>
        Título
        <input value={value.title} maxLength={180} onChange={(e) => edit({ title: e.target.value })} />
      </label>
      <div className="jt-two">
        <TopicField
          value={value.topicId}
          disabled={Boolean(context().topicId)}
          onChange={(topicId) => edit({ topicId, questionId: '', attemptId: '' }, true)}
        />
        <label>
          Categoria
          <select value={value.category} onChange={(e) => edit({ category: e.target.value }, true)}>
            {categories.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
      </div>
      <div className="jt-field">
        <label htmlFor="jt-note-body">Texto</label>
        <textarea
          id="jt-note-body"
          aria-label="Texto"
          rows={9}
          value={value.body}
          onChange={(e) => edit({ body: e.target.value })}
          onBlur={() => void flush().catch(() => {})}
          placeholder="Registre seu raciocínio, uma dúvida ou um conceito para retomar."
        />
      </div>
      <div className="jt-bar">
        <a className="jt-btn" href={toolHref('sketch', ctx)}>
          <PencilLine size={16} /> Rascunho vinculado
        </a>
        <small role="status">{status || 'Salvo neste dispositivo'}</small>
      </div>
      {status.includes('novamente') && (
        <button onClick={() => void task.run(flush)}>
          <Check size={16} /> Tentar salvar
        </button>
      )}
      {task.error && <p role="alert">{task.error}</p>}
    </section>
  )
}
export default function Notebook() {
  const notes = useRows('note')
    .filter((r) => matches(r))
    .sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')))
  const [selected, select] = useSelection('note')
  const task = useTask()
  const current = notes.find((r) => r.id === selected) || notes[0]
  async function create() {
    const ctx = context(),
      id = crypto.randomUUID()
    await put('note', id, {
      title: 'Nova anotação',
      body: '',
      category: ctx.questionId ? categories[4] : categories[0],
      topicId: ctx.topicId,
      questionId: ctx.questionId,
      attemptId: ctx.attemptId,
    })
    select(id)
  }
  return (
    <div className="jt-split jt-library">
      <section className="jt-box">
        <div className="jt-bar">
          <h2>
            <BookOpen /> Anotações
          </h2>
          <button onClick={() => void task.run(create)} disabled={task.busy}>
            <Plus size={16} /> Nova
          </button>
        </div>
        {task.error && <p role="alert">{task.error}</p>}
        {notes.length ? (
          <ul className="jt-list">
            {notes.map((n) => (
              <li key={n.id}>
                <button aria-pressed={n.id === current?.id} onClick={() => select(n.id)}>
                  <small>{n.category}</small>
                  <strong>{n.title.trim() || 'Sem título'}</strong>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p>Crie uma anotação para guardar suas ideias.</p>
        )}
      </section>
      {current && <NoteEditor key={current.id} row={current} onDelete={() => select('')} />}
    </div>
  )
}
