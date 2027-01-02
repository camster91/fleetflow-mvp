import { useState } from 'react'
import { useRouter } from 'next/router'
import { Download, Plus } from 'lucide-react'
import toast from 'react-hot-toast'
import { DashboardLayout } from '../../components/layouts/DashboardLayout'
import { PageHeader } from '../../components/PageHeader'
import { ListRow } from '../../components/ListRow'
import { MenuSort, MoreMenu, menuItemClass } from '../../components/MoreMenu'
import { VehicleTabs } from '../../components/VehicleTabs'
import { Button, mainActionClass } from '../../components/ui/Button'
import { EmptyState } from '../../components/ui/EmptyState'
import { FilterTabs, SearchBox } from '../../components/ui/SearchBox'
import { SkeletonTable } from '../../components/ui/Skeleton'
import { InlineAlert } from '../../components/ui/Alert'
import * as api from '../../services/apiService'
import type { Vehicle } from '../../services/apiService'
import { notify } from '../../services/notifications'
import VehicleFormModal from '../../components/VehicleFormModal'
import VehicleDetailModal from '../../components/VehicleDetailModal'
import { useConfirmDialog } from '../../components/ui/ConfirmDialog'
import { usePaginatedList } from '../../hooks/usePaginatedList'
import { Pagination, SortSelect, type SortOption } from '../../components/ui/Pagination'
import { useRecordQuery } from '../../hooks/useRecordQuery'
import { useWorkspaceRole } from '../../hooks/useWorkspaceRole'
import { canManageVehicles } from '../../lib/permissions'
import { VEHICLE_STATUS, vehicleKind } from '../../lib/vehicleWords'

const SORT_OPTIONS: SortOption[] = [
  { value: '', label: 'Oldest first' },
  { value: 'createdAt', label: 'Newest first', order: 'desc' },
  { value: 'name', label: 'Name (A to Z)', order: 'asc' },
  { value: 'name', label: 'Name (Z to A)', order: 'desc' },
  { value: 'status', label: 'Status', order: 'asc' },
  { value: 'mileage', label: 'Most mileage', order: 'desc' },
  { value: 'mileage', label: 'Least mileage', order: 'asc' },
]

const FILTERS = [
  { value: 'all', label: 'All' },
  ...Object.entries(VEHICLE_STATUS).map(([value, label]) => ({ value, label })),
]

function exportVehicles(params: api.ListParams) {
  Promise.all([import('../../lib/csvExport'), api.getAllMatching<Vehicle>('/api/vehicles', params)])
    .then(([{ downloadCSV }, rows]) =>
      downloadCSV(
        'vehicles',
        rows.map((v) => ({
          Name: v.name,
          Driver: v.driver || '',
          Status: v.status,
          Location: v.location || '',
          Mileage: v.mileage || 0,
        }))
      )
    )
    .catch((error: unknown) =>
      toast.error(error instanceof Error ? error.message : 'The spreadsheet could not be made')
    )
}

export default function VehiclesPage() {
  const router = useRouter()
  const list = usePaginatedList<Vehicle, api.VehicleSummary>({
    fetchPage: (params, signal) => api.getVehiclePage({ ...params, summary: 1 }, signal),
    filterKeys: ['status'],
    sortKeys: ['name', 'status', 'mileage', 'createdAt'],
  })
  const { rows: vehicles, loading, error: fetchError, refetch, isFiltered } = list
  const [form, setForm] = useState<{ open: boolean; vehicle: Vehicle | null }>({ open: false, vehicle: null })
  const [opened, setOpened] = useState<Vehicle | null>(null)
  const { openConfirm } = useConfirmDialog()
  const { role, loading: roleLoading } = useWorkspaceRole()
  const canManage = role !== null && canManageVehicles(role)
  const addVehicle = () => setForm({ open: true, vehicle: null })

  const handleEdit = (vehicle: Vehicle) => {
    const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value)
    const status = one(router.query.status)
    const mileage = one(router.query.mileage)
    setOpened(null)
    setForm({
      open: true,
      vehicle: {
        ...vehicle,
        status:
          status && ['active', 'inactive', 'delayed'].includes(status) ? (status as Vehicle['status']) : vehicle.status,
        mileage: mileage && /^\d+$/.test(mileage) ? Number(mileage) : vehicle.mileage,
      },
    })
  }

  useRecordQuery({
    records: vehicles,
    // Wait for the workspace role too: edit links open the editor only for managers.
    loading: loading || roleLoading,
    resource: 'vehicles',
    onMatch: setOpened,
    onEdit: canManage ? handleEdit : undefined,
    onUnavailable: () => toast.error('This record is unavailable or you no longer have access.'),
    // Edit links carry form prefills under list-filter names; drop them with the link.
    editPrefillKeys: ['status', 'mileage'],
  })

  const handleDelete = (vehicle: Vehicle) => {
    void openConfirm({
      title: 'Delete this vehicle?',
      message: `${vehicle.name} is removed for everyone. You can’t undo this.`,
      confirmLabel: 'Delete',
      variant: 'danger',
      onConfirm: async () => {
        try {
          await api.deleteVehicle(vehicle.id)
          notify.success(`${vehicle.name} deleted`)
          setOpened(null)
          await refetch()
        } catch (error: unknown) {
          toast.error(error instanceof Error ? error.message : 'That didn’t delete. Try again.')
          throw error
        }
      },
    })
  }

  return (
    <DashboardLayout breadcrumbs={[{ label: 'Today', href: '/dashboard' }, { label: 'Vehicles' }]}>
      <VehicleTabs />
      <PageHeader
        title="Vehicles"
        actions={
          <>
            <MoreMenu>
              <button type="button" className={menuItemClass} onClick={() => exportVehicles(list.queryParams)}>
                <Download className="h-5 w-5" aria-hidden="true" />
                Download as a spreadsheet
              </button>
              <MenuSort>
                <SortSelect
                  id="vehicle-sort"
                  options={SORT_OPTIONS}
                  sort={list.sort}
                  order={list.order}
                  onChange={list.setSort}
                />
              </MenuSort>
            </MoreMenu>
            {canManage && (
              <Button className={mainActionClass} iconLeft={<Plus className="h-5 w-5" />} onClick={addVehicle}>
                New vehicle
              </Button>
            )}
          </>
        }
      />

      {fetchError && (
        <InlineAlert
          type="error"
          title="Your vehicles didn’t load"
          className="mb-4"
          actionLabel="Try again"
          onAction={() => void refetch()}
        >
          {fetchError}
        </InlineAlert>
      )}

      <div className="mb-3 grid gap-3">
        <SearchBox label="Search vehicles" value={list.searchInput} onChange={list.setSearchInput} />
        <FilterTabs
          options={FILTERS}
          value={list.filters.status || 'all'}
          onChange={(value) => list.setFilter('status', value)}
        />
      </div>

      {loading && vehicles.length === 0 ? (
        <SkeletonTable rows={4} columns={3} />
      ) : vehicles.length === 0 ? (
        <EmptyState
          type={isFiltered ? 'search' : 'data'}
          title={isFiltered ? 'Nothing matches' : 'No vehicles yet'}
          description={
            isFiltered
              ? 'Try another word, or go back to All.'
              : canManage
                ? 'Add a van or truck to keep track of who drives it and when it needs a service.'
                : 'The vehicle you drive shows up here once it’s given to you.'
          }
        />
      ) : (
        <>
          {vehicles.map((vehicle) => (
            <ListRow
              key={vehicle.id}
              title={vehicle.name}
              detail={[vehicleKind(vehicle), vehicle.location].filter(Boolean).join(', ')}
              middle={vehicle.driver || 'No driver'}
              end={
                vehicle.maintenanceDue ? (
                  <span className="font-semibold text-late">Needs a service</span>
                ) : vehicle.status !== 'active' ? (
                  <span className="text-slate-500">{VEHICLE_STATUS[vehicle.status]}</span>
                ) : (
                  <span className="text-slate-600 sm:hidden">{vehicle.driver || 'No driver'}</span>
                )
              }
              onOpen={() => setOpened(vehicle)}
            />
          ))}
          <Pagination
            className="mt-6"
            label="vehicles"
            page={list.page}
            pageSize={list.pageSize}
            total={list.total}
            onPageChange={list.setPage}
            onPageSizeChange={list.setPageSize}
            disabled={loading}
          />
        </>
      )}

      <VehicleFormModal
        isOpen={form.open}
        onClose={() => setForm({ open: false, vehicle: null })}
        vehicle={form.vehicle}
        onSubmit={async (vehicle) => {
          notify.success(form.vehicle ? `${vehicle.name} saved` : `${vehicle.name} added`)
          await refetch()
        }}
      />
      <VehicleDetailModal
        isOpen={!!opened}
        onClose={() => setOpened(null)}
        vehicle={opened}
        onEdit={canManage && opened ? () => handleEdit(opened) : undefined}
        onDelete={canManage && opened ? () => handleDelete(opened) : undefined}
      />
    </DashboardLayout>
  )
}
