import { useRef, useState } from 'react'
import { Delete, History, Trash2 } from 'lucide-react'
import { batch, put, useRows } from '../db'
import { evaluate, formatNumber, type Angle } from './math'
import { message, useTask } from './context'

const keys = [
  'sen(',
  'cos(',
  'tan(',
  'log(',
  'ln(',
  '√(',
  '(',
  ')',
  '^',
  '%',
  '7',
  '8',
  '9',
  '÷',
  'π',
  '4',
  '5',
  '6',
  '×',
  'e',
  '1',
  '2',
  '3',
  '−',
  'raiz(',
  '0',
  ',',
  'E',
  '+',
  '=',
]
export default function Calculator() {
  const [input, setInput] = useState('')
  const [result, setResult] = useState('')
  const [error, setError] = useState('')
  const [mode, setMode] = useState<Angle>('deg')
  const [historyLimit, setHistoryLimit] = useState(20)
  const ref = useRef<HTMLInputElement>(null)
  const history = useRows('calculation')
    .slice()
    .sort((a, b) => b.at - a.at)
  const task = useTask()
  function insert(key: string) {
    const from = ref.current?.selectionStart ?? input.length
    const to = ref.current?.selectionEnd ?? from
    const start = key === 'del' && from === to ? Math.max(0, from - 1) : from
    const str = key === 'del' ? '' : key
    setInput(input.slice(0, start) + str + input.slice(to))
    setResult('')
    setError('')
    requestAnimationFrame(() => {
      ref.current?.setSelectionRange(start + str.length, start + str.length)
    })
  }
  async function calculate() {
    try {
      const n = evaluate(input, mode)
      setError('')
      setResult(formatNumber(n))
      await put('calculation', crypto.randomUUID(), {
        expression: input,
        mode,
        result: n,
        at: Date.now(),
      })
    } catch (e) {
      setError(message(e))
    }
  }
  return (
    <div className="jt-split">
      <section className="jt-box jt-calc" aria-label="Calculadora científica">
        <div className="jt-bar">
          <strong>Calculadora científica</strong>
          <div className="jt-segments" aria-label="Unidade de ângulo">
            {(['deg', 'rad'] as Angle[]).map((v) => (
              <button key={v} aria-pressed={v === mode} onClick={() => setMode(v)}>
                {v === 'deg' ? 'Graus' : 'Rad'}
              </button>
            ))}
          </div>
        </div>
        <form
          className="jt-display"
          onSubmit={(e) => {
            e.preventDefault()
            void task.run(calculate)
          }}
        >
          <label htmlFor="jt-expression">Expressão</label>
          <input
            id="jt-expression"
            ref={ref}
            value={input}
            maxLength={500}
            spellCheck={false}
            autoComplete="off"
            placeholder="0"
            onChange={(e) => {
              setInput(e.target.value)
              setResult('')
              setError('')
            }}
          />
          <output aria-live="polite">{result ? '= ' + result : ' '}</output>
        </form>
        {error && (
          <p role="alert" className="jt-alert">
            {error}
          </p>
        )}
        <div className="jt-keys">
          {keys.map((k) => (
            <button
              key={k}
              className={k === '=' ? 'jt-primary' : /^\d$|^,$/.test(k) ? '' : 'jt-function'}
              onClick={() => (k === '=' ? void task.run(calculate) : insert(k))}
            >
              {k.replace('(', k === '(' ? '(' : '')}
            </button>
          ))}
        </div>
        <div className="jt-actions">
          <button
            onClick={() => {
              setInput('')
              setResult('')
              setError('')
            }}
          >
            Limpar expressão
          </button>
          <button aria-label="Apagar caractere" onClick={() => insert('del')}>
            <Delete size={18} />
          </button>
        </div>
        <details>
          <summary>Sintaxe e exemplos</summary>
          <p>
            Use vírgula ou ponto decimal. Escreva 2E3 para 2 × 10³, log(100) para logaritmo decimal e
            raiz(3;27) para a raiz cúbica. A porcentagem divide por 100. Para calcular 15% de 80, digite
            80 × 15%.
          </p>
        </details>
      </section>
      <section className="jt-box">
        <div className="jt-bar">
          <h2>
            <History /> Histórico
          </h2>
          {history.length > 0 && (
            <button
              className="jt-icon"
              aria-label="Limpar histórico de cálculos"
              onClick={() => {
                if (confirm('Excluir todo o histórico de cálculos?'))
                  void task.run(() =>
                    batch(history.map((r) => ({ kind: r.kind, id: r.id, patch: { deleted: true } }))),
                  )
              }}
            >
              <Trash2 size={17} />
            </button>
          )}
        </div>
        {task.error && <p role="alert">{task.error}</p>}
        {history.length === 0 ? (
          <p>Os cálculos que você fizer aparecerão aqui.</p>
        ) : (
          <ul className="jt-list">
            {history.slice(0, historyLimit).map((r) => (
              <li key={r.id}>
                <button
                  onClick={() => {
                    setInput(r.expression)
                    setMode(r.mode)
                    setResult(formatNumber(r.result))
                    setError('')
                  }}
                >
                  <small>{r.mode === 'deg' ? 'Graus' : 'Radianos'}</small>
                  <span>
                    {r.expression} = {formatNumber(r.result)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {historyLimit < history.length && (
          <button onClick={() => setHistoryLimit((n) => n + 20)}>Mostrar mais cálculos</button>
        )}
      </section>
    </div>
  )
}
