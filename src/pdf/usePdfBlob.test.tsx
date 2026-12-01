// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { readAssetBlob, type Row } from '../db'
import { usePdfBlob } from './usePdfBlob'

vi.mock('../db', async (load) => ({
  ...await load<typeof import('../db')>(),
  readAssetBlob: vi.fn(),
}))
afterEach(() => { cleanup(); vi.mocked(readAssetBlob).mockReset() })

const asset: Row = {id:'asset:pdf-a', kind:'asset', __binary:true, size:18}

it('busca os bytes apenas ao abrir o painel e conserva o PDF durante atualizações do estado', async () => {
  const pdf = new Blob(['folha'])
  vi.mocked(readAssetBlob).mockResolvedValue(pdf)
  const {result, rerender} = renderHook(({row, open}:{row:Row;open:boolean})=>usePdfBlob(row, open), {
    initialProps:{row:asset, open:false},
  })
  expect(readAssetBlob).not.toHaveBeenCalled()
  rerender({row:asset, open:true})
  await waitFor(()=>expect(result.current.blob).toBe(pdf))
  rerender({row:{...asset,rev:7}, open:true})
  expect(readAssetBlob).toHaveBeenCalledTimes(1)
  rerender({row:asset, open:false})
  await waitFor(()=>expect(result.current.blob).toBeUndefined())
})

it('utiliza o Blob recebido durante uma importação e reconhece referências ausentes', () => {
  const file = new Blob(['prévia'])
  const {result, rerender} = renderHook(({row}:{row:Row})=>usePdfBlob(row,true), {
    initialProps:{row:{...asset,blob:file} as Row},
  })
  expect(result.current.blob).toBe(file)
  rerender({row:{id:asset.id,kind:'asset'}})
  expect(result.current.available).toBe(false)
  expect(readAssetBlob).not.toHaveBeenCalled()
})

it('ignora uma leitura assíncrona antiga ao alternar para o próximo documento', async () => {
  let resolveFirst!: (blob:Blob)=>void
  const second = new Blob(['segunda'])
  vi.mocked(readAssetBlob).mockReturnValueOnce(new Promise(resolve=>{resolveFirst=resolve})).mockResolvedValueOnce(second)
  const {result, rerender} = renderHook(({row}:{row:Row})=>usePdfBlob(row,true),{initialProps:{row:asset}})
  rerender({row:{...asset,id:'asset:pdf-b'}})
  await waitFor(()=>expect(result.current.blob).toBe(second))
  await act(async ()=>{ resolveFirst(new Blob(['primeira'])) })
  expect(result.current.blob).toBe(second)
})
