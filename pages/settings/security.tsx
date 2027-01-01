import { useState, useEffect } from 'react'
import { useSession } from '@/lib/session'
import { useRouter } from 'next/router'
import Image from 'next/image'
import { Download } from 'lucide-react'
import FormModal from '../../components/FormModal'
import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'
import { DashboardLayout } from '../../components/layouts/DashboardLayout'
import { PageHeader } from '../../components/PageHeader'
import { confirmAction } from '../../services/notifications'

interface SecuritySettings {
  twoFactorEnabled: boolean
  lastLoginAt: string | null
}

export default function SecuritySettingsPage() {
  const { data: session, status } = useSession()
  const router = useRouter()

  const [loading, setLoading] = useState(true)
  const [securitySettings, setSecuritySettings] = useState<SecuritySettings | null>(null)
  const [show2FAModal, setShow2FAModal] = useState(false)
  const [twoFASetup, setTwoFASetup] = useState<{ secret: string; qrCode: string; backupCodes: string[] } | null>(null)
  const [twoFACode, setTwoFACode] = useState('')
  const [settingUp2FA, setSettingUp2FA] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [changingPassword, setChangingPassword] = useState(false)
  const [loggingOutEverywhere, setLoggingOutEverywhere] = useState(false)

  useEffect(() => {
    if (status === 'unauthenticated') {
      router.push('/auth/login')
      return
    }
    if (status === 'authenticated') {
      fetchSecuritySettings()
    }
  }, [status, router])

  const fetchSecuritySettings = async () => {
    try {
      const response = await fetch('/api/auth/security-settings')
      if (response.ok) {
        const data = await response.json()
        setSecuritySettings(data)
      }
    } catch (error) {
      console.error('Failed to fetch security settings:', error)
    } finally {
      setLoading(false)
    }
  }

  const changePassword = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = event.currentTarget
    setChangingPassword(true)
    setError('')
    setSuccess('')
    try {
      const response = await fetch('/api/auth/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(Object.fromEntries(new FormData(form))),
      })
      if (!response.ok) throw new Error((await response.json()).error || 'Could not change your password')
      form.reset()
      setSuccess('Password changed. Your other devices were signed out.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not change your password')
    } finally {
      setChangingPassword(false)
    }
  }

  const start2FASetup = async () => {
    setSettingUp2FA(true)
    setError('')
    try {
      const response = await fetch('/api/auth/2fa/setup', { method: 'POST' })
      if (!response.ok) {
        const data = await response.json()
        throw new Error(data.error || 'Failed to setup 2FA')
      }
      const data = await response.json()
      setTwoFASetup(data)
      setShow2FAModal(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to setup 2FA')
    } finally {
      setSettingUp2FA(false)
    }
  }

  const verifyAndEnable2FA = async () => {
    if (!twoFASetup || !twoFACode) return
    setSettingUp2FA(true)
    setError('')
    try {
      const response = await fetch('/api/auth/2fa/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: twoFACode, backupCodes: twoFASetup.backupCodes, isSetup: true }),
      })
      if (!response.ok) {
        const data = await response.json()
        throw new Error(data.error || 'Invalid code')
      }
      setSuccess('The sign-in code is on.')
      setShow2FAModal(false)
      setTwoFASetup(null)
      setTwoFACode('')
      fetchSecuritySettings()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to verify code')
    } finally {
      setSettingUp2FA(false)
    }
  }

  const disable2FA = async (code: string) => {
    setSettingUp2FA(true)
    setError('')
    try {
      const response = await fetch('/api/auth/2fa/disable', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code }),
      })
      if (!response.ok) {
        const data = await response.json()
        throw new Error(data.error || 'Failed to disable 2FA')
      }
      setSuccess('The sign-in code is off.')
      fetchSecuritySettings()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to disable 2FA')
    } finally {
      setSettingUp2FA(false)
    }
  }

  const logOutEverywhere = async () => {
    const ok = await confirmAction(
      'This signs you out on every device and browser, including this one. You will need a new sign-in code to continue.',
      'Log out everywhere'
    )
    if (!ok) return
    setLoggingOutEverywhere(true)
    setError('')
    try {
      const response = await fetch('/api/auth/logout-all', { method: 'POST' })
      if (!response.ok) {
        const data = await response.json().catch(() => ({}))
        throw new Error(data.error || 'Failed to log out other sessions')
      }
      router.push('/auth/login')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to log out other sessions')
      setLoggingOutEverywhere(false)
    }
  }

  const downloadBackupCodes = () => {
    if (!twoFASetup) return
    const content = `Stopline 2FA Backup Codes\nGenerated: ${new Date().toLocaleString()}\n\n${twoFASetup.backupCodes.join('\n')}\n\nIMPORTANT: Keep these codes in a safe place. Each code can only be used once.`
    const blob = new Blob([content], { type: 'text/plain' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'stopline-backup-codes.txt'
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
  }

  const closeSetup = () => {
    setShow2FAModal(false)
    setTwoFASetup(null)
    setTwoFACode('')
  }
  const twoFactorOn = !!securitySettings?.twoFactorEnabled
  const sectionClass = 'rounded-[22px] bg-tint p-5 sm:p-7'
  const headingClass = 'text-2xl font-bold tracking-tight text-slate-900'

  if (loading) {
    return (
      <DashboardLayout>
        <PageHeader title="Security" />
        <p role="status" className="text-slate-600">
          Loading…
        </p>
      </DashboardLayout>
    )
  }

  return (
    <DashboardLayout>
      <PageHeader title="Security" />

      <div className="grid max-w-2xl gap-6">
        {error && (
          <p role="alert" className="rounded-2xl bg-red-50 px-4 py-3 font-medium text-late">
            {error}
          </p>
        )}
        {success && (
          <p role="status" className="rounded-2xl bg-[#e2f8c8] px-4 py-3 font-medium text-deep">
            {success}
          </p>
        )}

        <section className={sectionClass}>
          <h2 className={headingClass}>Change password</h2>
          <form className="mt-4 grid gap-5" onSubmit={changePassword}>
            <Input
              fullWidth
              name="currentPassword"
              label="Current password"
              type="password"
              autoComplete="current-password"
              required
            />
            <Input
              fullWidth
              name="newPassword"
              label="New password"
              helperText="At least 10 characters."
              type="password"
              autoComplete="new-password"
              minLength={10}
              maxLength={128}
              required
            />
            <div>
              <Button type="submit" loading={changingPassword}>
                Change password
              </Button>
            </div>
          </form>
        </section>

        <section className={sectionClass}>
          <h2 className={headingClass}>Sign-in code: {twoFactorOn ? 'on' : 'off'}</h2>
          <p className="mt-1 text-slate-600">
            {twoFactorOn
              ? 'You sign in with your password and a code from your authenticator app.'
              : 'Ask for a code from an authenticator app after your password, so a stolen password is not enough.'}
          </p>
          {twoFactorOn ? (
            <form
              className="mt-4 grid max-w-sm gap-4"
              onSubmit={(event) => {
                event.preventDefault()
                disable2FA((event.currentTarget.elements.namedItem('disableCode') as HTMLInputElement).value)
              }}
            >
              <Input
                fullWidth
                name="disableCode"
                label="Authenticator code"
                helperText="The 6 digits your app shows now."
                inputMode="numeric"
                autoComplete="one-time-code"
                required
              />
              <div>
                <Button type="submit" variant="secondary" loading={settingUp2FA}>
                  Turn off
                </Button>
              </div>
            </form>
          ) : (
            <Button variant="secondary" onClick={start2FASetup} loading={settingUp2FA} className="mt-4">
              Turn on
            </Button>
          )}
        </section>

        <section className={sectionClass}>
          <h2 className={headingClass}>Lost a phone or computer?</h2>
          <p className="mt-1 text-slate-600">Sign out on every device at once, including this one.</p>
          <Button variant="secondary" onClick={logOutEverywhere} loading={loggingOutEverywhere} className="mt-4">
            Log out everywhere
          </Button>
        </section>
      </div>

      <FormModal isOpen={show2FAModal && !!twoFASetup} onClose={closeSetup} title="Turn on the sign-in code">
        {twoFASetup && (
          <form
            className="grid gap-6"
            onSubmit={(event) => {
              event.preventDefault()
              void verifyAndEnable2FA()
            }}
          >
            <div>
              <p className="text-lg">
                <strong>1.</strong> Scan this with your authenticator app.
              </p>
              <Image
                unoptimized
                src={twoFASetup.qrCode}
                alt="QR code for your authenticator app"
                width={192}
                height={192}
                className="my-3 h-48 w-48"
              />
              <p className="text-slate-600">Can’t scan it? Type this code into the app:</p>
              <code className="mt-1 block break-all rounded-xl bg-tint px-3 py-2">{twoFASetup.secret}</code>
            </div>
            <div>
              <p className="text-lg">
                <strong>2.</strong> Keep these backup codes somewhere safe. Each one works once if you lose your phone.
              </p>
              <div className="my-3 grid grid-cols-2 gap-1.5 font-mono">
                {twoFASetup.backupCodes.map((code) => (
                  <span key={code} className="rounded-lg bg-tint px-2 py-1 text-center">
                    {code}
                  </span>
                ))}
              </div>
              <Button variant="outline" onClick={downloadBackupCodes} iconLeft={<Download className="h-5 w-5" />}>
                Download the codes
              </Button>
            </div>
            <Input
              label="3. Type the code your app shows now"
              helperText="6 digits."
              fullWidth
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={twoFACode}
              onChange={(event) => setTwoFACode(event.target.value.replace(/\D/g, '').slice(0, 6))}
            />
            {error && (
              <p role="alert" className="font-medium text-late">
                {error}
              </p>
            )}
            <Button type="submit" size="lg" loading={settingUp2FA} disabled={twoFACode.length !== 6}>
              Turn on
            </Button>
          </form>
        )}
      </FormModal>
    </DashboardLayout>
  )
}
