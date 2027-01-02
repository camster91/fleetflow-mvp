import { useEffect, useRef, type ReactNode } from 'react'

/**
 * The right-hand panel on a computer. On a phone or tablet it stays away until something is open, then slides
 * up as a sheet. The page's <main> makes room for it through the data-pane attribute.
 */
export function SidePane({
  label,
  open,
  onClose,
  children,
}: {
  label: string
  open: boolean
  onClose: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLElement>(null)
  useEffect(() => {
    if (!open) return
    const before = document.activeElement as HTMLElement | null
    ref.current?.focus({ preventScroll: true })
    const onKey = (event: KeyboardEvent) => {
      // A form or question opened on top of the panel closes first.
      if (event.key === 'Escape' && !document.querySelector('[aria-modal="true"]')) onClose()
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      before?.focus?.({ preventScroll: true })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- opening and closing is all that moves the focus
  }, [open])

  return (
    <>
      {open && (
        <div className="fixed inset-0 z-40 bg-deep/60 min-[1100px]:hidden" onClick={onClose} aria-hidden="true" />
      )}
      <aside
        ref={ref}
        data-pane
        aria-label={label}
        tabIndex={-1}
        className={`${open ? 'block' : 'hidden'} fixed inset-x-0 bottom-0 z-40 max-h-[88dvh] overflow-y-auto rounded-t-[26px] bg-white px-5 pb-8 pt-6 outline-none min-[1100px]:inset-x-auto min-[1100px]:inset-y-0 min-[1100px]:right-0 min-[1100px]:z-10 min-[1100px]:block min-[1100px]:max-h-none min-[1100px]:w-[390px] min-[1100px]:rounded-none min-[1100px]:bg-tint min-[1100px]:px-7 min-[1100px]:pt-9`}
      >
        {children}
      </aside>
    </>
  )
}
