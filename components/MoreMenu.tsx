import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Button } from './ui/Button'

/** A "More" button for the things people need now and then, so they don't crowd the page. */
export function MoreMenu({ children, label, small = false }: { children: ReactNode; label?: string; small?: boolean }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!open) return
    const close = (event: Event) => {
      if (event instanceof KeyboardEvent ? event.key !== 'Escape' : ref.current?.contains(event.target as Node)) return
      setOpen(false)
      if (event instanceof KeyboardEvent) buttonRef.current?.focus()
    }
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', close)
    return () => {
      document.removeEventListener('mousedown', close)
      document.removeEventListener('keydown', close)
    }
  }, [open])
  return (
    <div ref={ref} className="relative">
      <Button
        ref={buttonRef}
        variant="outline"
        size={small ? 'sm' : 'md'}
        aria-label={label}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        More
      </Button>
      {/* Kept in the page while closed, so the things inside it can get ready. */}
      <div
        hidden={!open}
        className="absolute right-0 top-14 z-20 grid w-72 gap-1 rounded-2xl bg-white p-2 shadow-[0_12px_40px_#0c2f2938] [&[hidden]]:hidden"
        onClick={(event) => {
          // Clicks in a window that an item opened also arrive here; those leave the menu alone.
          if (!event.currentTarget.contains(event.target as Node)) return
          setOpen(false)
          // Before the window opens, so closing it comes back to this button.
          buttonRef.current?.focus()
        }}
      >
        {children}
      </div>
    </div>
  )
}

/** One line in the "More" menu. */
export const menuItemClass =
  'flex min-h-12 w-full items-center gap-3 rounded-[10px] px-3.5 text-left font-medium hover:bg-tint'

/** Holds the sort box in the menu. Choosing an order does not close the menu. */
export function MenuSort({ children }: { children: ReactNode }) {
  return (
    <div className="px-3.5 py-1.5" onClick={(event) => event.stopPropagation()}>
      {children}
    </div>
  )
}
