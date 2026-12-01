import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist/legacy/build/pdf.mjs'
import worker from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'
import { checkHeader, maxBytes, sha256, validateSize, safeUrl } from './model'

GlobalWorkerOptions.workerSrc = worker
export const resources = new URL('pdf-resources/', document.baseURI).href
export function openPdf(source: Uint8Array | string) {
  return getDocument({
    ...(typeof source === 'string' ? { url: source } : { data: source }),
    cMapUrl: resources + 'cmaps/',
    cMapPacked: true,
    standardFontDataUrl: resources + 'fonts/',
    isEvalSupported: false,
    enableXfa: false,
    withCredentials: false,
    stopAtErrors: true,
    disableFontFace: false,
    useSystemFonts: true,
    useWorkerFetch: true,
    maxImageSize: 32000000,
  })
}
export function readableError(error: unknown) {
  if (error instanceof Error) {
    if (error.name === 'PasswordException')
      return 'Este PDF exige senha. Importe uma cópia desbloqueada que você tenha permissão para usar.'
    if (error.name === 'InvalidPDFException' || error.name === 'FormatError')
      return 'O conteúdo recebido não é um PDF legível. Verifique se o arquivo abre e se o link aponta diretamente para o documento.'
    if (error.name === 'QuotaExceededError')
      return 'O espaço local é insuficiente. Faça um backup e libere espaço no dispositivo.'
    if (error.name === 'AbortError') return 'Operação cancelada.'
    if (
      /fetch|network|response|cross.origin|load failed|unexpected server|Missing PDF/i.test(
        error.message,
      )
    ) {
      return 'Não foi possível acessar o PDF. Confira a conexão e o endereço. O site também pode exigir login ou bloquear a leitura por outro aplicativo (CORS).'
    }
    return error.message
  }
  return 'Não foi possível abrir este material.'
}
export async function inspectFile(blob: Blob, signal: AbortSignal) {
  validateSize(blob.size)
  const buffer = await blob.arrayBuffer()
  checkHeader(new Uint8Array(buffer))
  signal.throwIfAborted()
  const hash = await sha256(buffer)
  const task = openPdf(new Uint8Array(buffer))
  const stop = () => {
    void task.destroy().catch(() => undefined)
  }
  signal.addEventListener('abort', stop, { once: true })
  try {
    const pdf = await task.promise
    await pdf.getPage(1)
    signal.throwIfAborted()
    return { hash, pageCount: pdf.numPages }
  } finally {
    signal.removeEventListener('abort', stop)
    await task.destroy()
  }
}
export async function getRemoteBlob(
  address: string,
  signal: AbortSignal,
  progress: (size: number) => void,
) {
  const url = safeUrl(address)
  if (!url) throw new Error('Informe um endereço HTTP ou HTTPS válido.')
  const response = await fetch(url, { signal, credentials: 'omit', referrerPolicy: 'no-referrer' })
  if (!response.ok) throw new Error(`O servidor respondeu com o código ${response.status}.`)
  if (!safeUrl(response.url)) throw new Error('O destino final do endereço é inválido.')
  const length = Number(response.headers.get('content-length'))
  if (length > maxBytes) validateSize(length)
  if (!response.body) {
    const blob = await response.blob()
    validateSize(blob.size)
    return blob
  }
  const reader = response.body.getReader()
  const parts: ArrayBuffer[] = []
  let size = 0
  try {
    for (;;) {
      const { value, done } = await reader.read()
      if (done) break
      size += value.byteLength
      if (size > maxBytes) {
        await reader.cancel()
        validateSize(size)
      }
      parts.push(new Uint8Array(value).buffer)
      progress(size)
    }
  } finally {
    reader.releaseLock()
  }
  validateSize(size)
  return new Blob(parts, { type: 'application/pdf' })
}
