import { useEffect, useRef, useState, type ReactNode } from 'react'
import { CircleAlert, X } from 'lucide-react'

export function useAction() {
  const lock = useRef(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  async function run(fn: () => Promise<unknown>) {
    if (lock.current) return
    lock.current = true
    setPending(true)
    setError('')
    try {
      await fn()
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : 'A gravação falhou. Verifique o espaço disponível e tente novamente.',
      )
    } finally {
      lock.current = false
      setPending(false)
    }
  }
  return { pending, error, run }
}

export function Feedback({ message }: { message: string }) {
  return message ? (
    <div role="alert" className="study-warning">
      <CircleAlert size={18} />
      {message}
    </div>
  ) : null
}

export function StudyDialog({
  title,
  onClose,
  children,
}: {
  title: string
  onClose: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const closeRef = useRef(onClose)
  closeRef.current = onClose
  useEffect(() => {
    const dialog = ref.current
    const before = document.activeElement
    dialog?.showModal()
    return () => {
      dialog?.close()
      if (before instanceof HTMLElement && before.isConnected) before.focus()
    }
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(event) => {
        event.preventDefault()
        closeRef.current()
      }}
      className="study-dialog"
    >
      <div className="study-dialog-head">
        <h2>{title}</h2>
        <button type="button" className="study-icon" onClick={onClose} aria-label="Fechar">
          <X size={19} />
        </button>
      </div>
      {children}
    </dialog>
  )
}
