import { useEffect, useState } from 'react'
import { hasAssetBytes, readAssetBlob, type Row } from '../db'

type LoadedPdf = { key: string; blob?: Blob; error?: string }

/** Retain bytes only for the visible reader pane. Import previews may already supply a Blob. */
export function usePdfBlob(asset: Row | undefined, open: boolean) {
  const id = asset?.id
  const available = hasAssetBytes(asset)
  const inline = asset?.blob instanceof Blob ? asset.blob as Blob : undefined
  const [loaded, setLoaded] = useState<LoadedPdf | null>(null)
  const [retryCount, setRetryCount] = useState(0)
  const key = id + ':' + retryCount

  useEffect(() => {
    let current = true
    if (open && id && available && !inline) {
      void readAssetBlob(id).then(blob => {
        if (!current) return
        setLoaded(blob ? {key, blob} : {key, error:'O PDF está ausente. Importe a cópia original ou restaure um backup com os materiais.'})
      }).catch(error => {
        if (current) setLoaded({key, error:error instanceof Error ? error.message : 'Falha ao ler o PDF local.'})
      })
    } else setLoaded(null)
    return () => { current = false }
  }, [open, id, available, inline, key])

  const file = open && available && loaded?.key === key ? loaded : null
  const blob = open && available ? inline || file?.blob : undefined
  return { available, blob, error:file?.error, loading:open && available && !blob && !file?.error, retry:()=>setRetryCount(n=>n+1) }
}
