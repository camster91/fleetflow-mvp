import { useState, useEffect, useCallback } from 'react'
import { useRouter } from 'next/router'
import { Download, Plus } from 'lucide-react'
import toast from 'react-hot-toast'
import { DashboardLayout } from '../../components/layouts/DashboardLayout'
import { PageHeader } from '../../components/PageHeader'
import { MenuSort, MoreMenu, menuItemClass } from '../../components/MoreMenu'
import { SidePane } from '../../components/SidePane'
import { StopPanel } from '../../components/deliveries/StopPanel'
import { StopRow } from '../../components/deliveries/StopRow'
import { useStopActions } from '../../components/deliveries/useStopActions'
import { Button, mainActionClass } from '../../components/ui/Button'
import { EmptyState } from '../../components/ui/EmptyState'
import { FilterTabs, SearchBox } from '../../components/ui/SearchBox'
import { SkeletonTable } from '../../components/ui/Skeleton'
import { InlineAlert } from '../../components/ui/Alert'
import * as api from '../../services/apiService'
import type { Delivery } from '../../services/apiService'
import { notify } from '../../services/notifications'
import DeliveryFormModal from '../../components/DeliveryFormModal'
import BestRouteButton from '../../components/BestRouteButton'
import { usePaginatedList } from '../../hooks/usePaginatedList'
import { Pagination, SortSelect, type SortOption } from '../../components/ui/Pagination'
import { useRecordQuery } from '../../hooks/useRecordQuery'
import { useWorkspaceRole } from '../../hooks/useWorkspaceRole'
import { canManageDeliveries, canManageTeam } from '../../lib/permissions'
import { STOP_WORDS, stopKind } from '../../lib/stops'

const SORT_OPTIONS: SortOption[] = [
  { value: '', label: 'Newest first' },
  { value: 'createdAt', label: 'Oldest first', order: 'asc' },
  { value: 'scheduledTime', label: 'Time', order: 'asc' },
  { value: 'customer', label: 'Name (A to Z)', order: 'asc' },
  { value: 'status', label: 'Status', order: 'asc' },
]

/** `on-road` and `problem` each cover two statuses. */
const FILTERS = [
  { value: 'all', label: 'All' },
  { value: 'pending', label: 'Planned' },
  { value: 'on-road', label: 'On the way' },
  { value: 'problem', label: 'Problems' },
  { value: 'delivered', label: 'Delivered' },
  { value: 'cancelled', label: 'Cancelled' },
]

/** Filters that links and bookmarks can still carry, without a button of their own. */
const OTHER_FILTERS: Record<string, string> = {
  'picked-up': 'Picked up',
  'in-transit': 'On the way now',
  failed: 'Problem',
  delayed: 'Late',
}

function exportDeliveries(params: api.ListParams) {
  Promise.all([import('../../lib/csvExport'), api.getAllMatching<Delivery>('/api/deliveries', params)])
    .then(([{ downloadCSV }, rows]) =>
      downloadCSV(
        'deliveries',
        rows.map((d) => ({
          Customer: d.customer,
          Address: d.address,
          Driver: d.driver,
          Status: STOP_WORDS[stopKind(d)],
          Scheduled: d.scheduledTime || '',
          'Completed Time': d.completedTime || '',
        }))
      )
    )
    .catch((error: unknown) =>
      toast.error(error instanceof Error ? error.message : 'The spreadsheet could not be made')
    )
}

export default function DeliveriesPage() {
  const router = useRouter()
  const list = usePaginatedList<Delivery, api.DeliverySummary>({
    fetchPage: (params, signal) => api.getDeliveryPage({ ...params, summary: 1 }, signal),
    filterKeys: ['status'],
    sortKeys: ['createdAt', 'customer', 'scheduledTime', 'status'],
  })
  const { rows: deliveries, loading, error: fetchError, refetch, summary, isFiltered } = list
  const { role, loading: roleLoading } = useWorkspaceRole()
  const canManage = role !== null && canManageDeliveries(role)
  // The open stop is kept whole, so it stays open when it moves off this page of the list.
  const [opened, setOpened] = useState<Delivery | null>(null)
  const [form, setForm] = useState<{
    open: boolean
    stop?: Delivery
    prefill?: Partial<Pick<Delivery, 'status' | 'notes'>>
  }>({ open: false })
  const reload = useCallback(async () => {
    await refetch()
    setOpened(null)
  }, [refetch])
  const actions = useStopActions(reload)
  const selected = opened ? (deliveries.find((stop) => stop.id === opened.id) ?? opened) : null

  // Once it has left the list, the open stop is looked up by itself, so the panel never shows an old status.
  const strayId = opened && !loading && !deliveries.some((stop) => stop.id === opened.id) ? opened.id : null
  useEffect(() => {
    if (!strayId) return
    let active = true
    fetch(`/api/deliveries/${encodeURIComponent(strayId)}`)
      .then(async (response) => {
        if (!active) return
        if (response.ok) setOpened((await response.json()) as Delivery)
        else if (response.status === 404) setOpened(null)
      })
      .catch(() => undefined)
    return () => {
      active = false
    }
  }, [strayId, deliveries])

  // Refresh quietly every 30 seconds, and once when someone comes back to the page.
  useEffect(() => {
    const poll = () => {
      if (!document.hidden) void refetch({ background: true })
    }
    const interval = setInterval(poll, 30000)
    document.addEventListener('visibilitychange', poll)
    return () => {
      clearInterval(interval)
      document.removeEventListener('visibilitychange', poll)
    }
  }, [refetch])

  const openStop = (stop: Delivery) => {
    // A driver's own page for the stop has the buttons they need on the road.
    if (role === 'DRIVER') void router.push(`/driver/delivery/${encodeURIComponent(stop.id)}`)
    else setOpened(stop.id === opened?.id ? null : stop)
  }

  // An edit link may say what to change; the Edit button never does, since `status` is also the list's filter.
  const editFromLink = (stop: Delivery) => {
    const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value)
    const status = one(router.query.status)
    const notes = one(router.query.notes)
    setForm({
      open: true,
      stop,
      prefill: {
        ...(status && ['pending', 'in-transit', 'delivered', 'cancelled'].includes(status)
          ? { status: status as Delivery['status'] }
          : {}),
        ...(typeof notes === 'string' ? { notes: notes.slice(0, 2000) } : {}),
      },
    })
  }
  useRecordQuery({
    records: deliveries,
    // Wait for the workspace role too: edit links open the editor only for managers.
    loading: loading || roleLoading,
    resource: 'deliveries',
    // Only roles that may update deliveries get the edit form from a deep link.
    onMatch: canManage ? editFromLink : () => undefined,
    onEdit: canManage ? editFromLink : undefined,
    onUnavailable: () => toast.error('This record is unavailable or you no longer have access.'),
    // Edit links carry form prefills under list-filter names; drop them with the link.
    editPrefillKeys: ['status', 'notes'],
  })

  const filter = list.filters.status || 'all'
  const counts = summary?.byStatus
  const tabs = [
    ...FILTERS.map((item) =>
      // Counts only where they ask for something; the rest is noise.
      ['pending', 'on-road', 'problem'].includes(item.value) ? { ...item, count: counts?.[item.value] } : item
    ),
    ...(OTHER_FILTERS[filter] ? [{ value: filter, label: OTHER_FILTERS[filter] }] : []),
  ]

  return (
    <DashboardLayout breadcrumbs={[{ label: 'Today', href: '/dashboard' }, { label: 'Deliveries' }]}>
      <PageHeader
        title="Deliveries"
        actions={
          <>
            <MoreMenu>
              {canManage && <BestRouteButton />}
              <button type="button" className={menuItemClass} onClick={() => exportDeliveries(list.queryParams)}>
                <Download className="h-5 w-5" aria-hidden="true" />
                Download as a spreadsheet
              </button>
              <MenuSort>
                <SortSelect
                  id="delivery-sort"
                  options={SORT_OPTIONS}
                  sort={list.sort}
                  order={list.order}
                  onChange={list.setSort}
                />
              </MenuSort>
            </MoreMenu>
            {canManage && (
              <Button
                className={mainActionClass}
                iconLeft={<Plus className="h-5 w-5" />}
                onClick={() => setForm({ open: true })}
              >
                New delivery
              </Button>
            )}
          </>
        }
      />

      {fetchError && (
        <InlineAlert
          type="error"
          title={deliveries.length > 0 ? 'This list may be a little old' : 'Your deliveries didn’t load'}
          className="mb-4"
          actionLabel="Try again"
          onAction={() => void refetch()}
        >
          {fetchError}
        </InlineAlert>
      )}

      <div className="mb-3 grid gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <SearchBox label="Search deliveries" value={list.searchInput} onChange={list.setSearchInput} />
        </div>
        <FilterTabs options={tabs} value={filter} onChange={(value) => list.setFilter('status', value)} />
      </div>

      {loading && deliveries.length === 0 ? (
        <SkeletonTable rows={5} columns={3} />
      ) : deliveries.length === 0 ? (
        <EmptyState
          type={isFiltered ? 'search' : 'data'}
          title={isFiltered ? 'Nothing matches' : 'No deliveries yet'}
          description={
            isFiltered
              ? 'Try another word, or go back to All.'
              : canManage
                ? 'Add the first one with where it is going and what time.'
                : 'Your stops show up here as soon as they’re given to you.'
          }
        />
      ) : (
        <>
          <div>
            {deliveries.map((stop) => (
              <StopRow key={stop.id} stop={stop} showState selected={stop.id === selected?.id} onOpen={openStop} />
            ))}
          </div>
          <Pagination
            className="mt-6"
            label="deliveries"
            page={list.page}
            pageSize={list.pageSize}
            total={list.total}
            onPageChange={list.setPage}
            onPageSizeChange={list.setPageSize}
            disabled={loading}
          />
        </>
      )}

      {role !== 'DRIVER' && (
        <SidePane label="Delivery" open={!!selected} onClose={() => setOpened(null)}>
          {selected ? (
            <StopPanel
              key={selected.id}
              stop={selected}
              canManage={canManage}
              onClose={() => setOpened(null)}
              onAssign={actions.assign}
              onDeliver={actions.deliver}
              onEdit={(stop) => setForm({ open: true, stop })}
              canInvite={role !== null && canManageTeam(role)}
              onDelete={(stop) => actions.remove(stop, () => setOpened(null))}
            />
          ) : (
            <p className="text-lg text-slate-600">Pick a delivery to see its details, driver and history.</p>
          )}
        </SidePane>
      )}

      <DeliveryFormModal
        isOpen={form.open}
        onClose={() => setForm({ open: false })}
        delivery={form.stop}
        prefill={form.prefill}
        onSubmit={async (stop) => {
          notify.success(form.stop ? `${stop.customer} saved` : `${stop.customer} added`)
          await reload()
        }}
      />
    </DashboardLayout>
  )
}
