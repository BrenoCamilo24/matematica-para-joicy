import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointer } from 'react'
import { Download, Eraser, FilePlus2, Pencil, PenTool, Redo2, Trash2, Undo2 } from 'lucide-react'
import { atomic, put, remove, useRows, type Row } from '../db'
import { context, matches, message, useAutosave, useSelection, useTask } from './context'
import { TopicField } from './Notebook'
import {
  applyInkChanges,
  identifyStrokes,
  type InkChange,
  drawPaper,
  inkPoint,
  paintPart,
  SHEET_H,
  SHEET_W,
  type InkTool,
  type Stroke,
} from './ink'

const inks = [
  ['Grafite', '#303f37'],
  ['Floresta', '#38634c'],
  ['Terracota', '#b05238'],
  ['Azul', '#3e6698'],
  ['Violeta', '#865393'],
]
function Sheet({ sheet, onDelete }: { sheet: Row; onDelete: () => void }) {
  const changes = useRef<InkChange[]>([])
  async function persist(patch: Record<string, unknown>) {
    if (!('strokes' in patch)) return put('sketch', sheet.id, patch)
    const pending = changes.current.slice()
    await atomic((rows) => {
      const latest = rows.find((r) => r.id === sheet.id)
      if (!latest) throw new Error('Esta folha já foi excluída.')
      const strokes = applyInkChanges(latest.strokes || [], pending)
      return [{ id: sheet.id, kind: 'sketch', patch: { ...patch, strokes } }]
    })
    changes.current.splice(0, pending.length)
  }
  const { value, edit, status, flush } = useAutosave(sheet, persist)
  const [tool, setTool] = useState<InkTool>('pen'),
    [color, setColor] = useState(inks[0][1]),
    [size, setSize] = useState(3),
    [penOnly, setPenOnly] = useState(false),
    [error, setError] = useState('')
  const [redo, setRedo] = useState<Stroke[]>([])
  const canvas = useRef<HTMLCanvasElement>(null)
  const active = useRef<{ id: number; type: string; stroke: Stroke } | null>(null)
  const strokes = useRef<Stroke[]>(identifyStrokes(value.strokes || []))
  const task = useTask(),
    notes = useRows('note')
  const ctx = context()
  function render() {
    const el = canvas.current
    if (!el || !el.clientWidth) return
    const ratio = Math.min(window.devicePixelRatio || 1, 3)
    const width = Math.round(el.clientWidth * ratio),
      height = Math.round(el.clientHeight * ratio)
    if (el.width !== width || el.height !== height) {
      el.width = width
      el.height = height
    }
    const c = el.getContext('2d')
    if (!c) return
    c.setTransform(width / SHEET_W, 0, 0, height / SHEET_H, 0, 0)
    c.clearRect(0, 0, SHEET_W, SHEET_H)
    for (const s of strokes.current) paintPart(c, s, 0)
    if (active.current) paintPart(c, active.current.stroke, 0)
  }
  useLayoutEffect(() => {
    strokes.current = identifyStrokes(value.strokes || [])
    render()
  }, [value.strokes])
  useEffect(() => {
    const observer = new ResizeObserver(render)
    if (canvas.current) observer.observe(canvas.current)
    return () => observer.disconnect()
  }, [])
  function save(strokesNext: Stroke[]) {
    const previous = new Set(strokes.current.map((s) => s.id!))
    const next = new Set(strokesNext.map((s) => s.id!))
    changes.current.push({
      append: strokesNext.filter((s) => !previous.has(s.id!)),
      remove: [...previous].filter((id) => !next.has(id)),
    })
    strokes.current = strokesNext
    edit({ strokes: strokesNext }, true)
  }
  function record(ev: PointerEvent, stroke: Stroke) {
    const el = canvas.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    stroke.points.push(
      inkPoint(
        ((ev.clientX - rect.left) / rect.width) * SHEET_W,
        ((ev.clientY - rect.top) / rect.height) * SHEET_H,
        ev.pointerType === 'pen' ? ev.pressure : 0.5,
        ev.pointerType === 'pen' ? Math.hypot(ev.tiltX || 0, ev.tiltY || 0) : 0,
      ),
    )
  }
  function start(e: ReactPointer<HTMLCanvasElement>) {
    if (e.button !== 0 || (penOnly && e.pointerType !== 'pen')) return
    if (active.current) {
      if (e.pointerType !== 'pen' || active.current.type === 'pen') return
      active.current = null
      render()
    }
    e.preventDefault()
    e.currentTarget.setPointerCapture(e.pointerId)
    const stroke: Stroke = { id: crypto.randomUUID(), tool, color, size, points: [] }
    active.current = { id: e.pointerId, type: e.pointerType, stroke }
    record(e.nativeEvent, stroke)
    const c = e.currentTarget.getContext('2d')
    if (c) paintPart(c, stroke, 0)
  }
  function move(e: ReactPointer<HTMLCanvasElement>) {
    const live = active.current
    if (!live || live.id !== e.pointerId) return
    const start = live.stroke.points.length
    const samples = e.nativeEvent.getCoalescedEvents?.()
    for (const p of samples?.length ? samples : [e.nativeEvent]) record(p, live.stroke)
    const c = e.currentTarget.getContext('2d')
    if (c) paintPart(c, live.stroke, start)
  }
  function finish(e: ReactPointer<HTMLCanvasElement>) {
    const live = active.current
    if (!live || live.id !== e.pointerId) return
    active.current = null
    setRedo([])
    save([...strokes.current, live.stroke])
  }
  function undo() {
    const last = strokes.current.at(-1)
    if (last) {
      setRedo((r) => [...r, last])
      save(strokes.current.slice(0, -1))
    }
  }
  function redoStroke() {
    const last = redo.at(-1)
    if (last) {
      setRedo(redo.slice(0, -1))
      save([...strokes.current, last])
    }
  }
  async function exportPng() {
    try {
      await flush()
      const paper = document.createElement('canvas'),
        ink = document.createElement('canvas')
      for (const el of [paper, ink]) {
        el.width = SHEET_W * 2
        el.height = SHEET_H * 2
      }
      const p = paper.getContext('2d'),
        c = ink.getContext('2d')
      if (!p || !c) throw new Error('O navegador não conseguiu preparar a imagem.')
      p.scale(2, 2)
      c.scale(2, 2)
      drawPaper(p, value.paper === 'grid')
      for (const s of strokes.current) paintPart(c, s, 0)
      p.drawImage(ink, 0, 0, SHEET_W, SHEET_H)
      const blob = await new Promise<Blob>((resolve, reject) =>
        paper.toBlob((b) => (b ? resolve(b) : reject(new Error('Falha ao criar o PNG.'))), 'image/png'),
      )
      const url = URL.createObjectURL(blob),
        a = document.createElement('a')
      a.href = url
      a.download = (value.title || 'Rascunho').replace(/[^\p{L}\p{N} _-]/gu, '').slice(0, 90) + '.png'
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 60000)
      setError('')
    } catch (e) {
      setError(message(e))
    }
  }
  return (
    <div className="jt-sheet">
      <div className="jt-bar jt-canvasbar">
        <div className="jt-segments" aria-label="Ferramenta de desenho">
          {(
            [
              ['pen', 'Caneta', PenTool],
              ['pencil', 'Lápis', Pencil],
              ['eraser', 'Borracha', Eraser],
            ] as const
          ).map(([key, label, Icon]) => (
            <button
              title={label}
              aria-label={label}
              key={key}
              aria-pressed={tool === key}
              onClick={() => setTool(key)}
            >
              <Icon size={17} />
            </button>
          ))}
        </div>
        <div className="jt-colors" aria-label="Cor do traço">
          {inks.map(([name, v]) => (
            <button
              key={name}
              className="jt-color"
              style={{ '--swatch': v } as React.CSSProperties}
              title={name}
              aria-label={'Cor ' + name}
              aria-pressed={color === v}
              onClick={() => setColor(v)}
            />
          ))}
        </div>
        <label className="jt-thickness">
          Espessura
          <select value={size} onChange={(e) => setSize(+e.target.value)}>
            {[2, 3, 5, 8, 12, 18].map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
        <div className="jt-actions">
          <button
            className="jt-icon"
            disabled={!strokes.current.length}
            aria-label="Desfazer traço"
            onClick={undo}
          >
            <Undo2 size={17} />
          </button>
          <button
            className="jt-icon"
            disabled={!redo.length}
            aria-label="Refazer traço"
            onClick={redoStroke}
          >
            <Redo2 size={17} />
          </button>
        </div>
      </div>
      <canvas
        ref={canvas}
        className={'jt-canvas ' + (value.paper === 'grid' ? 'jt-gridpaper' : '')}
        aria-label="Folha de rascunho. Desenhe com caneta, mouse ou toque."
        onPointerDown={start}
        onPointerMove={move}
        onPointerUp={finish}
        onPointerCancel={finish}
        onLostPointerCapture={finish}
      />
      <div className="jt-bar">
        <label className="jt-check">
          <input type="checkbox" checked={penOnly} onChange={(e) => setPenOnly(e.target.checked)} />{' '}
          Somente caneta
        </label>
        <button onClick={() => void task.run(exportPng)} disabled={task.busy}>
          <Download size={16} /> Exportar PNG
        </button>
      </div>
      <details>
        <summary>Opções da folha</summary>
        <div className="jt-editor jt-inset">
          <div className="jt-two">
            <label>
              Nome da folha
              <input value={value.title} onChange={(e) => edit({ title: e.target.value })} />
            </label>
            <label>
              Papel
              <select value={value.paper} onChange={(e) => edit({ paper: e.target.value }, true)}>
                <option value="grid">Quadriculado</option>
                <option value="plain">Branco</option>
              </select>
            </label>
          </div>
          <TopicField
            value={value.topicId || ''}
            disabled={Boolean(ctx.topicId)}
            onChange={(topicId) => edit({ topicId, questionId: '', attemptId: '', noteId: '' }, true)}
          />
          <label>
            Anotação vinculada
            <select
              disabled={Boolean(ctx.noteId)}
              value={value.noteId || ''}
              onChange={(e) => edit({ noteId: e.target.value }, true)}
            >
              <option value="">Nenhuma</option>
              {notes
                .filter((n) => !value.topicId || n.topicId === value.topicId)
                .map((n) => (
                  <option value={n.id} key={n.id}>
                    {n.title || 'Sem título'}
                  </option>
                ))}
            </select>
          </label>
          <div className="jt-actions">
            <button
              onClick={() => {
                if (confirm('Limpar todos os traços desta folha?')) {
                  setRedo(strokes.current.slice().reverse())
                  save([])
                }
              }}
            >
              Limpar folha
            </button>
            <button
              onClick={() => {
                if (confirm('Excluir esta folha e seus traços?'))
                  void task.run(async () => {
                    await flush()
                    await remove(value.id)
                    onDelete()
                  })
              }}
            >
              <Trash2 size={16} /> Excluir folha
            </button>
          </div>
        </div>
      </details>
      <small role="status">{status || 'Salvo neste dispositivo'}</small>
      {status.includes('novamente') && (
        <button onClick={() => void task.run(flush)}>Tentar salvar</button>
      )}
      {(error || task.error) && <p role="alert">{error || task.error}</p>}
    </div>
  )
}
export default function Sketch() {
  const ctx = context(),
    sheets = useRows('sketch').filter((r) => matches(r) && (!ctx.noteId || ctx.noteId === r.noteId))
  const [id, select] = useSelection('sketch'),
    task = useTask()
  const current = sheets.find((s) => s.id === id) || sheets[0]
  async function add() {
    const newId = crypto.randomUUID()
    await put('sketch', newId, {
      title: 'Folha ' + (sheets.length + 1),
      paper: 'grid',
      ...ctx,
      strokes: [],
    })
    select(newId)
  }
  return (
    <section className="jt-box">
      <div className="jt-bar">
        {sheets.length > 0 ? (
          <label className="jt-sheetselect">
            Folha
            <select value={current?.id || ''} onChange={(e) => select(e.target.value)}>
              {sheets.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.title || 'Sem título'}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <h2>Folhas de rascunho</h2>
        )}
        <button onClick={() => void task.run(add)} disabled={task.busy} className="jt-primary">
          <FilePlus2 size={16} /> Nova folha
        </button>
      </div>
      {current ? (
        <Sheet key={current.id} sheet={current} onDelete={() => select('')} />
      ) : (
        <p>Crie uma folha para desenhar e resolver exercícios à mão.</p>
      )}
      {task.error && <p role="alert">{task.error}</p>}
    </section>
  )
}
