import { expect, it } from 'vitest'
import { asLocalDate, calendarDistance, countdown, dateAt } from './calendar'
it('usa dias de calendário e trata a prova e seu encerramento', () => {
  expect(countdown('2026-12-10', new Date(2026, 11, 1, 23, 59))).toBe('9 dias para a prova')
  expect(countdown('2026-12-10', new Date(2026, 11, 10, 0, 0))).toContain('Hoje')
  expect(countdown('2026-12-10', new Date(2026, 11, 11))).toContain('encerrada')
  expect(calendarDistance(asLocalDate('2026-12-30'), dateAt('2026-12-30', 8))).toBe(8)
})
