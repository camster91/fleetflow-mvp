import { X } from 'lucide-react'
import { ReactNode, useEffect, useRef, useId } from 'react'
import { createPortal } from 'react-dom'

interface FormModalProps {
  isOpen: boolean
  onClose: () => void
  title: string
  children: ReactNode
  size?: 'sm' | 'md' | 'lg' | 'xl'
}

export default function FormModal({ isOpen, onClose, title, children, size = 'md' }: FormModalProps) {
  const modalRef = useRef<HTMLDivElement>(null)
  const titleId = useId()

  // Escape key handler
  useEffect(() => {
    if (!isOpen) return
    const handleKeyDown = (e: KeyboardEvent) => {
      // A question on top of the form closes first.
      if (e.key === 'Escape' && !document.querySelector('[role="alertdialog"]')) onClose()
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, onClose])

  // Focus trap
  useEffect(() => {
    if (!isOpen || !modalRef.current) return

    const modal = modalRef.current
    const focusableSelector =
      'a[href], button:not([disabled]), textarea, input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'
    const previouslyFocused = document.activeElement as HTMLElement

    // Focus first focusable element
    // Start in the first box, not on the Close button.
    const firstFocusable =
      modal.querySelector<HTMLElement>('input:not([disabled]):not([type="radio"]), select, textarea') ??
      modal.querySelector<HTMLElement>(focusableSelector)
    firstFocusable?.focus()

    const handleTab = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return
      const focusableEls = modal.querySelectorAll<HTMLElement>(focusableSelector)
      if (focusableEls.length === 0) return
      const first = focusableEls[0]
      const last = focusableEls[focusableEls.length - 1]

      if (e.shiftKey) {
        if (document.activeElement === first) {
          e.preventDefault()
          last.focus()
        }
      } else {
        if (document.activeElement === last) {
          e.preventDefault()
          first.focus()
        }
      }
    }

    document.addEventListener('keydown', handleTab)
    return () => {
      document.removeEventListener('keydown', handleTab)
      previouslyFocused?.focus()
    }
  }, [isOpen])

  if (!isOpen) return null

  const sizeClasses = {
    sm: 'max-w-md',
    md: 'max-w-lg',
    lg: 'max-w-2xl',
    xl: 'max-w-4xl',
  }

  // On <body>, so it shows even when it was opened from a menu that has since closed.
  return createPortal(
    <div className="fixed inset-0 z-50 overflow-y-auto" role="dialog" aria-modal="true" aria-labelledby={titleId}>
      {/* Backdrop */}
      <div className="fixed inset-0 bg-deep/60" onClick={onClose} />

      {/* Modal */}
      <div className="flex min-h-full items-end justify-center sm:items-center sm:p-4">
        <div
          ref={modalRef}
          className={`relative w-full ${sizeClasses[size]} rounded-t-[26px] bg-white sm:rounded-[26px]`}
        >
          {/* Header */}
          <div className="flex items-start justify-between px-5 pt-6 sm:px-8 sm:pt-8">
            <h2 id={titleId} className="text-[2rem] font-bold leading-tight tracking-[-0.035em] text-gray-900">
              {title}
            </h2>
            <button
              onClick={onClose}
              className="-mr-2 grid h-11 w-11 shrink-0 place-items-center rounded-full text-slate-700 hover:bg-tint"
              aria-label="Close"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Content */}
          <div className="px-5 pb-7 pt-5 sm:px-8 sm:pb-8">{children}</div>
        </div>
      </div>
    </div>,
    document.body
  )
}
