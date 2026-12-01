// @vitest-environment jsdom
import 'fake-indexeddb/auto'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeAll, expect, it } from 'vitest'
import { getRow, getRows, initDB } from '../db'
import { Focus, FloatingTimer } from './Focus'
import { TIMER_ID } from './engine'
beforeAll(initDB)
afterEach(cleanup)
it('inicia, navega para outra seção, pausa na barra, retoma e encerra preservando histórico', async () => {
  location.hash = '/foco'
  const view = render(<Focus />)
  fireEvent.click(screen.getByRole('button', { name: 'Livre' }))
  fireEvent.click(screen.getByRole('button', { name: 'Iniciar sessão' }))
  await screen.findByRole('button', { name: 'Pausar' })
  const id = getRow(TIMER_ID)!.active.id
  view.unmount()
  location.hash = '/jornada'
  const floating = render(<FloatingTimer />)
  fireEvent.click(screen.getByRole('button', { name: 'Pausar cronômetro' }))
  await screen.findByRole('button', { name: 'Retomar cronômetro' })
  floating.unmount()
  location.hash = '/foco'
  render(<Focus />)
  fireEvent.click(screen.getByRole('button', { name: 'Retomar' }))
  await screen.findByRole('button', { name: 'Pausar' })
  fireEvent.click(screen.getByRole('button', { name: 'Finalizar' }))
  await waitFor(() => expect(getRow(TIMER_ID)!.active).toBeNull())
  expect(getRows('session').find((s) => s.id === id)?.session.mode).toBe('free')
  expect(screen.getByRole('button', { name: 'Revisar tempo' })).toBeTruthy()
})
