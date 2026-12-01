import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import {
  BookOpen,
  Check,
  ChevronLeft,
  Columns2,
  FileText,
  FolderOpen,
  Link2,
  Maximize2,
  Minimize2,
  Settings2,
  Upload,
  X,
} from 'lucide-react'
import { atomic, getRow, getRows, hasAssetBytes, put, useRows, type Row } from '../db'
import { documentId, isSlot, readableSize, safeUrl, slotLabels, slots, type Slot } from './model'
import { saveMaterial, type Candidate, type Mapping } from './materials'
import { versionOf } from '../study/model'
import { usePdfBlob } from './usePdfBlob'
import './reader.css'

const Viewport = lazy(() => import('./Viewport').then((m) => ({ default: m.Viewport })))
const goPdf = (topic: string, slot: Slot, questionId?: string) =>
  '#/pdf/' +
  encodeURIComponent(topic) +
  '/' +
  slot +
  (questionId ? '?question=' + encodeURIComponent(questionId) : '')
const backTo = (topic: Row, questionId?: string) =>
  '#/dia/' +
  topic.day +
  '?topic=' +
  encodeURIComponent(topic.id) +
  (questionId ? '&question=' + encodeURIComponent(questionId) : '')
const blurb = {
  theory: 'Guarde o material de leitura deste conteúdo.',
  questions: 'Guarde a lista de exercícios deste conteúdo.',
  answers: 'Guarde as respostas para conferir suas tentativas.',
}
function fileTitle(value: string) {
  return (
    value
      .replace(/\.pdf$/i, '')
      .trim()
      .slice(0, 200) || 'Documento'
  )
}

function Manager({
  topic,
  slot,
  doc,
  onDone,
}: {
  topic: Row
  slot: Slot
  doc?: Row
  onDone: () => void
}) {
  const [address, setAddress] = useState(doc?.url || '')
  const [viaLink, setViaLink] = useState(false)
  const [label, setLabel] = useState(String(doc?.title || ''))
  const [pending, setPending] = useState<Candidate | null>(null)
  const [confirmRemove, setConfirmRemove] = useState(false)
  const [linkOnly, setLinkOnly] = useState('')
  const [remap, setRemap] = useState(false)
  const [order, setOrder] = useState('')
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const abort = useRef<AbortController | null>(null)
  const file = useRef<HTMLInputElement>(null)
  const expected = useRef<string | undefined>(doc?.versionId)
  const listVersion = useRef(versionOf(topic))
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      abort.current?.abort()
    }
  }, [])
  async function run(action: (signal: AbortSignal) => Promise<void>, status: string) {
    if (abort.current) return
    const controller = new AbortController()
    abort.current = controller
    setError('')
    setBusy(status)
    try {
      await action(controller.signal)
    } catch (e) {
      if (!controller.signal.aborted && mounted.current) {
        const { readableError } = await import('./engine')
        setError(readableError(e))
      }
    } finally {
      abort.current = null
      if (mounted.current) setBusy('')
    }
  }
  async function accept(item: Candidate, newList = false, mapping?: Mapping) {
    await saveMaterial(topic.id, slot, expected.current, item, newList, mapping, listVersion.current)
    if (mounted.current) {
      setPending(null)
      onDone()
    }
  }
  async function stage(item: Candidate, copy = false) {
    const hasQuestionWork = Boolean(
      topic.questionCount ||
        doc ||
        getRow(documentId(topic.id, slot === 'questions' ? 'answers' : 'questions')) ||
        getRows('question').some((q) => q.topicId === topic.id && q.version === listVersion.current),
    )
    const sameLocal = item.hash && doc?.assetId === 'asset:' + item.hash
    if (slot !== 'theory' && hasQuestionWork && !sameLocal && !copy) {
      setRemap(false)
      setOrder('')
      setPending(item)
    } else await accept(item)
  }
  async function inspect(
    blob: Blob,
    title: string,
    url: string | null,
    keep: boolean,
    signal: AbortSignal,
    copy = false,
  ) {
    const { inspectFile } = await import('./engine')
    const { hash, pageCount } = await inspectFile(blob, signal)
    const existing = getRow('asset:' + hash)
    if (keep && !hasAssetBytes(existing) && navigator.storage?.estimate) {
      const { usage, quota } = await navigator.storage
        .estimate()
        .catch(() => ({ usage: undefined, quota: undefined }))
      if (quota && usage !== undefined && blob.size > quota - usage)
        throw new Error('Espaço local insuficiente para guardar este PDF.')
    }
    signal.throwIfAborted()
    const sameRemote = Boolean(copy && doc?.sourceHash === hash)
    await stage(
      {
        title,
        url,
        hash: keep ? hash : null,
        sourceHash: hash,
        pageCount,
        blob: keep ? new Blob([blob], { type: 'application/pdf' }) : null,
      },
      sameRemote,
    )
  }
  async function remote(copy: boolean, signal: AbortSignal) {
    const url = safeUrl(copy ? doc?.url : address)
    if (!url) throw new Error('Use um endereço HTTP ou HTTPS válido, sem credenciais.')
    const { getRemoteBlob, readableError } = await import('./engine')
    let blob: Blob
    try {
      blob = await getRemoteBlob(url, signal, (size) => setBusy('Baixando ' + readableSize(size) + '…'))
    } catch (e) {
      if (signal.aborted) return
      if (copy) throw e
      setLinkOnly(url)
      setError(readableError(e))
      return
    }
    try {
      await inspect(blob, label.trim() || slotLabels[slot], url, copy, signal, copy && !doc?.assetId)
    } catch (error) {
      if (signal.aborted || copy) throw error
      setLinkOnly(url)
      setError(readableError(error))
    }
  }
  const sub = pending || confirmRemove || busy
  return (
    <div className={'jp-manager' + (doc ? ' jp-managed' : '')}>
      {!doc && (
        <div className="jp-empty-intro">
          <div className="jp-empty-icon">
            <FileText size={28} />
          </div>
          <h3>Adicione o PDF de {slotLabels[slot].toLocaleLowerCase('pt-BR')}</h3>
          <p>{blurb[slot]}</p>
        </div>
      )}
      {busy ? (
        <div className="jp-notice" role="status">
          {busy} <button onClick={() => abort.current?.abort()}>Cancelar</button>
        </div>
      ) : null}
      {error && (
        <p role="alert" className="jp-error">
          {error}
        </p>
      )}
      {pending && (
        <div className="jp-confirm">
          <h3>Este material pertence à mesma lista?</h3>
          <p>
            Use “Mesma lista” para conservar a numeração, as tentativas e o gabarito correspondente. Em
            uma nova lista, o histórico fica arquivado e o outro PDF do par é desvinculado. Depois,
            cadastre a nova quantidade de questões.
          </p>
          {Number(topic.questionCount) > 1 && (
            <label className="jp-remap">
              <input type="checkbox" checked={remap} onChange={(e) => setRemap(e.target.checked)} /> A
              mesma lista mudou de ordem
            </label>
          )}
          {remap && (
            <label className="jp-remap-input">
              Números anteriores na nova ordem (1 a {topic.questionCount})
              <input
                value={order}
                onChange={(e) => setOrder(e.target.value)}
                placeholder="Ex.: 3, 1, 2"
                maxLength={7000}
              />
              <small>
                Os registros acompanham os exercícios. Confira também a numeração do outro PDF antes da
                correção.
              </small>
            </label>
          )}
          <div className="jp-actions">
            <button
              disabled={Boolean(busy)}
              onClick={() =>
                void run(
                  () =>
                    accept(
                      pending,
                      false,
                      remap
                        ? {
                            version: versionOf(topic),
                            oldNumbers: order
                              .trim()
                              .split(/[\s,;]+/)
                              .map(Number),
                          }
                        : undefined,
                    ),
                  'Salvando…',
                )
              }
            >
              {remap ? 'Aplicar nova ordem' : 'Mesma lista'}
            </button>
            <button
              disabled={Boolean(busy)}
              onClick={() => void run(() => accept(pending, true), 'Arquivando a lista…')}
            >
              Iniciar nova lista
            </button>
            <button onClick={() => setPending(null)}>Cancelar</button>
          </div>
        </div>
      )}
      {confirmRemove && (
        <div className="jp-confirm">
          <h3>Remover este material?</h3>
          <p>
            As tentativas e anotações são preservadas. A cópia local é liberada se nenhum outro conteúdo
            a utilizar.
          </p>
          <div className="jp-actions">
            <button
              disabled={Boolean(busy)}
              onClick={() =>
                void run(async () => {
                  await saveMaterial(
                    topic.id,
                    slot,
                    expected.current,
                    null,
                    false,
                    undefined,
                    listVersion.current,
                  )
                  onDone()
                }, 'Removendo…')
              }
            >
              Confirmar remoção
            </button>
            <button onClick={() => setConfirmRemove(false)}>Cancelar</button>
          </div>
        </div>
      )}
      {!sub && (
        <>
          {doc && (
            <form
              className="jp-form"
              onSubmit={(e) => {
                e.preventDefault()
                if (label.trim())
                  void run(async () => {
                    await atomic((rows) => {
                      const current = rows.find((row) => row.id === doc.id)
                      if (!current || current.versionId !== expected.current)
                        throw new Error(
                          'O material mudou em outra aba. Abra o documento atual para renomeá-lo.',
                        )
                      return [{ kind: 'document', id: doc.id, patch: { title: label.trim() } }]
                    })
                    onDone()
                  }, 'Salvando…')
              }}
            >
              <label>
                Título do material
                <input
                  value={label}
                  maxLength={200}
                  required
                  onChange={(e) => setLabel(e.target.value)}
                />
              </label>
              <button type="submit">Salvar título</button>
            </form>
          )}
          <div className="jp-actions">
            <input
              type="file"
              accept=".pdf,application/pdf"
              className="jp-sr"
              tabIndex={-1}
              aria-label={'Selecionar PDF de ' + slotLabels[slot]}
              ref={file}
              onChange={(e) => {
                const selected = e.target.files?.[0]
                e.target.value = ''
                if (selected)
                  void run(
                    (signal) => inspect(selected, fileTitle(selected.name), null, true, signal),
                    'Verificando o PDF…',
                  )
              }}
            />
            <button className="jp-primary" onClick={() => file.current?.click()}>
              <Upload size={16} />
              {doc ? 'Substituir arquivo' : 'Importar PDF'}
            </button>
            <button aria-expanded={viaLink} onClick={() => setViaLink((v) => !v)}>
              <Link2 size={16} />
              {doc?.url ? 'Alterar link' : 'Usar link'}
            </button>
            {doc?.url && !hasAssetBytes(getRow(doc.assetId)) && (
              <button onClick={() => void run((s) => remote(true, s), 'Preparando cópia local…')}>
                Salvar para uso offline
              </button>
            )}
            {doc && <button onClick={() => setConfirmRemove(true)}>Remover material</button>}
          </div>
          {viaLink && (
            <form
              className="jp-form"
              onSubmit={(e) => {
                e.preventDefault()
                setLinkOnly('')
                void run((s) => remote(false, s), 'Verificando endereço…')
              }}
            >
              <label>
                Endereço do PDF
                <input
                  type="url"
                  value={address}
                  required
                  placeholder="https://…"
                  onChange={(e) => {
                    setAddress(e.target.value)
                    setLinkOnly('')
                  }}
                />
              </label>
              <button type="submit">Verificar e salvar</button>
            </form>
          )}
          {linkOnly && (
            <div className="jp-notice">
              O visualizador não conseguiu conferir o arquivo.{' '}
              <a href={linkOnly} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">
                Abrir endereço no navegador
              </a>{' '}
              para baixar o PDF, ou guardar o link para consultar depois.
              <button
                onClick={() =>
                  void run(
                    () =>
                      stage({
                        title: label.trim() || slotLabels[slot],
                        url: linkOnly,
                        blob: null,
                        hash: null,
                        pageCount: null,
                      }),
                    'Salvando endereço…',
                  )
                }
              >
                Guardar somente o link
              </button>
            </div>
          )}
          {!doc && <small>Arquivos do dispositivo ou iCloud Drive · até 128 MiB</small>}
        </>
      )}
    </div>
  )
}

function Panel({
  topic,
  slot,
  initialPage,
  lowMemory,
}: {
  topic: Row
  slot: Slot
  initialPage?: number
  lowMemory: boolean
}) {
  const docs = useRows('document'),
    assets = useRows('asset')
  const doc = docs.find((row) => row.id === documentId(topic.id, slot))
  const asset = assets.find((row) => row.id === doc?.assetId)
  const [manage, setManage] = useState(false)
  const file = usePdfBlob(asset, !manage)
  const [editorKey, setEditorKey] = useState(0)
  function done() {
    setManage(false)
    setEditorKey((k) => k + 1)
  }
  return (
    <section className="jp-panel" aria-label={'Material de ' + slotLabels[slot]}>
      {doc && (
        <div className="jp-description">
          <div>
            <small>{slotLabels[slot]}</small>
            <h3>{doc.title}</h3>
            <p>
              {file.available
                ? 'Disponível offline · ' + readableSize(asset!.size)
                : doc.url
                  ? 'Link externo · precisa de internet'
                  : 'Arquivo ausente neste dispositivo'}
              {doc.updatedAt && ' · ' + new Date(doc.updatedAt).toLocaleDateString('pt-BR')}
            </p>
          </div>
          <button
            aria-label={manage ? 'Fechar gerenciamento' : 'Gerenciar material'}
            aria-expanded={manage}
            onClick={() => setManage((v) => !v)}
          >
            {manage ? <X size={18} /> : <Settings2 size={18} />}
          </button>
        </div>
      )}
      {(!doc || manage) && (
        <Manager
          key={editorKey + (doc?.versionId || '')}
          topic={topic}
          slot={slot}
          doc={doc}
          onDone={done}
        />
      )}
      {doc && (file.loading || file.error) && <div className="jp-notice" role={file.error ? 'alert' : 'status'}>
        {file.error || 'Abrindo a cópia local…'}
        {file.error && <button onClick={file.retry}>Tentar novamente</button>}
      </div>}
      {doc && !manage && !file.loading && !file.error && (
        <Suspense fallback={<p className="jp-notice">Preparando leitor…</p>}>
          <Viewport
            key={doc.id + doc.versionId}
            doc={doc}
            blob={file.blob}
            initialPage={initialPage}
            lowMemory={lowMemory}
          />
        </Suspense>
      )}
    </section>
  )
}

export function Reader({ topicId, slot: value }: { topicId: string; slot: string }) {
  const topic = useRows('topic').find((row) => row.id === topicId)
  const cfg = useRows('settings')[0]
  const query = new URLSearchParams(window.location.hash.split('?')[1])
  const question = useRows('question').find((q) => q.id === query.get('question'))
  const questionId =
    topic &&
    question &&
    question.topicId === topicId &&
    question.version === versionOf(topic) &&
    !question.archived
      ? question.id
      : undefined
  const exam = Boolean(cfg?.examMode)
  const [wide, setWide] = useState(() => window.matchMedia('(min-width: 850px)').matches)
  const [full, setFull] = useState(false),
    [split, setSplit] = useState(false),
    [low, setLow] = useState(false)
  const [ratio, setRatio] = useState(50),
    [other, setOther] = useState<Slot>('questions')
  const available = slots.filter((s) => !exam || s !== 'answers')
  const selected = isSlot(value) && available.includes(value) ? value : 'theory'
  const secondary =
    other !== selected && available.includes(other) ? other : available.find((s) => s !== selected)!
  const isDual = wide && split
  const page = Number(query.get('page')) || undefined
  useEffect(() => {
    const query = window.matchMedia('(min-width: 850px)')
    const change = () => setWide(query.matches)
    query.addEventListener('change', change)
    return () => query.removeEventListener('change', change)
  }, [])
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFull(false)
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [])
  useEffect(() => {
    if (!topic) return
    if (selected !== value) {
      window.location.replace(goPdf(topicId, selected, questionId))
      return
    }
    const resume = goPdf(topicId, selected, questionId).slice(1)
    if (getRow('settings')?.resume !== resume)
      void put('settings', 'settings', { resume }).catch(() => {})
  }, [topic?.id, topicId, value, selected, questionId])
  if (!topic)
    return (
      <div className="jp-root">
        <h1>Conteúdo indisponível</h1>
        <a href="#/">Voltar à revisão</a>
      </div>
    )
  return (
    <article className={'jp-root' + (full ? ' jp-full' : '')}>
      <a className="jp-back" href={backTo(topic, questionId)}>
        <ChevronLeft size={17} />
        Dia {topic.day} · Voltar ao conteúdo
      </a>
      <div className="jp-heading">
        <div>
          <span className="jp-overline">MATERIAIS DE ESTUDO</span>
          <h1>{topic.title}</h1>
        </div>
        <div className="jp-actions">
          {wide && (
            <button aria-pressed={isDual} onClick={() => setSplit((v) => !v)}>
              <Columns2 size={17} />
              {isDual ? 'Painel único' : 'Dividir tela'}
            </button>
          )}
          <button
            aria-label={full ? 'Sair da tela cheia' : 'Tela cheia'}
            title={full ? 'Sair da tela cheia' : 'Tela cheia'}
            onClick={() => setFull((v) => !v)}
          >
            {full ? <Minimize2 size={17} /> : <Maximize2 size={17} />}
          </button>
        </div>
      </div>
      <nav className="jp-slots" aria-label="Tipos de material">
        {available.map((s) => (
          <a
            key={s}
            href={goPdf(topicId, s, questionId)}
            aria-current={selected === s ? 'page' : undefined}
          >
            {s === 'theory' ? (
              <BookOpen size={17} />
            ) : s === 'questions' ? (
              <FileText size={17} />
            ) : (
              <Check size={17} />
            )}{' '}
            {slotLabels[s]}
          </a>
        ))}
      </nav>
      {isDual && (
        <div className="jp-split-options">
          <label>
            Segundo painel{' '}
            <select
              aria-label="Documento do segundo painel"
              value={secondary}
              onChange={(e) => setOther(e.target.value as Slot)}
            >
              {available
                .filter((s) => s !== selected)
                .map((s) => (
                  <option value={s} key={s}>
                    {slotLabels[s]}
                  </option>
                ))}
            </select>
          </label>
          <label>
            Divisão{' '}
            <input
              aria-label="Largura do primeiro painel"
              type="range"
              min={32}
              max={68}
              value={ratio}
              onChange={(e) => setRatio(Number(e.target.value))}
            />
          </label>
          <label>
            <input type="checkbox" checked={low} onChange={(e) => setLow(e.target.checked)} /> Economizar
            memória
          </label>
        </div>
      )}
      <div
        className={'jp-panels' + (isDual ? ' jp-dual' : '')}
        style={
          isDual ? { gridTemplateColumns: `minmax(0,${ratio}fr) minmax(0,${100 - ratio}fr)` } : undefined
        }
      >
        <Panel
          key={topic.id + selected}
          topic={topic}
          slot={selected}
          initialPage={page}
          lowMemory={isDual || low}
        />
        {isDual && (
          <Panel key={'second' + topic.id + secondary} topic={topic} slot={secondary} lowMemory={low} />
        )}
      </div>
    </article>
  )
}

export function Materials() {
  const topics = useRows('topic'),
    docs = useRows('document'),
    exam = useRows('settings')[0]?.examMode
  return (
    <article className="jp-root jp-library">
      <div className="jp-heading">
        <div>
          <span className="jp-overline">BIBLIOTECA</span>
          <h1>Meus materiais</h1>
        </div>
        <FolderOpen size={28} />
      </div>
      {Array.from({ length: 9 }, (_, i) => i + 1).map((day) => (
        <details key={day} open={day === 1}>
          <summary>Dia {day}</summary>
          {topics
            .filter((t) => t.day === day)
            .sort((a, b) => a.order - b.order)
            .map((topic) => (
              <section key={topic.id}>
                <h3>{topic.title}</h3>
                <div className="jp-actions">
                  {slots
                    .filter((s) => !exam || s !== 'answers')
                    .map((s) => (
                      <a key={s} href={goPdf(topic.id, s)}>
                        {slotLabels[s]} ·{' '}
                        {docs.some((d) => d.id === documentId(topic.id, s)) ? 'Abrir' : 'Adicionar'}
                      </a>
                    ))}
                </div>
              </section>
            ))}
        </details>
      ))}
    </article>
  )
}
