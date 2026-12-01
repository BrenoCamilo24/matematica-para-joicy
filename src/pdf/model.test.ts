import { describe, expect, it } from 'vitest'
import {
  allowedScale,
  checkHeader,
  documentId,
  maxBytes,
  safePage,
  safeUrl,
  sha256,
  validateSize,
} from './model'

describe('materiais locais', () => {
  it('aceita links HTTP(S), recusa credenciais, caminhos relativos e protocolos de script', () => {
    expect(safeUrl(' https://exemplo.org/a.pdf ')).toBe('https://exemplo.org/a.pdf')
    expect(safeUrl('http://exemplo.org/a')).toBeTruthy()
    for (const value of [
      'javascript:alert(1)',
      'data:text/plain,test',
      'file:///abc',
      '//host/a',
      '/a',
      'https://a:b@exemplo.org',
      'blob:https://exemplo.org/x',
      undefined,
    ])
      expect(safeUrl(value)).toBeNull()
  })
  it('confere o cabeçalho e o limite antes de processar o material', () => {
    expect(() => checkHeader(new TextEncoder().encode('%PDF-1.7'))).not.toThrow()
    expect(() => checkHeader(new TextEncoder().encode('<html>'))).toThrow()
    expect(() => validateSize(0)).toThrow()
    expect(() => validateSize(maxBytes + 1)).toThrow()
    expect(() => validateSize(maxBytes)).not.toThrow()
  })
  it('deduplica o mesmo binário por hash, independente de nome e conteúdo', async () => {
    const content = new TextEncoder().encode('abc').buffer
    expect(await sha256(content)).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    )
    expect(await sha256(content.slice(0))).toBe(await sha256(content))
    expect(documentId('t1', 'theory')).not.toBe(documentId('t2', 'theory'))
  })
  it('limita página e zoom restaurados aos valores válidos', () => {
    expect(safePage(99, 7)).toBe(7)
    expect(safePage(-15, 7)).toBe(1)
    expect(allowedScale('8')).toBe('8')
    expect(allowedScale('Infinity')).toBe('page-width')
    expect(allowedScale('page-fit')).toBe('page-fit')
  })
})
