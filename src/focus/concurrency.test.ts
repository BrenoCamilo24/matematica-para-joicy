import 'fake-indexeddb/auto'
import { expect, it } from 'vitest'
import { getRow, getRows, initDB } from '../db'
import { run } from './actions'
import { TIMER_ID, type TimerConfig } from './engine'

it('serializa dois inícios e dois encerramentos simultâneos na transação do IndexedDB', async () => {
  await initDB()
  const config: TimerConfig = { mode: 'pomodoro', focusMinutes: 50, breakMinutes: 10, cycles: 2 }
  const result = await Promise.allSettled(
    ['sess-a', 'sess-b'].map((id) => run({ type: 'start', id, config, topicId: '' })),
  )
  expect(result.filter((r) => r.status === 'fulfilled')).toHaveLength(1)
  const id = getRow(TIMER_ID)!.active.id
  expect(['sess-a', 'sess-b']).toContain(id)
  await Promise.all([run({ type: 'finish', id }), run({ type: 'finish', id })])
  expect(getRow(TIMER_ID)!.active).toBeNull()
  expect(getRows('session').filter((s) => s.id === id)).toHaveLength(1)
})
