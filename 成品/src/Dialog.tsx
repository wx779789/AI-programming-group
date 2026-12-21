import { useLayoutEffect, useRef, type ReactNode } from 'react'

export function Dialog({ title, children, close }: { title: string; children: ReactNode; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return <dialog aria-labelledby="dialog-title" ref={ref} onCancel={close}
    onClick={event => { if (event.target === ref.current) close() }}>
    <article className="sheet">
      <button className="dismiss" type="button" aria-label="关闭" onClick={close}>×</button>
      <h2 id="dialog-title">{title}</h2>
      {children}
    </article>
  </dialog>
}
