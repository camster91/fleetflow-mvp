import { useCallback } from 'react'
import toast from 'react-hot-toast'
import * as api from '@/services/apiService'
import type { Delivery } from '@/services/apiService'
import { useConfirmDialog } from '@/components/ui/ConfirmDialog'
import { notify } from '@/services/notifications'
import { stopKind } from '@/lib/stops'

const message = (error: unknown, fallback: string) => (error instanceof Error ? error.message : fallback)

/** Say what happened and offer to take it back. */
function toastWithUndo(text: string, undo: () => Promise<void>) {
  toast(
    (t) => (
      <span className="flex items-center gap-3">
        {text}
        <button
          type="button"
          className="min-h-11 px-2 font-semibold text-go"
          onClick={() => {
            toast.dismiss(t.id)
            void undo()
          }}
        >
          Undo
        </button>
      </span>
    ),
    { duration: 6000 }
  )
}

/** Hand a stop to a driver, mark it delivered, or delete it. The first two can be undone. */
export function useStopActions(onChanged: () => void | Promise<void>) {
  const { openConfirm } = useConfirmDialog()

  const save = useCallback(
    async (id: string, change: Partial<Delivery>, fallback: string) => {
      try {
        await api.updateDelivery(id, change)
        await onChanged()
        return true
      } catch (error) {
        toast.error(message(error, fallback))
        return false
      }
    },
    [onChanged]
  )

  const assign = useCallback(
    async (stop: Delivery, driver: { id: string; name: string }) => {
      const before: Partial<Delivery> = { assignedDriverId: stop.assignedDriverId ?? null }
      const change: Partial<Delivery> = { assignedDriverId: driver.id }
      // A stop that went wrong is planned again, or the new driver would never see it.
      if (stopKind(stop) === 'problem') {
        Object.assign(before, { status: stop.status, progress: stop.progress })
        Object.assign(change, { status: 'pending', progress: 0 })
      }
      if (await save(stop.id, change, 'That driver could not be saved'))
        toastWithUndo(`${stop.customer} is with ${driver.name}`, async () => {
          await save(stop.id, before, 'That could not be undone')
        })
    },
    [save]
  )

  const deliver = useCallback(
    async (stop: Delivery) => {
      const { status, progress } = stop
      const done = { status: 'delivered' as const, progress: 100, completedTime: new Date().toISOString() }
      if (await save(stop.id, done, 'That could not be saved'))
        toastWithUndo(`${stop.customer} is delivered`, async () => {
          // An empty date clears the delivered time again.
          await save(stop.id, { status, progress, completedTime: '' }, 'That could not be undone')
        })
    },
    [save]
  )

  const remove = useCallback(
    (stop: Delivery, onDeleted: () => void) => {
      void openConfirm({
        title: 'Delete this delivery?',
        confirmLabel: 'Delete',
        variant: 'danger',
        message: `The stop at ${stop.customer} and its history will be gone for good.`,
        onConfirm: async () => {
          try {
            await api.deleteDelivery(stop.id)
            notify.success(`${stop.customer} deleted`)
            onDeleted()
            await onChanged()
          } catch (error) {
            toast.error(message(error, 'That delivery could not be deleted'))
            throw error
          }
        },
      })
    },
    [onChanged, openConfirm]
  )

  return { assign, deliver, remove }
}
