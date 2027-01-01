import { useState } from 'react'
import { useRouter } from 'next/router'
import { Plus } from 'lucide-react'
import { DashboardLayout } from '../../components/layouts/DashboardLayout'
import { PageHeader } from '../../components/PageHeader'
import { ListRow } from '../../components/ListRow'
import { MenuSort, MoreMenu } from '../../components/MoreMenu'
import { Button, mainActionClass } from '../../components/ui/Button'
import { EmptyState } from '../../components/ui/EmptyState'
import { SearchBox } from '../../components/ui/SearchBox'
import { SkeletonTable } from '../../components/ui/Skeleton'
import { InlineAlert } from '../../components/ui/Alert'
import ClientFormModal from '../../components/ClientFormModal'
import * as api from '../../services/apiService'
import type { Client } from '../../services/apiService'
import { notify } from '../../services/notifications'
import { usePaginatedList } from '../../hooks/usePaginatedList'
import { Pagination, SortSelect, type SortOption } from '../../components/ui/Pagination'
import { useWorkspaceRole } from '../../hooks/useWorkspaceRole'
import { canManageClients } from '../../lib/permissions'
import { CLIENT_TYPES } from '../../lib/clientWords'

const SORT_OPTIONS: SortOption[] = [
  { value: '', label: 'Name (A to Z)' },
  { value: 'name', label: 'Name (Z to A)', order: 'desc' },
  { value: 'createdAt', label: 'Newest first', order: 'desc' },
  { value: 'type', label: 'Type', order: 'asc' },
]

export default function ClientsPage() {
  const router = useRouter()
  const { role } = useWorkspaceRole()
  const canManage = role !== null && canManageClients(role)
  const list = usePaginatedList<Client, api.ClientSummary>({
    fetchPage: (params, signal) => api.getClientPage({ ...params, summary: 1 }, signal),
    filterKeys: ['type'],
    sortKeys: ['name', 'rating', 'createdAt', 'type'],
  })
  const { rows: clients, loading, error: fetchError, refetch, isFiltered } = list
  const [isFormOpen, setIsFormOpen] = useState(false)
  const type = list.filters.type || 'all'

  return (
    <DashboardLayout breadcrumbs={[{ label: 'Today', href: '/dashboard' }, { label: 'Clients' }]}>
      <PageHeader
        title="Clients"
        actions={
          <>
            <MoreMenu>
              <MenuSort>
                <SortSelect
                  id="client-sort"
                  options={SORT_OPTIONS}
                  sort={list.sort}
                  order={list.order}
                  onChange={list.setSort}
                />
              </MenuSort>
              <MenuSort>
                <label className="flex items-center gap-2 text-slate-600">
                  Show
                  <select
                    aria-label="Filter by type"
                    value={type}
                    onChange={(event) => list.setFilter('type', event.target.value)}
                    className="min-h-11 min-w-0 flex-1 rounded-xl border-2 border-slate-300 bg-white px-3 text-base text-slate-900"
                  >
                    <option value="all">Every type</option>
                    {Object.entries(CLIENT_TYPES).map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
              </MenuSort>
            </MoreMenu>
            {canManage && (
              <Button
                className={mainActionClass}
                iconLeft={<Plus className="h-5 w-5" />}
                onClick={() => setIsFormOpen(true)}
              >
                New client
              </Button>
            )}
          </>
        }
      />

      {fetchError && (
        <InlineAlert
          type="error"
          title="Your clients didn’t load"
          className="mb-4"
          actionLabel="Try again"
          onAction={() => void refetch()}
        >
          {fetchError}
        </InlineAlert>
      )}

      <div className="mb-3 flex flex-wrap items-center gap-3">
        <SearchBox label="Search clients" value={list.searchInput} onChange={list.setSearchInput} />
        {type !== 'all' && (
          <Button variant="outline" size="sm" onClick={() => list.setFilter('type', 'all')}>
            Only {CLIENT_TYPES[type as Client['type']] ?? type}. Show all
          </Button>
        )}
      </div>

      {loading && clients.length === 0 ? (
        <SkeletonTable rows={5} columns={2} />
      ) : clients.length === 0 ? (
        <EmptyState
          type={isFiltered ? 'search' : 'data'}
          title={isFiltered ? 'Nothing matches' : 'No clients yet'}
          description={
            isFiltered
              ? 'Try another name, street or phone number.'
              : 'Save the places you deliver to often, and a new delivery fills in by itself.'
          }
        />
      ) : (
        <>
          {clients.map((client) => (
            <ListRow
              key={client.id}
              title={client.name}
              detail={client.address}
              middle={client.phone}
              onOpen={() => void router.push(`/clients/${client.id}`)}
            />
          ))}
          <Pagination
            className="mt-6"
            label="clients"
            page={list.page}
            pageSize={list.pageSize}
            total={list.total}
            onPageChange={list.setPage}
            onPageSizeChange={list.setPageSize}
            disabled={loading}
          />
        </>
      )}

      <ClientFormModal
        isOpen={isFormOpen}
        onClose={() => setIsFormOpen(false)}
        onSubmit={async (client) => {
          notify.success(`${client.name} added`)
          await refetch()
        }}
      />
    </DashboardLayout>
  )
}
