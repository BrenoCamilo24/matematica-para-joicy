// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { put } from '../db'
import { useAutosave } from './context'
import { holdUpdate, usePWA, withCriticalOperation } from '../pwa'
vi.mock('../db', () => ({ put: vi.fn(), getRow: vi.fn() }))
const note = { id: 'n1', kind: 'note', title: 'Título', body: '' }
beforeEach(() => {
  vi.mocked(put).mockReset()
  vi.useFakeTimers()
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})
it('sinaliza salvamento somente após o término da gravação', async () => {
  let complete = () => {}
  vi.mocked(put).mockImplementationOnce(
    () =>
      new Promise<void>((resolve) => {
        complete = resolve
      }),
  )
  const pwa = renderHook(usePWA)
  const { result } = renderHook(() => useAutosave(note))
  act(() => result.current.edit({ body: 'Texto' }))
  expect(pwa.result.current.busy).toBe(true)
  expect(put).not.toHaveBeenCalled()
  await act(async () => {
    await vi.advanceTimersByTimeAsync(350)
  })
  expect(result.current.status).toBe('Salvando…')
  expect(pwa.result.current.busy).toBe(true)
  await act(async () => {
    complete()
    await result.current.flush()
  })
  expect(result.current.status).toBe('Salvo neste dispositivo')
  expect(pwa.result.current.busy).toBe(false)
})
it('preserva os campos pendentes ao tentar novamente após falha', async () => {
  vi.mocked(put).mockRejectedValueOnce(new Error('Armazenamento cheio')).mockResolvedValue(undefined)
  const { result } = renderHook(() => useAutosave(note))
  const pwa = renderHook(usePWA)
  act(() => result.current.edit({ body: 'Versão inicial' }))
  await act(async () => {
    await vi.advanceTimersByTimeAsync(500)
  })
  expect(result.current.status).toContain('Armazenamento cheio')
  expect(pwa.result.current.busy).toBe(true)
  act(() => result.current.edit({ title: 'Revisão', body: 'Texto revisado' }))
  await act(async () => {
    await result.current.flush()
  })
  expect(put).toHaveBeenLastCalledWith('note', 'n1', { title: 'Revisão', body: 'Texto revisado' })
  expect(pwa.result.current.busy).toBe(false)
  expect(result.current.status).toBe('Salvo neste dispositivo')
})
it('grava a edição ao sair do editor antes do debounce', async () => {
  vi.mocked(put).mockResolvedValue(undefined)
  const { result, unmount } = renderHook(() => useAutosave(note))
  act(() => result.current.edit({ body: 'Nota final' }))
  unmount()
  await vi.advanceTimersByTimeAsync(1)
  expect(put).toHaveBeenCalledWith('note', 'n1', { body: 'Nota final' })
})


it('aguarda a edição mais nova durante uma gravação já iniciada', async () => {
  const pwa = renderHook(usePWA)
  const { result } = renderHook(() => useAutosave(note))
  let finishFirst = () => {}
  vi.mocked(put)
    .mockImplementationOnce(() => new Promise<void>((resolve) => { finishFirst = resolve }))
    .mockResolvedValue(undefined)
  act(() => result.current.edit({ body: 'Primeira' }, true))
  await act(async () => { await vi.advanceTimersByTimeAsync(0) })
  act(() => result.current.edit({ body: 'Última' }))
  await act(async () => { finishFirst(); await vi.advanceTimersByTimeAsync(1) })
  expect(pwa.result.current.busy).toBe(true)
  expect(put).toHaveBeenCalledTimes(1)
  await act(async () => { await vi.advanceTimersByTimeAsync(320) })
  expect(put).toHaveBeenLastCalledWith('note', 'n1', { body: 'Última' })
  expect(pwa.result.current.busy).toBe(false)
})

it('protege e recupera a edição quando o flush de saída falha', async () => {
  const pwa = renderHook(usePWA)
  const oldEditor = renderHook(() => useAutosave(note))
  vi.mocked(put).mockRejectedValue(new Error('Espaço insuficiente'))
  act(() => oldEditor.result.current.edit({ body: 'Recuperar esta nota' }))
  oldEditor.unmount()
  await act(async () => { await vi.advanceTimersByTimeAsync(1) })
  expect(pwa.result.current.busy).toBe(true)
  const reopened = renderHook(() => useAutosave(note))
  await act(async () => { await vi.advanceTimersByTimeAsync(1) })
  expect(reopened.result.current.value.body).toBe('Recuperar esta nota')
  expect(reopened.result.current.status).toContain('Tente salvar novamente')
  vi.mocked(put).mockResolvedValue(undefined)
  await act(async () => { await reopened.result.current.flush() })
  expect(put).toHaveBeenLastCalledWith('note', 'n1', { body: 'Recuperar esta nota' })
  expect(pwa.result.current.busy).toBe(false)
})

it('libera cada bloqueio uma única vez enquanto outra operação está ativa', async () => {
  const pwa = renderHook(usePWA)
  let release = () => {}
  let finish = () => {}
  let transaction: Promise<void>
  act(() => {
    release = holdUpdate()
    transaction = withCriticalOperation(() => new Promise<void>((resolve) => { finish = resolve }))
    release()
    release()
  })
  expect(pwa.result.current.busy).toBe(true)
  await act(async () => { finish(); await transaction })
  expect(pwa.result.current.busy).toBe(false)
})
