import { topicIds, type Row } from '../db'
import { z } from 'zod'

export const categories = {
  plan: 'Planejamento',
  profile: 'Preferências',
  questions: 'Questões e tentativas',
  focus: 'Sessões de foco',
  tools: 'Cadernos e ferramentas',
  materials: 'Materiais e leitura',
  history: 'Transferências',
}
export type Category = keyof typeof categories
export const kindCategory: Record<string, Category> = {
  topic: 'plan',
  settings: 'profile',
  question: 'questions',
  attempt: 'questions',
  completion: 'questions',
  timer: 'focus',
  session: 'focus',
  note: 'tools',
  formula: 'tools',
  flashcard: 'tools',
  flashcardReview: 'tools',
  sketch: 'tools',
  calculation: 'tools',
  asset: 'materials',
  document: 'materials',
  reading: 'materials',
  transfer: 'history',
}
export const modes = {
  full: 'Backup completo',
  quick: 'Transferência rápida',
  materials: 'Somente materiais',
  custom: 'Personalizada',
}
export type Mode = keyof typeof modes
export const MAX = 160 * 1024 * 1024
export const MAX_JSON = 24 * 1024 * 1024
export const MAX_FILES = 512
export const idSchema = z
  .string()
  .regex(/^[A-Za-z0-9_:.-]{1,220}$/)
  .refine((s) => !['__proto__', 'constructor', 'prototype'].includes(s))
const sha = z.string().regex(/^[a-f0-9]{64}$/)
const text = z.string().max(400000)
const finite = z.number().finite()
const instant = z.string().refine((s) => s.length <= 40 && Number.isFinite(Date.parse(s)))
const ms = z.number().int().min(0).max(8640000000000000)
const calendar = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine(
    (s) =>
      !Number.isNaN(Date.parse(s + 'T12:00:00Z')) &&
      new Date(s + 'T12:00:00Z').toISOString().slice(0, 10) === s,
  )
const stamp = z.record(idSchema, z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER))
export const pathSchema = z.string().regex(/^(data\/rows\.json|assets\/pdfs\/[0-9a-f]{64}\.pdf)$/)
export const manifestSchema = z.object({
  format: z.literal('matematica-para-joicy'),
  version: z.literal(1),
  appVersion: z.string().max(30),
  exportedAt: instant,
  device: z.object({ id: idSchema, name: z.string().min(1).max(80) }),
  packageId: idSchema,
  mode: z.enum(['full', 'quick', 'materials', 'custom']),
  categories: z
    .array(z.enum(['plan', 'profile', 'questions', 'focus', 'tools', 'materials', 'history']))
    .max(7),
  inventory: z
    .array(z.object({ path: pathSchema, bytes: z.number().int().min(0).max(MAX), sha256: sha }))
    .min(1)
    .max(MAX_FILES - 1),
})
export type Manifest = z.infer<typeof manifestSchema>
const common = z.object({
  id: idSchema,
  kind: z.string().refine((s) => Object.hasOwn(kindCategory, s)),
  rev: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER),
  origin: idSchema,
  createdAt: instant,
  updatedAt: instant,
  deleted: z.boolean(),
  __clock: z.record(z.string().max(80), stamp),
})
const link = z
  .string()
  .max(8192)
  .refine((s) => {
    try {
      const u = new URL(s)
      return ['http:', 'https:'].includes(u.protocol) && !u.username && !u.password
    } catch {
      return false
    }
  })
const optionalId = z.union([idSchema, z.literal(''), z.null()]).optional()
const span = z
  .object({
    start: ms,
    end: ms.nullable(),
    cycle: z.number().int().positive(),
    type: z.enum(['focus', 'rest']),
  })
  .refine((s) => s.end === null || s.end >= s.start)
const config = z.object({
  mode: z.enum(['free', 'custom', 'pomodoro']),
  focusMinutes: finite,
  breakMinutes: finite,
  cycles: z.number().int().min(1).max(20),
})
const session = z
  .object({
    id: idSchema,
    mode: z.enum(['free', 'custom', 'pomodoro']),
    config,
    topicId: optionalId,
    startedAt: ms,
    updatedAt: ms,
    spans: z.array(span).max(30000),
    pausedAt: ms.nullable(),
    pauses: z.array(z.object({ start: ms, end: ms.nullable() })).max(30000),
    clockIssue: z.boolean(),
  })
  .refine(
    (s) =>
      s.updatedAt >= s.startedAt &&
      (!s.topicId || topicIds.includes(s.topicId)) &&
      s.spans.every(
        (p, i) =>
          p.start >= s.startedAt &&
          (i === 0 || (s.spans[i - 1].end ?? Infinity) <= p.start) &&
          (p.end !== null || (s.mode === 'free' && i === s.spans.length - 1)),
      ),
  )
const shapes: Record<string, z.ZodTypeAny> = {
  topic: z.object({
    id: z.enum(topicIds as [string, ...string[]]),
    title: text.min(1),
    day: z.number().int().min(1).max(9),
    order: z.number().int(),
    theory: z.boolean().optional(),
    favorite: z.boolean().optional(),
    questionCount: z.number().int().min(0).max(1000).optional(),
    manualCompletion: z.object({ reason: text, at: instant.optional() }).nullable().optional(),
    questionVersion: idSchema.optional(), selectedQuestion: optionalId, expanded: z.boolean().optional(),
    review: z.boolean().optional(),
    difficulty: text.optional(),
  }),
  settings: z.object({
    id: z.literal('settings'),
    studentName: text.optional(),
    address: text.optional(),
    subtitle: text.optional(),
    theme: z.enum(['auto', 'dark', 'light']).optional(),
    startDate: calendar.optional(),
    examDate: calendar.optional(),
    dailyGoal: finite.positive().optional(),
    focusMinutes: finite.positive().optional(),
    breakMinutes: finite.nonnegative().optional(),
    textSize: finite.min(100).max(135).optional(),
    motivationText: text.optional(),
    reducedMotion: z.boolean().optional(),
    introSeen: z.boolean().optional(),
    motivation: z.boolean().optional(),
    examMode: z.boolean().optional(),
    examId: optionalId,
    lastExam: optionalId,
    examCalculator: z.boolean().optional(),
    resume: z
      .string()
      .regex(/^\/?[a-zA-Z0-9/_.#?%=&:-]*$/)
      .max(300)
      .optional(),
  }),
  question: z.object({
    topicId: idSchema,
    version: idSchema,
    number: z.number().int().min(1).max(1000),
    page: z.number().int().min(1).max(100000).nullish(),
    archived: z.boolean(),
    doubt: z.boolean(),
  }),
  completion: z.object({
    topicId: idSchema,
    at: instant,
    version: idSchema,
    completed: z.boolean(),
    method: z.enum(['manual', 'automatic']),
    reason: text,
  }),
  attempt: z.object({
    topicId: idSchema,
    version: idSchema,
    questionId: idSchema,
    sketchId: optionalId,
    examId: optionalId,
    sequence: z.number().int().positive(),
    resolved: z.boolean(),
    doubt: z.boolean(),
    result: z.enum(['correct', 'wrong', 'pending']),
    at: instant,
    note: text.optional(),
  }),
  document: z.object({
    topicId: idSchema,
    slot: z.enum(['theory', 'questions', 'answers']),
    title: text,
    assetId: z
      .string()
      .regex(/^asset:[a-f0-9]{64}$/)
      .nullish(),
    url: link.nullish(), sourceHash: sha.nullish(), pageCount: z.number().int().positive().nullish(),
    versionId: idSchema,
  }),
  reading: z.object({
    topicId: idSchema,
    documentId: idSchema,
    versionId: idSchema,
    page: z.number().int().positive(),
    scale: z.union([text, finite]), left: finite.optional(), top: finite.optional(),
  }),
  asset: z.object({ hash: sha, size: z.number().int().positive().max(MAX) }),
  timer: z.object({
    id: z.literal('timer-active'),
    active: session.refine((s) => s.spans.length > 0).nullable(),
  }),
  session: z
    .object({
      session,
      startedAt: ms,
      endedAt: ms,
      originalSpans: z
        .array(span)
        .max(30000)
        .refine((spans) => spans.every((s) => s.end !== null))
        .optional(),
    })
    .refine((r) => r.startedAt <= r.endedAt && r.session.spans.every((s) => s.end !== null)),
  note: z.object({ title: text, body: text, category: text.optional() }),
  formula: z.object({
    title: text,
    expression: text,
    explanation: text,
    example: text.optional(),
    latex: z.boolean(),
    favorite: z.boolean(),
  }),
  flashcard: z.object({ front: text, back: text, difficulty: text }),
  flashcardReview: z.object({ cardId: idSchema, remembered: z.boolean(), at: ms }),
  sketch: z.object({
    title: text,
    paper: z.enum(['plain', 'grid']),
    strokes: z
      .array(
        z.object({
          id: idSchema.optional(),
          tool: z.enum(['pen', 'pencil', 'eraser']),
          size: finite.positive(),
          color: z.string().max(50),
          points: z.array(z.array(finite).min(2).max(5)).max(100000),
        }),
      )
      .max(100000),
  }),
  calculation: z.object({ expression: text, mode: z.enum(['deg', 'rad']), result: finite, at: ms }),
  transfer: z.object({
    assets: z.array(idSchema).max(MAX_FILES).optional(),
    device: text.optional(),
    result: text.optional(),
    direction: z.enum(['export', 'import']),
    at: instant,
    fileName: text,
    mode: z.enum(['full', 'quick', 'materials', 'custom']),
    count: finite,
    bytes: finite,
  }),
}

export function safeJSON(bytes: Uint8Array): unknown {
  let raw: unknown
  try { raw = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)) }
  catch { throw Error('O arquivo contém dados JSON ilegíveis.') }
  let nodes = 0
  function visit(v: unknown, depth: number) {
    if (depth > 35 || ++nodes > 2500000) throw Error('O arquivo contém dados excessivamente complexos.')
    if (!v || typeof v !== 'object') return
    for (const [key, child] of Object.entries(v)) {
      if (['__proto__', 'constructor', 'prototype'].includes(key))
        throw Error('Chave de dados inválida.')
      visit(child, depth + 1)
    }
  }
  visit(raw, 0)
  return raw
}

export function validateRows(value: unknown): Row[] {
  if (!Array.isArray(value) || value.length > 80000) throw Error('Quantidade de registros inválida.')
  const ids = new Set<string>()
  for (const row of value) {
    if (!row || Object.hasOwn(row, '__binary') || Object.hasOwn(row, 'blob')) throw Error('O pacote contém um campo binário fora do inventário.')
    if (!common.safeParse(row).success || !shapes[row.kind]?.safeParse(row).success || ids.has(row.id))
      throw Error(
        'O pacote contém um registro inválido ou duplicado (' +
          String(row?.kind ?? 'desconhecido') +
          ').',
      )
    if (
      (row.id === 'settings' && row.kind !== 'settings') ||
      (topicIds.includes(row.id) && row.kind !== 'topic') ||
      (row.id === 'timer-active' && row.kind !== 'timer')
    )
      throw Error('Identificador reservado para outro tipo de registro.')
    if ((row.kind === 'topic' || row.kind === 'settings') && row.deleted)
      throw Error('A estrutura inicial não pode ser excluída.')
    for (const field of ['topicId', 'questionId', 'attemptId', 'noteId', 'cardId', 'sketchId']) {
      if (row[field] && !idSchema.safeParse(row[field]).success)
        throw Error('Vínculo inválido em ' + field + '.')
    }
    if (row.kind === 'asset' && row.id !== 'asset:' + row.hash)
      throw Error('Identificação do PDF inválida.')
    if (row.kind === 'document' && row.id !== 'doc:' + row.topicId + ':' + row.slot)
      throw Error('Identificação do documento inválida.')
    if (row.kind === 'session' && row.id !== row.session.id)
      throw Error('Identificação da sessão inválida.')
    if (row.topicId && !topicIds.includes(row.topicId))
      throw Error('Referência a conteúdo desconhecido.')
    ids.add(row.id)
  }
  return value as Row[]
}
export function checkReferences(incoming: Row[], all: Row[], full: boolean) {
  const index = new Map([...all, ...incoming].map((r) => [r.id, r]))
  const references: Record<string, string> = {
    topicId: 'topic',
    questionId: 'question',
    attemptId: 'attempt',
    noteId: 'note',
    sketchId: 'sketch',
    cardId: 'flashcard',
    documentId: 'document',
  }
  for (const row of incoming) {
    for (const [field, kind] of Object.entries(references)) {
      if (!row[field] || row.deleted) continue
      const target = index.get(row[field])
      if (!target || target.kind !== kind)
        throw Error(
          'Falta uma referência de ' +
            row.kind +
            ' (' +
            row[field] +
            '). Inclua os registros relacionados na transferência.',
        )
    }
  }
  if (
    full &&
    (!topicIds.every((id) => index.get(id)?.kind === 'topic' && !index.get(id)?.deleted) ||
      index.get('settings')?.kind !== 'settings')
  )
    throw Error('Planejamento incompleto para restauração integral.')
}
