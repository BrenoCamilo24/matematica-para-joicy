import vm from 'node:vm'
import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'

const source = readFileSync(new URL('../../scripts/sw.template.js', import.meta.url), 'utf8')
  .replace('__ASSET_LIST__', JSON.stringify(['index.html', 'assets/estudo.js']))
  .replace('__BUILD_ID__', 'agora')

function worker(failed = false) {
  const scope = 'https://exemplo.org/joicy/'
  const events = new Map<string, (ev: any) => void>()
  const old = new Map<string, Map<string, Response>>()
  const cacheName = 'joicy-app:' + scope + ':agora'
  const skipWaiting = vi.fn(),
    claim = vi.fn()
  const caches = {
    keys: async () => [...old.keys()],
    delete: async (key: string) => old.delete(key),
    open: async (key: string) => {
      if (!old.has(key)) old.set(key, new Map())
      const map = old.get(key)!
      return {
        addAll: async (requests: Request[]) => {
          if (failed) throw Error('Sem espaço')
          for (const req of requests) map.set(req.url, new Response(req.url))
        },
        match: async (url: Request | string) => map.get(typeof url === 'string' ? url : url.url),
      }
    },
  }
  const self = {
    registration: { scope },
    location: new URL(scope),
    clients: { claim },
    skipWaiting,
    addEventListener: (name: string, cb: (ev: any) => void) => events.set(name, cb),
  }
  vm.runInNewContext(source, {
    self,
    caches,
    URL,
    Request,
    Response,
    Set,
    fetch: () => Promise.reject(Error('Sem rede')),
  })
  function invoke(event: string, values: Record<string, unknown> = {}) {
    let captured: Promise<any> | undefined
    const capture = (result: Promise<any>) => {
      captured = result
    }
    events.get(event)!({ waitUntil: capture, respondWith: capture, ...values })
    return captured
  }
  return { scope, old, cacheName, invoke, skipWaiting, claim }
}

describe('cache por escopo da PWA', () => {
  it('prepara arquivos e responde à abertura da raiz mesmo estando offline', async () => {
    const w = worker()
    await w.invoke('install')
    expect(w.old.get(w.cacheName)?.size).toBe(2)
    expect(w.skipWaiting).not.toHaveBeenCalled()
    const response = await w.invoke('fetch', {
      request: { url: w.scope, method: 'GET', mode: 'navigate' },
    })
    expect(await response.text()).toBe(w.scope + 'index.html')
  })
  it('mantém as gerações em uso durante a troca e preserva caches de outros projetos', async () => {
    const w = worker()
    for (const suffix of ['antigo', 'anterior'])
      w.old.set('joicy-app:' + w.scope + ':' + suffix, new Map())
    w.old.set('joicy-app:https://exemplo.org/outro/:atual', new Map())
    await w.invoke('install')
    await w.invoke('activate')
    expect(w.old.size).toBe(3)
    expect(w.claim).toHaveBeenCalledOnce()
    await w.invoke('message', { data: 'APLICAR_ATUALIZACAO' })
    expect(w.skipWaiting).toHaveBeenCalledOnce()
  })
  it('remove apenas a preparação incompleta em caso de falha', async () => {
    const w = worker(true),
      previous = 'joicy-app:' + w.scope + ':anterior'
    w.old.set(previous, new Map())
    await expect(w.invoke('install')).rejects.toThrow('Sem espaço')
    expect([...w.old.keys()]).toEqual([previous])
  })
  it('deixa PDFs pessoais, URLs externas e POST fora do cache', async () => {
    const w = worker()
    await w.invoke('install')
    for (const url of ['https://externo.org/aula.pdf', w.scope + 'aula.pdf'])
      expect(w.invoke('fetch', { request: { method: 'GET', url } })).toBeUndefined()
    expect(w.invoke('fetch', { request: { method: 'POST', url: w.scope } })).toBeUndefined()
  })
})
