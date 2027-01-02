import type { MaintenanceTask } from './fleet'
import { localDateOnly } from './dateOnly'

const dueDay = (task: Pick<MaintenanceTask, 'dueDate'>) => String(task.dueDate).slice(0, 10)

/** Tasks still open after the day they were due. */
export function overdueTasks(tasks: MaintenanceTask[], today = localDateOnly()): MaintenanceTask[] {
  return tasks.filter((task) => !task.completed && task.dueDate && dueDay(task) < today)
}

/** Whole days since a task was due. */
export function daysOverdue(task: Pick<MaintenanceTask, 'dueDate'>, today = localDateOnly()): number {
  return Math.round((Date.parse(today) - Date.parse(dueDay(task))) / (24 * 60 * 60 * 1000))
}
