import { useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, ListTree, Minus, Plus, Search } from 'lucide-react'
import type { PDFViewer, PDFLinkService, EventBus } from 'pdfjs-dist/legacy/web/pdf_viewer.mjs'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import { atomic, getRow, put, type Row } from '../db'
import { allowedScale, readableSize, safePage, safeUrl, sha256 } from './model'
import { getRemoteBlob, openPdf, readableError, resources } from './engine'
import 'pdfjs-dist/legacy/web/pdf_viewer.css'

type Outline = NonNullable<Awaited<ReturnType<PDFDocumentProxy['getOutline']>>>
type Location = { pageNumber: number; left: number; top: number }
type SavedLocation = { page: number; scale: string; left: number; top: number }
function outlineEntries(
  outline: Outline,
  depth = 0,
): { title: string; dest: Outline[number]['dest']; url: string | null }[] {
  return outline.flatMap((item) => [
    { title: ' '.repeat(Math.min(depth, 4)) + item.title, dest: item.dest, url: safeUrl(item.url) },
    ...(item.items.length && depth < 15 ? outlineEntries(item.items, depth + 1) : []),
  ])
}
function gestureDistance(touches: TouchList) {
  return Math.hypot(touches[0].clientX - touches[1].clientX, touches[0].clientY - touches[1].clientY)
}

export function Viewport({
  doc,
  blob,
  initialPage,
  lowMemory,
}: {
  doc: Row
  blob?: Blob
  initialPage?: number
  lowMemory: boolean
}) {
  const container = useRef<HTMLDivElement>(null)
  const viewer = useRef<PDFViewer | null>(null)
  const service = useRef<PDFLinkService | null>(null)
  const events = useRef<EventBus | null>(null)
  const [page, setPage] = useState(1)
  const [pages, setPages] = useState(0)
  const [scale, setScale] = useState('page-width')
  const [outline, setOutline] = useState<ReturnType<typeof outlineEntries>>([])
  const [activeTool, setActiveTool] = useState<'search' | 'index' | ''>('')
  const [query, setQuery] = useState('')
  const previousQuery = useRef('')
  const [match, setMatch] = useState('')
  const [status, setStatus] = useState('Carregando o material…')
  const [failed, setFailed] = useState(false)
  const [externalBlob, setExternalBlob] = useState('')
  const [retry, setRetry] = useState(0)
  const id = doc.id,
    version = String(doc.versionId || doc.assetId || 'original'),
    topicId = String(doc.topicId)
  const url = safeUrl(doc.url)
  useEffect(() => {
    if (!blob) {
      setExternalBlob('')
      return
    }
    const objectUrl = URL.createObjectURL(new Blob([blob], { type: 'application/pdf' }))
    setExternalBlob(objectUrl)
    return () => URL.revokeObjectURL(objectUrl)
  }, [blob])

  useEffect(() => {
    const node = container.current
    if (!node) return
    const controller = new AbortController()
    const { signal } = controller
    const storageId = 'read:' + id + ':' + version
    const saved = getRow(storageId)
    const sourceHash = getRow(id)?.sourceHash
    const entryHash = window.location.hash
    const jump =
      initialPage && window.history.state?.joicyPdfJump !== entryHash ? initialPage : undefined
    let task: ReturnType<typeof openPdf> | undefined
    let mounted: PDFViewer | null = null
    let pending: SavedLocation | null = null
    let lastSaved = ''
    let timeout: ReturnType<typeof setTimeout>
    let sizeObserver: ResizeObserver | undefined
    function persist() {
      clearTimeout(timeout)
      if (!pending) return
      const value = pending
      pending = null
      const serialized = JSON.stringify(value)
      if (serialized === lastSaved) return
      lastSaved = serialized
      void put('reading', storageId, { documentId: id, versionId: version, topicId, ...value }).catch(
        () => {
          lastSaved = ''
          if (!signal.aborted) setStatus('Não foi possível salvar a posição de leitura.')
        },
      )
    }
    document.addEventListener('visibilitychange', persist)
    setStatus('Carregando o material…')
    setFailed(false)
    setPages(0)
    setOutline([])
    setMatch('')
    setQuery('')
    previousQuery.current = ''
    async function load() {
      const bytes =
        blob ||
        (url
          ? await getRemoteBlob(url, signal, (size) => setStatus('Baixando ' + readableSize(size) + '…'))
          : null)
      if (!bytes)
        throw new Error(
          'O arquivo deste material ainda não está neste dispositivo. Importe a cópia original ou um backup com os PDFs.',
        )
      const buffer = await bytes.arrayBuffer()
      if (signal.aborted || !node) return
      const fetchedHash = blob ? null : await sha256(buffer)
      if (signal.aborted) return
      if (sourceHash && fetchedHash && sourceHash !== fetchedHash) {
        throw new Error(
          'O arquivo deste endereço mudou desde o cadastro. Em Gerenciar material, verifique o link novamente e confirme a lista antes de continuar.',
        )
      }
      task = openPdf(new Uint8Array(buffer))
      const pdf = await task.promise
      if (!signal.aborted && fetchedHash && !sourceHash) {
        await atomic((rows) => {
          const current = rows.find((r) => r.id === id)
          return current && current.versionId === version && !current.sourceHash
            ? [{ kind: 'document', id, patch: { sourceHash: fetchedHash, pageCount: pdf.numPages } }]
            : []
        })
      }
      // The viewer reads the global set up by the PDF.js core on module evaluation.
      const { PDFViewer, PDFLinkService, EventBus, PDFFindController } = await import(
        'pdfjs-dist/legacy/web/pdf_viewer.mjs'
      )
      if (signal.aborted) return
      const eventBus = new EventBus()
      class SafeLinks extends PDFLinkService {
        addLinkAttributes(link: HTMLAnchorElement, address: string) {
          const href = safeUrl(address)
          if (href) {
            super.addLinkAttributes(link, href, true)
            link.title = 'Abrir endereço externo (internet): ' + href
          } else {
            link.removeAttribute('href')
            link.title = 'Protocolo de link bloqueado'
            link.setAttribute('aria-disabled', 'true')
          }
        }
      }
      const links = new SafeLinks({
        eventBus,
        externalLinkTarget: 2,
        externalLinkRel: 'noopener noreferrer nofollow',
      })
      const finder = new PDFFindController({ eventBus, linkService: links })
      const options = {
        container: node,
        eventBus,
        linkService: links,
        findController: finder,
        abortSignal: signal,
        annotationMode: 1,
        annotationEditorMode: -1,
        maxCanvasPixels: lowMemory ? 1600000 : 4000000,
        imageResourcesPath: resources + 'images/',
        removePageBorders: true,
      }
      const panel = new PDFViewer(options)
      mounted = viewer.current = panel
      service.current = links
      events.current = eventBus
      links.setViewer(panel)
      links.setDocument(pdf)
      let ready = false
      eventBus.on('pagesinit', () => {
        if (signal.aborted) return
        panel.currentScaleValue = allowedScale(saved?.scale)
        const desired = safePage(jump || saved?.page, pdf.numPages)
        if (!jump && Number.isFinite(saved?.left) && Number.isFinite(saved?.top)) {
          panel.scrollPageIntoView({
            pageNumber: desired,
            destArray: [null, { name: 'XYZ' }, saved?.left, saved?.top, null],
          })
        } else panel.currentPageNumber = desired
        if (jump && window.location.hash === entryHash) {
          window.history.replaceState({ ...window.history.state, joicyPdfJump: entryHash }, '')
        }
        setPage(desired)
        setPages(pdf.numPages)
        setScale(panel.currentScaleValue)
        setStatus('')
        ready = true
        panel.update()
      })
      eventBus.on('updateviewarea', ({ location }: { location: Location }) => {
        if (!ready || signal.aborted) return
        setPage(panel.currentPageNumber)
        setScale(panel.currentScaleValue)
        pending = {
          page: location.pageNumber,
          scale: panel.currentScaleValue,
          top: location.top,
          left: location.left,
        }
        clearTimeout(timeout)
        timeout = setTimeout(persist, 220)
      })
      eventBus.on('pagerendered', ({ error }: { error?: Error }) => {
        if (error && !signal.aborted)
          setStatus('Uma página não pôde ser renderizada. Tente abrir o arquivo no navegador.')
      })
      function matches({
        matchesCount,
        state,
      }: {
        matchesCount?: { total: number; current: number }
        state?: number
      }) {
        if (signal.aborted || !previousQuery.current) return
        if (state === 1)
          setMatch('Nenhum resultado. Documentos digitalizados podem não conter texto pesquisável.')
        else if (matchesCount?.total) setMatch(`${matchesCount.current} de ${matchesCount.total}`)
        else if (state === 3) setMatch('Pesquisando…')
      }
      eventBus.on('updatefindmatchescount', matches)
      eventBus.on('updatefindcontrolstate', matches)
      panel.setDocument(pdf)
      void pdf
        .getOutline()
        .then((value) => {
          if (!signal.aborted && value) setOutline(outlineEntries(value))
        })
        .catch(() => undefined)
      let lastWidth = node.clientWidth
      sizeObserver = new ResizeObserver(() => {
        if (ready && !signal.aborted && lastWidth !== node.clientWidth) {
          lastWidth = node.clientWidth
          const fit = panel.currentScaleValue
          if (fit === 'page-width' || fit === 'page-fit') panel.currentScaleValue = fit
          panel.update()
        }
      })
      sizeObserver.observe(node)
    }
    load().catch((error) => {
      if (!signal.aborted) {
        setStatus(readableError(error))
        setFailed(true)
      }
    })
    let pinch = 0
    function touchstart(event: TouchEvent) {
      if (event.touches.length === 2 && mounted) {
        event.preventDefault()
        pinch = gestureDistance(event.touches)
      }
    }
    function touchmove(event: TouchEvent) {
      if (!mounted || !pinch || event.touches.length !== 2) return
      event.preventDefault()
      const distance = gestureDistance(event.touches)
      if (Math.abs(distance / pinch - 1) < 0.035) return
      const [a, b] = Array.from(event.touches)
      mounted.updateScale({
        scaleFactor: distance / pinch,
        drawingDelay: 240,
        origin: [(a.clientX + b.clientX) / 2, (a.clientY + b.clientY) / 2],
      })
      pinch = distance
    }
    function touchend() {
      pinch = 0
    }
    node.addEventListener('touchstart', touchstart, { passive: false })
    node.addEventListener('touchmove', touchmove, { passive: false })
    node.addEventListener('touchend', touchend)
    node.addEventListener('touchcancel', touchend)
    return () => {
      document.removeEventListener('visibilitychange', persist)
      node.removeEventListener('touchstart', touchstart)
      node.removeEventListener('touchmove', touchmove)
      node.removeEventListener('touchend', touchend)
      node.removeEventListener('touchcancel', touchend)
      persist()
      controller.abort()
      sizeObserver?.disconnect()
      if (mounted) {
        // PDF.js explicitly supports null as its teardown sentinel, absent from its 4.x declarations.
        ;(mounted.setDocument as (document: PDFDocumentProxy | null) => void)(null)
        const l10n = mounted.l10n
        if (l10n && 'destroy' in l10n && typeof l10n.destroy === 'function') void l10n.destroy()
      }
      if (task) void task.destroy().catch(() => undefined)
      viewer.current = null
      service.current = null
      events.current = null
    }
  }, [id, version, url, blob, topicId, initialPage, lowMemory, retry])

  function search(backwards = false) {
    const term = query.trim()
    const again = term === previousQuery.current
    previousQuery.current = term
    setMatch(term ? 'Pesquisando…' : '')
    events.current?.dispatch('find', {
      source: container.current,
      query: term,
      type: again ? 'again' : '',
      caseSensitive: false,
      entireWord: false,
      highlightAll: true,
      findPrevious: backwards,
      matchDiacritics: false,
    })
  }
  return (
    <div className="jp-reader-view">
      {pages > 0 && (
        <div className="jp-controls">
          <button
            aria-label="Página anterior"
            disabled={page <= 1}
            onClick={() => viewer.current?.previousPage()}
          >
            <ChevronLeft />
          </button>
          <label className="jp-page">
            <span className="jp-sr">Ir para página</span>
            <input
              type="number"
              aria-label="Ir para página"
              key={page}
              defaultValue={page}
              min="1"
              max={pages}
              onBlur={(e) => {
                if (viewer.current)
                  viewer.current.currentPageNumber = safePage(e.currentTarget.value, pages)
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') e.currentTarget.blur()
              }}
            />
            <span>/ {pages}</span>
          </label>
          <button
            aria-label="Próxima página"
            disabled={page >= pages}
            onClick={() => viewer.current?.nextPage()}
          >
            <ChevronRight />
          </button>
          <button aria-label="Diminuir zoom" onClick={() => viewer.current?.decreaseScale()}>
            <Minus />
          </button>
          <select
            aria-label="Ajuste de zoom"
            value={['page-width', 'page-fit'].includes(scale) ? scale : 'number'}
            onChange={(e) => {
              if (viewer.current) viewer.current.currentScaleValue = e.target.value
            }}
          >
            {!['page-width', 'page-fit'].includes(scale) && (
              <option value="number">{Math.round(Number(scale) * 100)}%</option>
            )}
            <option value="page-width">Largura</option>
            <option value="page-fit">Página</option>
          </select>
          <button aria-label="Aumentar zoom" onClick={() => viewer.current?.increaseScale()}>
            <Plus />
          </button>
          <button
            aria-label="Pesquisar no PDF"
            aria-pressed={activeTool === 'search'}
            onClick={() => setActiveTool(activeTool === 'search' ? '' : 'search')}
          >
            <Search />
          </button>
          <button
            aria-label="Índice do PDF"
            aria-pressed={activeTool === 'index'}
            onClick={() => setActiveTool(activeTool === 'index' ? '' : 'index')}
          >
            <ListTree />
          </button>
        </div>
      )}
      {activeTool === 'search' && pages > 0 && (
        <form
          className="jp-find"
          onSubmit={(e) => {
            e.preventDefault()
            search()
          }}
        >
          <input
            aria-label="Palavra no PDF"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Palavra ou expressão"
            autoFocus
          />
          <button type="submit">Buscar</button>
          <button type="button" aria-label="Ocorrência anterior" onClick={() => search(true)}>
            <ChevronLeft />
          </button>
          <span role="status">{match}</span>
        </form>
      )}
      {activeTool === 'index' && pages > 0 && (
        <div className="jp-index">
          {outline.length
            ? outline.map((item, i) =>
                item.url ? (
                  <a key={i} href={item.url} target="_blank" rel="noopener noreferrer">
                    {item.title} ↗
                  </a>
                ) : (
                  item.dest && (
                    <button
                      key={i}
                      onClick={() => {
                        void service.current?.goToDestination(item.dest!)
                        setActiveTool('')
                      }}
                    >
                      {item.title}
                    </button>
                  )
                ),
              )
            : 'Este PDF não possui índice de navegação.'}
        </div>
      )}
      {status && (
        <div className="jp-notice" role={failed ? 'alert' : 'status'}>
          {status}
          {failed && (
            <>
              <p>Você pode baixar o arquivo pelo navegador e importá-lo do aplicativo Arquivos.</p>
              <button onClick={() => setRetry((v) => v + 1)}>Tentar novamente</button>
            </>
          )}
        </div>
      )}
      <div className={'jp-scroll-box' + (failed ? ' jp-hide' : '')}>
        <div className="jp-scroll" ref={container} tabIndex={0} aria-label="Páginas do PDF">
          <div className="pdfViewer" />
        </div>
      </div>
      {(externalBlob || url) && (
        <a
          className="jp-external"
          href={externalBlob || url!}
          referrerPolicy="no-referrer"
          target="_blank"
          rel="noopener noreferrer"
        >
          Abrir no navegador{externalBlob ? '' : ' · internet'} ↗
        </a>
      )}
    </div>
  )
}
