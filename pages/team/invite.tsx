import React, { useEffect, useState } from 'react'
import { useRouter } from 'next/router'
import { DashboardLayout } from '../../components/layouts/DashboardLayout'
import { PageHeader } from '../../components/PageHeader'
import { Card } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'
import { Badge } from '../../components/ui/Badge'
import { resolveActiveTeamId } from '../../hooks/useWorkspaceRole'
import { getAllRoles, getRoleDescription } from '../../lib/permissions'
import { Mail, Plus, X, Link as LinkIcon, Users, ChevronDown } from 'lucide-react'
import { notify } from '../../services/notifications'
import { ShareLinks, type ShareLink } from '../../components/team/ShareLinks'
import { TeamRole } from '../../types'

interface InviteForm {
  email: string
  role: TeamRole
}

export default function InvitePage() {
  const router = useRouter()
  const [invites, setInvites] = useState<InviteForm[]>([{ email: '', role: 'DRIVER' as TeamRole }])
  const [links, setLinks] = useState<ShareLink[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [showRoleDropdown, setShowRoleDropdown] = useState<number | null>(null)
  const [teamId, setTeamId] = useState<string | null>(null)
  const [noTeam, setNoTeam] = useState(false)
  const [price, setPrice] = useState<string | null>(null)

  useEffect(() => {
    fetch('/api/team/workspaces')
      .then(async (response) => {
        if (!response.ok) throw new Error('Unable to load workspace')
        return response.json()
      })
      .then((data) => {
        // Invitations go to the team the server treats as active (see resolveActiveTeamId).
        const active = resolveActiveTeamId(data)
        setTeamId(active)
        setNoTeam(!active)
      })
      .catch(() => notify.error('Unable to load your active workspace'))
  }, [])

  // An extra driver can cost more, so the plan is shown before anyone is invited.
  useEffect(() => {
    fetch('/api/billing')
      .then((response) => (response.ok ? response.json() : null))
      .then((billing) => setPrice(billing?.monthlyTotal ? billing.price : null))
      .catch(() => undefined)
  }, [])

  const roles = getAllRoles().filter((r) => r.value !== 'OWNER')

  const addInvite = () => {
    setInvites([...invites, { email: '', role: 'DRIVER' as TeamRole }])
  }

  const removeInvite = (index: number) => {
    setInvites(invites.filter((_, i) => i !== index))
  }

  const updateInvite = (index: number, updates: Partial<InviteForm>) => {
    setInvites(invites.map((invite, i) => (i === index ? { ...invite, ...updates } : invite)))
  }

  const validateEmail = (email: string): boolean => {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  }

  const handleSubmit = async () => {
    const validInvites = invites.filter((i) => validateEmail(i.email))

    if (validInvites.length === 0) {
      notify.error('Please enter at least one valid email address')
      return
    }
    if (!teamId) {
      notify.error('Your active workspace is still loading. Please try again.')
      return
    }

    setIsLoading(true)
    const made: ShareLink[] = []
    const remaining = new Set(validInvites)
    try {
      for (const invite of validInvites) {
        const response = await fetch('/api/team/invite', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ teamId, emails: [invite.email], role: invite.role }),
        })
        const data = await response.json()
        const result = data.results?.[0]
        if (response.ok && result?.path) {
          made.push({ kind: 'invite', email: result.email, path: result.path })
          remaining.delete(invite)
        } else {
          notify.error(`${invite.email}: ${data.errors?.[0]?.error || data.error || 'Could not invite'}`)
        }
      }
    } catch {
      notify.error('Could not finish inviting. Please try again.')
    } finally {
      // Keep whatever worked on screen: the links are needed to let people in.
      setLinks((current) => [...current.filter((old) => !made.some((link) => link.email === old.email)), ...made])
      setInvites(remaining.size > 0 ? [...remaining] : [{ email: '', role: 'DRIVER' as TeamRole }])
      setIsLoading(false)
      if (made.length > 0) window.scrollTo({ top: 0, behavior: 'smooth' })
    }
  }

  return (
    <DashboardLayout
      breadcrumbs={[{ label: 'Dashboard', href: '/' }, { label: 'Team', href: '/team' }, { label: 'Invite Members' }]}
    >
      <PageHeader title="Invite Team Members" subtitle="Add new members to your team and assign their roles" />

      {links.length > 0 && (
        <div className="max-w-2xl">
          <ShareLinks links={links} />
        </div>
      )}

      {noTeam ? (
        <div className="max-w-2xl">
          <Card>
            <p role="status" className="text-sm text-slate-700">
              Teammates are invited to a team workspace. Create or open your team on the{' '}
              <a href="/team" className="font-medium text-emerald-800 underline">
                Team page
              </a>{' '}
              first.
            </p>
          </Card>
        </div>
      ) : (
        <div className="max-w-2xl">
          <Card>
            <div className="space-y-6">
              {/* Email Inputs */}
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-3">Email Addresses</label>
                <div className="space-y-3">
                  {invites.map((invite, index) => (
                    <div key={index} className="flex flex-wrap items-end gap-3 sm:flex-nowrap">
                      <div className="w-full min-w-0 sm:w-auto sm:flex-1">
                        <Input
                          label={`Invite ${index + 1} email address`}
                          type="email"
                          placeholder="colleague@company.com"
                          value={invite.email}
                          onChange={(e) => updateInvite(index, { email: e.target.value })}
                          iconLeft={<Mail size={18} />}
                          fullWidth
                        />
                      </div>

                      <div className="relative">
                        <button
                          type="button"
                          aria-label={`Choose role for invite ${index + 1}`}
                          onClick={() => setShowRoleDropdown(showRoleDropdown === index ? null : index)}
                          className="min-h-11 px-4 py-2.5 bg-slate-50 border border-slate-300 rounded-lg text-sm font-medium text-slate-700 hover:bg-slate-100 flex items-center gap-2"
                        >
                          {roles.find((r) => r.value === invite.role)?.label}
                          <ChevronDown className="h-4 w-4" />
                        </button>

                        {showRoleDropdown === index && (
                          <>
                            <div
                              className="fixed inset-0 z-40"
                              onClick={() => setShowRoleDropdown(null)}
                              aria-hidden="true"
                            />
                            <div className="absolute left-0 mt-1 w-56 sm:left-auto sm:right-0 bg-white rounded-lg shadow-lg border border-slate-200 z-50 py-1">
                              {roles.map((role) => (
                                <button
                                  type="button"
                                  key={role.value}
                                  onClick={() => {
                                    updateInvite(index, { role: role.value })
                                    setShowRoleDropdown(null)
                                  }}
                                  className={`
                                  w-full px-4 py-2 text-left hover:bg-slate-50
                                  ${invite.role === role.value ? 'bg-blue-50' : ''}
                                `}
                                >
                                  <div className="flex items-center gap-2">
                                    <span
                                      className={`w-2 h-2 rounded-full ${role.color.split(' ')[0].replace('bg-', 'bg-opacity-100 bg-')}`}
                                    />
                                    <span className="font-medium text-slate-900">{role.label}</span>
                                  </div>
                                  <p className="text-xs text-slate-500 mt-0.5 ml-4">{role.description}</p>
                                </button>
                              ))}
                            </div>
                          </>
                        )}
                      </div>

                      {invites.length > 1 && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => removeInvite(index)}
                          className="text-red-600 hover:text-red-800"
                        >
                          <X className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                  ))}
                </div>

                <Button
                  variant="ghost"
                  size="sm"
                  onClick={addInvite}
                  className="mt-3"
                  iconLeft={<Plus className="h-4 w-4" />}
                >
                  Add another
                </Button>
              </div>

              {/* Role Summary */}
              <div className="bg-slate-50 p-4 rounded-lg">
                <h4 className="text-sm font-medium text-slate-900 mb-3">Role Permissions</h4>
                <div className="space-y-2">
                  {Array.from(new Set(invites.map((i) => i.role))).map((role) => {
                    const roleInfo = roles.find((r) => r.value === role)
                    return (
                      <div key={role} className="flex items-start gap-2 text-sm">
                        <Badge variant="default" size="sm">
                          {roleInfo?.label}
                        </Badge>
                        <span className="text-slate-600">{roleInfo?.description}</span>
                      </div>
                    )
                  })}
                </div>
              </div>

              {/* Actions */}
              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200">
                <Button variant="ghost" onClick={() => router.push('/team')}>
                  Cancel
                </Button>
                <Button
                  variant="primary"
                  onClick={handleSubmit}
                  loading={isLoading}
                  iconLeft={<LinkIcon className="h-4 w-4" />}
                >
                  Create invite links ({invites.filter((i) => validateEmail(i.email)).length})
                </Button>
              </div>
            </div>
          </Card>

          {/* Tips */}
          <div className="mt-6 flex items-start gap-3 text-sm text-slate-500">
            <Users className="h-5 w-5 shrink-0 mt-0.5" />
            <div>
              <p className="font-medium text-slate-700">Tip:</p>
              <p>
                You get a link for each person. Send it to them by text or chat, and they choose their own password.
              </p>
              {price && (
                <p className="mt-2">
                  Your plan is {price}. A driver counts from your next bill after they join. Office users are free.
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </DashboardLayout>
  )
}
