export const slots = ['theory', 'questions', 'answers'] as const
export type Slot = (typeof slots)[number]
export const slotLabels: Record<Slot, string> = {
  theory: 'Teoria',
  questions: 'Questões',
  answers: 'Gabarito',
}
export function documentId(topicId: string, slot: Slot) {
  return `doc:${topicId}:${slot}`
}
export function isSlot(value: unknown): value is Slot {
  return slots.includes(value as Slot)
}
export function safeUrl(value: unknown): string | null {
  if (typeof value !== 'string' || !value.trim() || value.length > 8192) return null
  try {
    const parsed = new URL(value.trim())
    if (
      !['http:', 'https:'].includes(parsed.protocol) ||
      !parsed.hostname ||
      parsed.username ||
      parsed.password
    )
      return null
    return parsed.href
  } catch {
    return null
  }
}
export const maxBytes = 128 * 1024 * 1024
export function validateSize(size: number) {
  if (!Number.isSafeInteger(size) || size < 8) throw new Error('O arquivo está vazio ou incompleto.')
  if (size > maxBytes)
    throw new Error('O limite por PDF é 128 MiB. Importe uma parte menor do material.')
}
export function checkHeader(bytes: Uint8Array) {
  const header = new TextDecoder('latin1').decode(bytes.subarray(0, 1024))
  if (!/%PDF-\d\.\d/.test(header)) throw new Error('Este arquivo não contém a assinatura de um PDF.')
}
export async function sha256(buffer: ArrayBuffer) {
  const digest = await crypto.subtle.digest('SHA-256', buffer)
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')
}
export function readableSize(bytes: number) {
  return bytes >= 1048576
    ? `${(bytes / 1048576).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} MB`
    : `${Math.ceil(bytes / 1024)} KB`
}
export function allowedScale(value: unknown) {
  if (value === 'page-fit' || value === 'page-width') return value
  const number = Number(value)
  return Number.isFinite(number) && number >= 0.1 && number <= 10 ? String(number) : 'page-width'
}
export function safePage(value: unknown, count: number) {
  return Math.min(count, Math.max(1, Math.trunc(Number(value) || 1)))
}
