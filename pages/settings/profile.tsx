import React, { useState } from 'react'
import { useSession } from '@/lib/session'
import { SUPPORT_EMAIL } from '@/lib/support'
import { DashboardLayout } from '../../components/layouts/DashboardLayout'
import { PageHeader } from '../../components/PageHeader'
import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'
import { notify } from '../../services/notifications'

export default function ProfileSettingsPage() {
  const { data: session, update } = useSession()
  const [isLoading, setIsLoading] = useState(false)
  const [loaded, setLoaded] = useState<'waiting' | 'yes' | 'failed'>('waiting')
  const [profile, setProfile] = useState({
    name: session?.user?.name || '',
    email: session?.user?.email || '',
    phone: '',
  })

  React.useEffect(() => {
    fetch('/api/settings/profile')
      .then(async (r) => {
        if (!r.ok) throw new Error('Load failed')
        return r.json()
      })
      .then((data) => {
        if (!data?.user) throw new Error('Load failed')
        setProfile((prev) => ({
          ...prev,
          name: data.user.name ?? prev.name,
          email: data.user.email ?? prev.email,
          phone: data.user.prefs?.phone ?? prev.phone,
        }))
        setLoaded('yes')
      })
      .catch(() => setLoaded('failed'))
  }, [])

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault()
    setIsLoading(true)
    try {
      const res = await fetch('/api/settings/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: profile.name,
          // Until the saved number has loaded, an empty box doesn't mean there is none.
          ...(loaded === 'yes' || profile.phone ? { phone: profile.phone } : {}),
        }),
      })
      if (!res.ok) throw new Error('Save failed')
      await update()
      notify.success('Saved')
    } catch {
      notify.error('That didn’t save. Try again.')
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <DashboardLayout>
      <PageHeader title="Your profile" />
      <form onSubmit={handleSave} className="grid max-w-xl gap-5">
        <Input
          label="Name"
          fullWidth
          autoComplete="name"
          value={profile.name}
          onChange={(event) => setProfile({ ...profile, name: event.target.value })}
        />
        <Input
          label="Phone"
          type="tel"
          fullWidth
          autoComplete="tel"
          value={profile.phone}
          disabled={loaded === 'waiting'}
          helperText={loaded === 'failed' ? 'Your saved number didn’t load. Leave this empty to keep it.' : undefined}
          onChange={(event) => setProfile({ ...profile, phone: event.target.value })}
        />
        <Input
          label="Email"
          type="email"
          fullWidth
          value={profile.email}
          disabled
          helperText={`To change it, email ${SUPPORT_EMAIL}.`}
          readOnly
        />
        <div>
          <Button type="submit" size="lg" loading={isLoading}>
            Save changes
          </Button>
        </div>
      </form>
    </DashboardLayout>
  )
}
