import FormModal from './FormModal'
import { Facts } from './Facts'
import { Button } from './ui/Button'
import { daysOverdue, overdueTasks } from '../lib/maintenanceDue'
import type { MaintenanceTask } from '../services/apiService'

interface Props {
  isOpen: boolean
  task: MaintenanceTask | null
  onClose: () => void
  onEdit: (task: MaintenanceTask) => void
  onComplete: (task: MaintenanceTask) => void
  /** Edit and "Mark as done" are offered only to roles that may manage maintenance. */
  canManage?: boolean
}

const day = (value?: string) =>
  value
    ? new Date(`${value.slice(0, 10)}T12:00:00`).toLocaleDateString(undefined, {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      })
    : ''

export default function MaintenanceTaskDetailModal({
  isOpen,
  task,
  onClose,
  onEdit,
  onComplete,
  canManage = true,
}: Props) {
  if (!isOpen || !task) return null
  const late = overdueTasks([task]).length > 0
  const days = daysOverdue(task)
  return (
    <FormModal isOpen onClose={onClose} title={task.type}>
      <Facts
        items={[
          ['Vehicle', task.vehicle],
          [
            'Due',
            late ? (
              <span className="text-late">
                {day(task.dueDate)}, {days} {days === 1 ? 'day' : 'days'} late
              </span>
            ) : (
              day(task.dueDate)
            ),
          ],
          ['Done', task.completed ? day(task.completedDate) || 'Yes' : ''],
          ['How urgent', task.priority === 'high' ? 'Urgent' : task.priority === 'low' ? 'It can wait' : 'Normal'],
          ['Who does the work', task.serviceProvider],
          ['Cost', task.costEstimate ? `$${Number(task.costEstimate).toFixed(2)}` : ''],
          ['How long', task.estimatedDuration],
          ['Parts', task.partsNeeded?.join(', ')],
          ['Notes', task.notes],
        ]}
      />
      {canManage && !task.completed && (
        <div className="mt-8 flex flex-wrap gap-3">
          <Button onClick={() => onComplete(task)}>Mark as done</Button>
          <Button variant="outline" onClick={() => onEdit(task)}>
            Edit
          </Button>
        </div>
      )}
    </FormModal>
  )
}
