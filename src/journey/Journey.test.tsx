// @vitest-environment jsdom
import 'fake-indexeddb/auto'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeAll, expect, it } from 'vitest'
import { initDB, put } from '../db'
import { Journey } from './Journey'

beforeAll(async () => {
  await initDB()
  for (const n of [9, 10])
    await put('topic', 'topic-' + String(n).padStart(2, '0'), {
      manualCompletion: { reason: 'Revisado separadamente' },
    })
})
afterEach(cleanup)
it('abre um marco concluído fora da ordem e mantém os dias anteriores pendentes', () => {
  render(<Journey />)
  const wide = screen.getAllByRole('group', {
    name: 'Trilha de montanha com os nove dias de revisão',
  })[0]
  const day5 = within(wide).getByRole('button', { name: /Dia 5,.*concluído, 100%/ })
  fireEvent.keyDown(day5, { key: 'Enter' })
  expect(screen.getByRole('link', { name: 'Estudar dia 5' }).getAttribute('href')).toBe('#/dia/5')
  expect(screen.getByText('Conteúdo 9')).toBeTruthy()
  expect(within(wide).getByRole('button', { name: /Dia 3,.*não iniciado, 0%/ })).toBeTruthy()
})
it('lista somente dificuldades identificadas e apresenta relatório com indicadores acumulados', async () => {
  await put('topic', 'topic-03', { difficulty: 'Difícil', review: true })
  render(<Journey />)
  fireEvent.click(screen.getByRole('button', { name: 'Revisar minhas dificuldades' }))
  expect(screen.getByRole('link', { name: /Conteúdo 3.*Difícil/ }).getAttribute('href')).toBe(
    '#/dia/2?topic=topic-03',
  )
  fireEvent.click(screen.getByRole('button', { name: 'Ver relatório' }))
  expect(screen.getByRole('heading', { name: 'Relatório de preparação' })).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Imprimir ou salvar PDF' })).toBeTruthy()
})
