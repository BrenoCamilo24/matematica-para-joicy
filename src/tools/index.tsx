import { lazy, Suspense } from 'react'
import {
  BookMarked,
  Calculator as CalculatorIcon,
  ChevronLeft,
  Layers3,
  NotebookPen,
  PencilRuler,
  SquareFunction,
} from 'lucide-react'
import { getRow, useRows } from '../db'
import { context, toolHref } from './context'
import './tools.css'
const Calculator = lazy(() => import('./Calculator'))
const Sketch = lazy(() => import('./Sketch'))
const Notebook = lazy(() => import('./Notebook'))
const Formulas = lazy(() => import('./Formulas'))
const Flashcards = lazy(() => import('./Flashcards'))
const entries = [
  {
    id: 'calculator',
    title: 'Calculadora',
    description: 'Funções científicas e histórico de cálculos.',
    Icon: CalculatorIcon,
    View: Calculator,
  },
  {
    id: 'sketch',
    title: 'Rascunho',
    description: 'Folhas para desenhar e resolver à mão.',
    Icon: PencilRuler,
    View: Sketch,
  },
  {
    id: 'notes',
    title: 'Anotações',
    description: 'Ideias, dúvidas e observações sobre questões.',
    Icon: NotebookPen,
    View: Notebook,
  },
  {
    id: 'formulas',
    title: 'Caderno de fórmulas',
    description: 'Fórmulas, exemplos e expressões favoritas.',
    Icon: SquareFunction,
    View: Formulas,
  },
  {
    id: 'flashcards',
    title: 'Flashcards',
    description: 'Cartões para praticar de memória.',
    Icon: Layers3,
    View: Flashcards,
  },
]
export function Tools({ tool = '' }: { tool: string }) {
  const settings = useRows('settings').find((r) => r.id === 'settings'),
    ctx = context(),
    topic = useRows('topic').find((r) => r.id === ctx.topicId)
  const examBlocked = Boolean(settings?.examMode && !settings?.examCalculator)
  const visible = entries.filter((e) => e.id !== 'calculator' || !examBlocked)
  const entry = visible.find((e) => e.id === tool)
  const question = ctx.questionId ? getRow(ctx.questionId) : null
  const dayQuery = new URLSearchParams()
  if (topic) dayQuery.set('topic', topic.id)
  if (question && !question.archived && question.topicId === topic?.id)
    dayQuery.set('question', question.id)
  const dayLink = topic ? '#/dia/' + topic.day + '?' + dayQuery : '#/revisao'
  return (
    <div
      className="jt"
      key={ctx.topicId + '|' + ctx.questionId + '|' + ctx.attemptId + '|' + ctx.noteId}
    >
      <a className="jt-back" href={tool ? toolHref('') : dayLink}>
        <ChevronLeft size={16} />
        {tool ? 'Ferramentas' : topic ? 'Voltar ao dia ' + topic.day : 'Revisão'}
      </a>
      <header className="jt-heading">
        <h1>{entry?.title || 'Ferramentas de estudo'}</h1>
        {topic && (
          <a className="jt-context" href={dayLink}>
            <BookMarked size={16} /> {topic.title}
            {question ? ' · Questão ' + question.number : ''}
          </a>
        )}
      </header>
      {tool === 'calculator' && examBlocked && (
        <p role="status">A calculadora está desativada durante esta prova.</p>
      )}
      {entry ? (
        <Suspense fallback={<p role="status">Abrindo ferramenta…</p>}>
          <entry.View />
        </Suspense>
      ) : (
        <div className="jt-hub">
          {visible.map(({ id, title, description, Icon }) => (
            <a href={toolHref(id)} key={id}>
              <div className="jt-badge">
                <Icon size={23} />
              </div>
              <span>
                <strong>{title}</strong>
                <small>{description}</small>
              </span>
            </a>
          ))}
        </div>
      )}
      {entry && (
        <nav className="jt-other" aria-label="Outras ferramentas">
          {visible
            .filter((e) => e.id !== tool)
            .map(({ id, title, Icon }) => (
              <a href={toolHref(id)} key={id}>
                <Icon size={15} />
                {title}
              </a>
            ))}
        </nav>
      )}
    </div>
  )
}
export default Tools
