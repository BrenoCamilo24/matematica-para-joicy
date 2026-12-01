import { useSyncExternalStore } from 'react'

interface PWAState {
  offline: boolean
  ready: boolean
  updateAvailable: boolean
  busy: boolean
  error: string
}
const listeners = new Set<() => void>()
let state: PWAState = { offline: false, ready: false, updateAvailable: false, busy: false, error: '' }
let writes = 0
let registration: ServiceWorkerRegistration | undefined
let started = false
let shouldReload = false
let controllerChanged = false

function change(next: Partial<PWAState>) {
  state = { ...state, ...next }
  for (const listener of listeners) listener()
}
function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
export function usePWA() {
  return useSyncExternalStore(
    subscribe,
    () => state,
    () => state,
  )
}
export function holdUpdate(): () => void {
  writes++
  if (writes === 1) change({ busy: true })
  let held = true
  return () => {
    if (!held) return
    held = false
    if (--writes === 0) {
      change({ busy: false })
      if (shouldReload && controllerChanged) location.reload()
    }
  }
}
export async function withCriticalOperation<T>(fn: () => Promise<T>): Promise<T> {
  const release = holdUpdate()
  try {
    return await fn()
  } finally {
    release()
  }
}
export async function startPWA() {
  if (started || typeof window === 'undefined') return
  started = true
  function network() {
    change({ offline: !navigator.onLine })
  }
  network()
  window.addEventListener('offline', network)
  window.addEventListener('online', network)
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return
  try {
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      change({ ready: true, updateAvailable: false })
      controllerChanged = true
      if (shouldReload && !writes) location.reload()
    })
    registration = await navigator.serviceWorker.register(new URL('./sw.js', document.baseURI), {
      scope: './',
      updateViaCache: 'none',
    })
    const inspect = () => {
      const worker = registration?.installing
      if (!worker) return
      worker.addEventListener('statechange', () => {
        if (worker.state === 'installed' && navigator.serviceWorker.controller)
          change({ updateAvailable: true, error: '' })
        if (worker.state === 'redundant' && !registration?.waiting)
          change({
            error:
              'A preparação offline falhou. Verifique a conexão e o espaço livre e tente novamente.',
          })
      })
    }
    change({
      ready: !!registration.active && !!navigator.serviceWorker.controller,
      updateAvailable: !!registration.waiting && !!navigator.serviceWorker.controller,
    })
    inspect()
    registration.addEventListener('updatefound', inspect)
    void navigator.serviceWorker.ready.then(() => change({ ready: true }))
  } catch {
    change({
      error:
        'Não foi possível preparar a versão offline. A instalação precisa de HTTPS e espaço no dispositivo.',
    })
  }
}
export async function checkForUpdate() {
  if (!registration) return
  try {
    await registration.update()
    change({ updateAvailable: !!registration.waiting, error: '' })
  } catch {
    change({ error: 'Não foi possível verificar a atualização. Confira a conexão.' })
  }
}
export function applyUpdate() {
  if (!registration?.waiting || writes || shouldReload) return
  shouldReload = true
  controllerChanged = false
  registration.waiting.postMessage('APLICAR_ATUALIZACAO')
}
