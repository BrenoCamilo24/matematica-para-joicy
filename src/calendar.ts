const dayMs = 86_400_000
export function asLocalDate(iso: string) {
  const [year, month, day] = iso.split('-').map(Number)
  return new Date(year, month - 1, day, 12)
}
export function dateAt(start: string, offset = 0) {
  const date = asLocalDate(start)
  date.setDate(date.getDate() + offset)
  return date
}
export function calendarDistance(start: Date, end: Date) {
  const serial = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())
  return Math.round((serial(end) - serial(start)) / dayMs)
}
export function countdown(exam: string, now = new Date()) {
  const days = calendarDistance(now, asLocalDate(exam))
  if (days === 0) return 'Hoje é o dia da prova'
  if (days < 0) return 'Data da prova encerrada'
  return days === 1 ? '1 dia para a prova' : days + ' dias para a prova'
}
export const formatDate = (date: Date, opts: Intl.DateTimeFormatOptions) =>
  date.toLocaleDateString('pt-BR', opts)
export const noAccent = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
export function formattedMinutes(value: number) {
  const m = Math.floor(value)
  if (m < 60) return m + ' min'
  return Math.floor(m / 60) + 'h' + (m % 60 ? ' ' + (m % 60) + 'min' : '')
}
