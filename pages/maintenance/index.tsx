import { useCallback, useMemo, useState } from 'react'
import { CalendarDays, Download, List, Plus } from 'lucide-react'
import toast from 'react-hot-toast'
import { DashboardLayout } from '../../components/layouts/DashboardLayout'
import { PageHeader } from '../../components/PageHeader'
import { MaintenanceCalendar } from '../../components/MaintenanceCalendar'
import { MenuSort, MoreMenu, menuItemClass } from '../../components/MoreMenu'
import { VehicleTabs } from '../../components/VehicleTabs'
import { Button, mainActionClass } from '../../components/ui/Button'
import { EmptyState } from '../../components/ui/EmptyState'
import { FilterTabs, SearchBox } from '../../components/ui/SearchBox'
import { SkeletonTable } from '../../components/ui/Skeleton'
import { InlineAlert } from '../../components/ui/Alert'
import { Pagination, SortSelect, type SortOption } from '../../components/ui/Pagination'
import * as api from '../../services/apiService'
import type { MaintenanceTask, Vehicle } from '../../services/apiService'
import { notify } from '../../services/notifications'
import MaintenanceTaskFormModal from '../../components/MaintenanceTaskFormModal'
import { useConfirmDialog } from '../../components/ui/ConfirmDialog'
import MaintenanceTaskDetailModal from '../../components/MaintenanceTaskDetailModal'
import { downloadCSV } from '../../lib/csvExport'
import { localDateOnly } from '../../lib/dateOnly'
import { overdueTasks } from '../../lib/maintenanceDue'
import { useRecordQuery } from '../../hooks/useRecordQuery'
import { useDataFetch } from '../../hooks/useDataFetch'
import { usePaginatedList } from '../../hooks/usePaginatedList'
import { useWorkspaceRole } from '../../hooks/useWorkspaceRole'
import { canManageMaintenance } from '../../lib/permissions'

const SORT_OPTIONS: SortOption[] = [
  { value: '', label: 'Due first' },
  { value: 'dueDate', label: 'Due last', order: 'desc' },
  { value: 'vehicle', label: 'Vehicle (A to Z)', order: 'asc' },
  { value: 'title', label: 'Task (A to Z)', order: 'asc' },
  { value: 'createdAt', label: 'Newest first', order: 'desc' },
]

function exportTasks(params: api.ListParams) {
  api
    .getAllMatching<MaintenanceTask>('/api/maintenance', params)
    .then((rows) =>
      downloadCSV(
        'maintenance-tasks',
        rows.map((t) => ({
          Vehicle: t.vehicle,
          Type: t.type,
          'Due Date': t.dueDate,
          Priority: t.priority,
          Completed: t.completed ? 'Yes' : 'No',
          'Cost Estimate': t.costEstimate || '',
          Notes: t.notes || '',
        }))
      )
    )
    .catch((error: unknown) =>
      toast.error(error instanceof Error ? error.message : 'The spreadsheet could not be made')
    )
}

export default function MaintenancePage() {
  const [month, setMonth] = useState(new Date())
  const [view, setView] = useState<'list' | 'calendar'>('list')
  const [form, setForm] = useState<{ open: boolean; task: MaintenanceTask | null }>({ open: false, task: null })
  const [opened, setOpened] = useState<MaintenanceTask | null>(null)
  const { openConfirm } = useConfirmDialog()
  const { role, loading: roleLoading } = useWorkspaceRole()
  const canManage = role !== null && canManageMaintenance(role)
  const addTask = () => setForm({ open: true, task: null })

  // "Overdue" goes by the viewer's calendar day.
  const todayKey = localDateOnly()
  const list = usePaginatedList<MaintenanceTask, api.MaintenanceSummary>({
    fetchPage: (params, signal) => api.getMaintenancePage({ ...params, summary: 1 }, signal),
    filterKeys: ['state'],
    sortKeys: ['dueDate', 'vehicle', 'title', 'createdAt'],
    extraParams: { today: todayKey },
  })
  const { rows, summary, isFiltered, refetch: loadList } = list

  // The calendar shows every task due in the month on screen, whatever the list is filtered to.
  const monthStart = localDateOnly(new Date(month.getFullYear(), month.getMonth(), 1))
  const monthEnd = localDateOnly(new Date(month.getFullYear(), month.getMonth() + 1, 0))
  const calendar = useDataFetch<MaintenanceTask[]>(
    () => (view === 'calendar' ? api.getMaintenanceTasksDue(monthStart, monthEnd) : Promise.resolve([])),
    [],
    [view, monthStart, monthEnd]
  )
  const { refetch: loadCalendar } = calendar
  const loading = list.loading || (view === 'calendar' && calendar.loading)
  const fetchError = list.error ?? (view === 'calendar' ? calendar.error : null)

  // Vehicles only feed the form picker; technicians may not list vehicles but must still see their work.
  const { data: vehicles } = useDataFetch<Vehicle[]>(
    () => (canManage ? api.getVehicles().catch(() => [] as Vehicle[]) : Promise.resolve([])),
    [],
    [canManage]
  )

  const loadData = useCallback(async () => {
    await Promise.all([loadList(), loadCalendar()])
  }, [loadList, loadCalendar])

  const markDone = (task: MaintenanceTask) => {
    setOpened(null)
    void openConfirm({
      title: 'Is this done?',
      message: `${task.type} for ${task.vehicle} is marked as done today.`,
      confirmLabel: 'Mark as done',
      variant: 'info',
      onConfirm: async () => {
        try {
          await api.updateMaintenanceTask(task.id, { completed: true, completedDate: localDateOnly() })
          notify.success(`${task.type} done`)
          await loadData()
        } catch (error: unknown) {
          toast.error(error instanceof Error ? error.message : 'That didn’t save. Try again.')
          throw error
        }
      },
    })
  }

  const loadedTasks = useMemo(() => [...rows, ...calendar.data], [rows, calendar.data])
  useRecordQuery({
    records: loadedTasks,
    // Wait for the workspace role too: edit links open the editor only for managers.
    loading: loading || roleLoading,
    resource: 'maintenance',
    onMatch: setOpened,
    onUnavailable: () => toast.error('This record is unavailable or you no longer have access.'),
  })

  const late = new Set(overdueTasks(rows, todayKey).map((task) => task.id))
  const day = (date: string) =>
    new Date(`${date.slice(0, 10)}T12:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })

  return (
    <DashboardLayout breadcrumbs={[{ label: 'Today', href: '/dashboard' }, { label: 'Maintenance' }]}>
      <VehicleTabs />
      <PageHeader
        title="Maintenance"
        actions={
          <>
            <MoreMenu>
              <button
                type="button"
                className={menuItemClass}
                onClick={() => setView(view === 'list' ? 'calendar' : 'list')}
              >
                {view === 'list' ? (
                  <CalendarDays className="h-5 w-5" aria-hidden="true" />
                ) : (
                  <List className="h-5 w-5" aria-hidden="true" />
                )}
                {view === 'list' ? 'Show a calendar' : 'Show a list'}
              </button>
              <button
                type="button"
                className={menuItemClass}
                onClick={() => exportTasks({ ...list.queryParams, today: todayKey })}
              >
                <Download className="h-5 w-5" aria-hidden="true" />
                Download as a spreadsheet
              </button>
              <MenuSort>
                <SortSelect
                  id="maintenance-sort"
                  options={SORT_OPTIONS}
                  sort={list.sort}
                  order={list.order}
                  onChange={list.setSort}
                />
              </MenuSort>
            </MoreMenu>
            {canManage && (
              <Button className={mainActionClass} iconLeft={<Plus className="h-5 w-5" />} onClick={addTask}>
                New maintenance
              </Button>
            )}
          </>
        }
      />

      {fetchError && (
        <InlineAlert
          type="error"
          title="Your maintenance list didn’t load"
          className="mb-4"
          actionLabel="Try again"
          onAction={() => void loadData()}
        >
          {fetchError}
        </InlineAlert>
      )}

      {view === 'calendar' ? (
        <>
          <MaintenanceCalendar
            month={month}
            onMonthChange={setMonth}
            tasks={calendar.data}
            loading={calendar.loading}
            onOpen={setOpened}
          />
          <Button variant="outline" className="mt-5" onClick={() => setView('list')}>
            Back to the list
          </Button>
        </>
      ) : (
        <>
          <div className="mb-3 grid gap-3">
            <SearchBox label="Search maintenance tasks" value={list.searchInput} onChange={list.setSearchInput} />
            <FilterTabs
              options={[
                { value: 'all', label: 'All' },
                { value: 'overdue', label: 'Overdue', count: summary?.overdue },
                { value: 'upcoming', label: 'Coming up' },
                { value: 'completed', label: 'Done' },
              ]}
              value={list.filters.state || 'all'}
              onChange={(value) => list.setFilter('state', value)}
            />
          </div>
          {list.loading && rows.length === 0 ? (
            <SkeletonTable rows={4} columns={3} />
          ) : rows.length === 0 ? (
            <EmptyState
              type={isFiltered ? 'search' : 'data'}
              title={isFiltered ? 'Nothing matches' : 'No maintenance yet'}
              description={
                isFiltered
                  ? 'Try another word, or go back to All.'
                  : canManage
                    ? 'Add the next oil change or tire swap, and Today reminds you when it’s late.'
                    : 'Work on your vehicle shows up here once it’s planned.'
              }
            />
          ) : (
            <>
              <ul>
                {rows.map((task) => (
                  <li key={task.id} className="-mx-3.5 flex items-center gap-2 rounded-2xl px-3.5 hover:bg-tint">
                    <button
                      type="button"
                      onClick={() => setOpened(task)}
                      className="grid min-h-[72px] min-w-0 flex-1 grid-cols-[5.1rem_minmax(0,1fr)] items-center gap-3 py-3 text-left"
                    >
                      <span
                        className={`text-[1.15rem] ${late.has(task.id) ? 'font-semibold text-late' : task.completed ? 'text-slate-500' : 'font-semibold'}`}
                      >
                        {day(task.dueDate)}
                      </span>
                      <span className="min-w-0">
                        <span
                          className={`block truncate text-[1.15rem] leading-snug ${task.completed ? 'text-slate-500' : 'font-semibold'}`}
                        >
                          {task.type}
                        </span>
                        <span className="block truncate text-base leading-snug text-slate-500">
                          {late.has(task.id) && <span className="text-late">Late, </span>}
                          {task.vehicle}
                          {!task.completed && task.priority === 'high' && ', urgent'}
                        </span>
                      </span>
                    </button>
                    {task.completed ? (
                      <span className="text-slate-500">Done</span>
                    ) : (
                      canManage && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => markDone(task)}
                          aria-label={`Mark ${task.type} for ${task.vehicle} as done`}
                        >
                          Mark done
                        </Button>
                      )
                    )}
                  </li>
                ))}
              </ul>
              <Pagination
                className="mt-6"
                label="tasks"
                page={list.page}
                pageSize={list.pageSize}
                total={list.total}
                onPageChange={list.setPage}
                onPageSizeChange={list.setPageSize}
                disabled={list.loading}
              />
            </>
          )}
        </>
      )}

      <MaintenanceTaskDetailModal
        isOpen={!!opened}
        task={opened}
        onClose={() => setOpened(null)}
        onEdit={(task) => {
          setOpened(null)
          setForm({ open: true, task })
        }}
        onComplete={markDone}
        canManage={canManage}
      />
      {canManage && (
        <MaintenanceTaskFormModal
          isOpen={form.open}
          task={form.task}
          onClose={() => setForm({ open: false, task: null })}
          onSubmit={async (task) => {
            notify.success(form.task ? `${task.type} saved` : `${task.type} added`)
            await loadData()
          }}
          vehicles={vehicles}
        />
      )}
    </DashboardLayout>
  )
}
