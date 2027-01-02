import React, { useEffect, useState } from 'react'
import Link from 'next/link'
import { DashboardLayout } from '../../components/layouts/DashboardLayout'
import { PageHeader } from '../../components/PageHeader'
import { Button } from '../../components/ui/Button'
import { Input, Select } from '../../components/ui/Input'
import { resolveActiveTeamId } from '../../hooks/useWorkspaceRole'
import { getAllRoles } from '../../lib/permissions'
import { Plus, X } from 'lucide-react'
import { notify } from '../../services/notifications'
import { ShareLinks, type ShareLink } from '../../components/team/ShareLinks'
import { TeamRole } from '../../types'

interface InviteForm {
  email: string
  role: TeamRole
}

export default function InvitePage() {
  const [invites, setInvites] = useState<InviteForm[]>([{ email: '', role: 'DRIVER' as TeamRole }])
  const [links, setLinks] = useState<ShareLink[]>([])
  const [isLoading, setIsLoading] = useState(false)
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

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault()
    const validInvites = invites.filter((i) => validateEmail(i.email))

    if (validInvites.length === 0) {
      notify.error('Enter the person’s email address')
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

  const many = invites.filter((invite) => validateEmail(invite.email)).length > 1

  return (
    <DashboardLayout
      breadcrumbs={[
        { label: 'Today', href: '/dashboard' },
        { label: 'Team', href: '/team' },
        { label: 'Invite someone' },
      ]}
    >
      <PageHeader
        title="Invite someone"
        subtitle="You get a link to send them by text or chat. They choose their own password."
      />

      <div className="max-w-2xl">
        {links.length > 0 && <ShareLinks links={links} />}

        {noTeam ? (
          <p role="status" className="text-lg text-slate-600">
            People are invited to a team. Make or open yours on the{' '}
            <Link href="/team" className="font-semibold text-deep underline underline-offset-4">
              Team page
            </Link>{' '}
            first.
          </p>
        ) : (
          <form onSubmit={handleSubmit} noValidate className="grid gap-5">
            {invites.map((invite, index) => {
              const person = invites.length > 1 ? ` ${index + 1}` : ''
              return (
                <div key={index} className="grid items-start gap-3 sm:grid-cols-[minmax(0,1fr)_12rem_auto]">
                  <Input
                    label={`Email${person}`}
                    type="email"
                    autoComplete="off"
                    fullWidth
                    value={invite.email}
                    onChange={(event) => updateInvite(index, { email: event.target.value })}
                  />
                  <Select
                    label={`Role${person}`}
                    fullWidth
                    value={invite.role}
                    onChange={(event) => updateInvite(index, { role: event.target.value as TeamRole })}
                    options={roles.map((role) => ({ value: role.value, label: role.label }))}
                  />
                  {invites.length > 1 && (
                    <button
                      type="button"
                      aria-label={`Take out person ${index + 1}`}
                      onClick={() => removeInvite(index)}
                      className="inline-flex h-11 w-11 items-center justify-center rounded-full text-slate-600 hover:bg-tint sm:mt-10"
                    >
                      <X className="h-5 w-5" aria-hidden="true" />
                    </button>
                  )}
                  <p className="text-slate-500 sm:col-span-3">
                    {roles.find((role) => role.value === invite.role)?.description}
                  </p>
                </div>
              )
            })}
            {price && (
              <p className="text-slate-600">
                Your plan is {price}. A driver counts from your next bill after they join. Office users are free.
              </p>
            )}
            <div className="flex flex-wrap items-center gap-3">
              <Button type="submit" size="lg" loading={isLoading}>
                {many ? 'Make invite links' : 'Make an invite link'}
              </Button>
              <Button variant="ghost" onClick={addInvite} iconLeft={<Plus className="h-5 w-5" />}>
                Add another person
              </Button>
            </div>
          </form>
        )}
      </div>
    </DashboardLayout>
  )
}
