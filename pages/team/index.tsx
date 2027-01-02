import React, { useState, useEffect } from 'react'
import { useRouter } from 'next/router'
import { DashboardLayout } from '../../components/layouts/DashboardLayout'
import { PageHeader } from '../../components/PageHeader'
import { MoreMenu, menuItemClass } from '../../components/MoreMenu'
import { Button, mainActionClass } from '../../components/ui/Button'
import { InlineAlert } from '../../components/ui/Alert'
import { EmptyState } from '../../components/ui/EmptyState'
import { SearchBox } from '../../components/ui/SearchBox'
import { SkeletonTable } from '../../components/ui/Skeleton'
import { TeamRole, InvitationStatus } from '../../types'
import { KeyRound, Link as LinkIcon, Plus, UserX } from 'lucide-react'
import { notify, confirmAction } from '../../services/notifications'
import { canManageTeam, canViewTeam, getAssignableRoles, getRoleDisplayName } from '../../lib/permissions'
import { resolveActiveTeamId, useWorkspaceRole } from '../../hooks/useWorkspaceRole'
import { ShareLinks, type ShareLink } from '../../components/team/ShareLinks'
import { TeamWorkspaceSetup } from '../../components/team/TeamWorkspaceSetup'

interface TeamMember {
  id: string
  role: TeamRole
  status: InvitationStatus
  invitedAt: string
  joinedAt: string | null
  user: {
    id: string
    name: string | null
    email: string
    image: string | null
  } | null
  invitedByUser: {
    name: string | null
    email: string
  } | null
  isSelf?: boolean
  isOwner?: boolean
}

export default function TeamPage() {
  const router = useRouter()
  const [members, setMembers] = useState<TeamMember[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [searchQuery, setSearchQuery] = useState('')
  const [listForbidden, setListForbidden] = useState(false)
  const [listFailed, setListFailed] = useState(false)
  // null while loading. teamId follows the server's rule (resolveActiveTeamId): null means the
  // personal workspace (no teams yet) or that one of several teams still has to be chosen.
  const [workspace, setWorkspace] = useState<{
    teamId: string | null
    workspaces: { id: string; name: string; role?: string }[]
  } | null>(null)
  const [shareLink, setShareLink] = useState<ShareLink | null>(null)
  const [workspaceError, setWorkspaceError] = useState(false)

  useEffect(() => {
    fetch('/api/team/workspaces')
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error('failed'))))
      .then((data) => setWorkspace({ teamId: resolveActiveTeamId(data), workspaces: data.workspaces ?? [] }))
      .catch(() => setWorkspaceError(true))
  }, [])
  const needsWorkspaceSetup = workspace !== null && workspace.teamId === null

  // Controls follow the caller's real role in the active workspace; the APIs
  // enforce the same rules. Nothing is offered until the role is known.
  const { role: currentUserRole, loading: roleLoading } = useWorkspaceRole()
  const canManage = currentUserRole !== null && canManageTeam(currentUserRole)
  const assignableRoles = currentUserRole ? getAssignableRoles(currentUserRole) : []
  // Ownership needs a dedicated transfer, and admins are peers: only the owner
  // may change or remove an admin.
  const canEditMember = (member: TeamMember) =>
    canManage && member.role !== 'OWNER' && !member.isOwner && (currentUserRole === 'OWNER' || member.role !== 'ADMIN')
  const roleOptions = (member: TeamMember) =>
    assignableRoles.includes(member.role) ? assignableRoles : [member.role, ...assignableRoles]

  useEffect(() => {
    if (roleLoading) return
    // Roles without team visibility are not sent the member list at all.
    if (currentUserRole && !canViewTeam(currentUserRole)) {
      setListForbidden(true)
      setIsLoading(false)
      return
    }
    fetchMembers()
  }, [roleLoading, currentUserRole])

  const fetchMembers = async () => {
    setIsLoading(true)
    setListFailed(false)
    try {
      const r = await fetch('/api/team')
      if (r.ok) setMembers(await r.json())
      else if (r.status === 403) setListForbidden(true)
      else setListFailed(true)
    } catch {
      setListFailed(true)
    } finally {
      setIsLoading(false)
    }
  }

  const handleChangeRole = async (memberId: string, newRole: TeamRole) => {
    try {
      const r = await fetch('/api/team', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ memberId, role: newRole }),
      })
      if (r.ok) {
        setMembers((prev) => prev.map((m) => (m.id === memberId ? { ...m, role: newRole } : m)))
        notify.success('Role changed')
      } else notify.error('The role didn’t change. Try again.')
    } catch {
      notify.error('The role didn’t change. Try again.')
    }
  }

  const handleRemoveMember = async (memberId: string, name: string) => {
    const ok = await confirmAction(`${name} can’t open your workspace any more.`, 'Remove from the team?')
    if (!ok) return
    try {
      const r = await fetch('/api/team', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ memberId }),
      })
      if (r.ok) {
        setMembers((prev) => prev.filter((m) => m.id !== memberId))
        notify.success(`${name} removed`)
      } else notify.error('That didn’t work. Try again.')
    } catch {
      notify.error('That didn’t work. Try again.')
    }
  }

  const handleGetLink = async (memberId: string) => {
    try {
      const r = await fetch('/api/team/member-link', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ memberId }),
      })
      const data = await r.json()
      if (!r.ok) return notify.error(data.error || 'Could not make a link')
      setShareLink(data)
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } catch {
      notify.error('Could not make a link')
    }
  }

  const search = searchQuery.trim().toLowerCase()
  const shown = members.filter(
    ({ user }) => !search || `${user?.name ?? ''} ${user?.email ?? ''}`.toLowerCase().includes(search)
  )
  const nameOf = (member: TeamMember) => member.user?.name || member.user?.email || 'This person'

  return (
    <DashboardLayout breadcrumbs={[{ label: 'Today', href: '/dashboard' }, { label: 'Team' }]}>
      <PageHeader
        title="Team"
        actions={
          canManage &&
          workspace?.teamId && (
            <Button
              className={mainActionClass}
              onClick={() => router.push('/team/invite')}
              iconLeft={<Plus className="h-5 w-5" />}
            >
              Invite someone
            </Button>
          )
        }
      />

      {shareLink && <ShareLinks links={[shareLink]} />}

      {workspaceError ? (
        <InlineAlert
          type="error"
          title="Your workspaces didn’t load"
          actionLabel="Try again"
          onAction={() => window.location.reload()}
        >
          Check your connection and try again.
        </InlineAlert>
      ) : needsWorkspaceSetup ? (
        <TeamWorkspaceSetup workspaces={workspace.workspaces} />
      ) : listForbidden ? (
        <p role="status" className="max-w-xl text-lg text-slate-600">
          {currentUserRole ? `As a ${getRoleDisplayName(currentUserRole).toLowerCase()}, you` : 'You'} can’t see the
          team list. Ask the owner or an admin if something on the team needs to change.
        </p>
      ) : listFailed ? (
        <InlineAlert
          type="error"
          title="Your team didn’t load"
          actionLabel="Try again"
          onAction={() => void fetchMembers()}
        >
          Check your connection and try again.
        </InlineAlert>
      ) : isLoading ? (
        <SkeletonTable rows={4} columns={3} />
      ) : (
        <>
          {/* A short list is quicker to read than to search. */}
          {(members.length > 8 || searchQuery) && (
            <div className="mb-3">
              <SearchBox label="Search your team" value={searchQuery} onChange={setSearchQuery} />
            </div>
          )}
          {shown.length === 0 && (
            <EmptyState
              type={search ? 'search' : 'data'}
              title={search ? 'Nobody matches' : 'Just you so far'}
              description={
                search ? 'Try another name or email.' : 'Invite your drivers, and they see their stops on their phone.'
              }
            />
          )}
          <ul>
            {shown.map((member) => {
              const pending = member.status === 'PENDING'
              const editable = canEditMember(member)
              return (
                <li key={member.id} className="flex min-h-[72px] flex-wrap items-center gap-x-4 gap-y-2 py-3">
                  <div className="min-w-0 flex-1 basis-52">
                    <p className="truncate text-[1.15rem] font-semibold leading-snug">
                      {nameOf(member)}
                      {member.isSelf && <span className="font-normal text-slate-500"> (you)</span>}
                    </p>
                    <p className="truncate text-base leading-snug text-slate-500">
                      {member.user?.name ? member.user.email : ''}
                      {pending &&
                        `${member.user?.name ? ', i' : 'I'}nvited ${new Date(member.invitedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}, hasn’t joined yet`}
                    </p>
                  </div>
                  {editable ? (
                    <select
                      aria-label={`Role for ${nameOf(member)}`}
                      value={member.role}
                      onChange={(event) => handleChangeRole(member.id, event.target.value as TeamRole)}
                      className="ml-auto min-h-11 rounded-xl border-2 border-slate-300 bg-white px-3"
                    >
                      {roleOptions(member).map((option) => (
                        <option key={option} value={option}>
                          {getRoleDisplayName(option)}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <span className="text-slate-600">{getRoleDisplayName(member.role)}</span>
                  )}
                  {editable && (
                    <MoreMenu small label={`More for ${nameOf(member)}`}>
                      <button type="button" className={menuItemClass} onClick={() => handleGetLink(member.id)}>
                        {pending ? (
                          <LinkIcon className="h-5 w-5" aria-hidden="true" />
                        ) : (
                          <KeyRound className="h-5 w-5" aria-hidden="true" />
                        )}
                        {pending ? 'Get the invite link' : 'Get a new password link'}
                      </button>
                      <button
                        type="button"
                        className={`${menuItemClass} text-late`}
                        onClick={() => handleRemoveMember(member.id, nameOf(member))}
                      >
                        <UserX className="h-5 w-5" aria-hidden="true" />
                        Remove from the team
                      </button>
                    </MoreMenu>
                  )}
                </li>
              )
            })}
          </ul>
        </>
      )}
    </DashboardLayout>
  )
}
