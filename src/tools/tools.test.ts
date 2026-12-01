import { describe, expect, it } from 'vitest'
import { evaluate, formatNumber } from './math'
import { applyInkChanges, identifyStrokes, inkPoint, type Stroke } from './ink'
import { studyOrder } from './review'
describe('calculadora', () => {
  it.each([
    ['2+3×4', 14],
    ['(2+3)×4', 20],
    ['-2^2', -4],
    ['2^-2', 0.25],
    ['2^3^2', 512],
    ['15%×80', 12],
    ['1,4e3÷10', 140],
    ['2(1+3)', 8],
    ['2π', 2 * Math.PI],
    ['e^0', 1],
    ['√9', 3],
    ['raiz(3;-27)', -3],
    ['log(10)+ln(e)', 2],
    ['cos(60)+sen(30)', 1],
    ['tg(45)', 1],
  ] as [string, number][])('calcula %s', (input, n) => expect(evaluate(input)).toBeCloseTo(n, 10))
  it('usa radianos', () => expect(evaluate('sen(π/2)', 'rad')).toBeCloseTo(1))
  it.each([
    '',
    '1/0',
    '()',
    '2+',
    'sen(3',
    '3 4',
    'raiz(0;8)',
    'ln(-1)',
    'tan(90)',
    '1E999',
    'alert(1)',
    '2**3',
    '1+[]',
    'Math.cos(0)',
    '3;5',
    '1'.repeat(510),
  ])('trata entrada inválida %s', (s) => expect(() => evaluate(s)).toThrow())
  it('usa vírgula decimal no resultado', () => expect(formatNumber(0.1 + 0.2)).toBe('0,3'))
})
describe('rascunhos', () => {
  it('limita coordenadas e pressão à folha', () =>
    expect(inkPoint(-10, 750, 1.3, 97)).toEqual([0, 740, 1, 90]))
  it('registra valores finitos e pressão básica para mouse', () =>
    expect(inkPoint(NaN, 45, 0, 0)).toEqual([0, 45, 0.5, 0]))
})
describe('revisão de flashcards', () => {
  const cards = [
    { id: 'a', difficulty: 'Fácil' },
    { id: 'b', difficulty: 'Difícil' },
    { id: 'c', difficulty: 'Média' },
  ]
  const reviews = [
    { cardId: 'a', at: 20, remembered: false },
    { cardId: 'b', at: 10, remembered: false },
    { cardId: 'b', at: 21, remembered: true },
  ]
  it('prioriza falha mais recente e dificuldade', () =>
    expect(studyOrder(cards, reviews, true)).toEqual(['a', 'b', 'c']))
  it('inclui a coleção inteira na ordem original', () =>
    expect(studyOrder(cards, reviews, false)).toEqual(['a', 'b', 'c']))
})

describe('edições simultâneas da folha', () => {
  const sample: Stroke = { tool: 'pen', color: '#000', size: 3, points: [[20, 30, 0.5]] }
  const original = identifyStrokes([sample])
  const mine = { ...sample, id: 'mine' }
  const other = { ...sample, id: 'other' }
  it('preserva um traço de outra aba e deduplica uma retentativa', () => {
    const pending = { remove: [], append: [mine] }
    const result = applyInkChanges([...original, other], [pending, pending])
    expect(result.map((s) => s.id)).toEqual(['legacy-0', 'other', 'mine'])
  })
  it('desfazer remove apenas os traços selecionados', () => {
    const result = applyInkChanges([...original, mine, other], [{ remove: ['mine'], append: [] }])
    expect(result.map((s) => s.id)).toEqual(['legacy-0', 'other'])
  })
})
