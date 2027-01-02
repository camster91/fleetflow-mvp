import type { ReactNode } from 'react'
import { useEffect, useState } from 'react'
import Head from 'next/head'
import { useRouter } from 'next/router'
import { useSession } from '@/lib/session'
import { AuthLayout } from '../../components/layouts/AuthLayout'
import { Button } from '../../components/ui/Button'

interface InviteDetails {
  teamName: string
  invitedBy: string
  role: string
  expiresAt: string
}

const Screen = ({ title, children }: { title: string; children?: ReactNode }) => (
  <AuthLayout>
    <Head>
      <title>Join a team | Stopline</title>
    </Head>
    <h1 className="text-balance text-5xl font-bold leading-none tracking-[-0.045em]">{title}</h1>
    {children}
  </AuthLayout>
)

export default function AcceptInvitePage() {
  const router = useRouter()
  const { token } = router.query
  const { status } = useSession()
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [invite, setInvite] = useState<InviteDetails | null>(null)
  const [isAccepting, setIsAccepting] = useState(false)
  const [isAccepted, setIsAccepted] = useState(false)

  useEffect(() => {
    if (!token || typeof token !== 'string') return
    fetch(`/api/team/invite-details?token=${encodeURIComponent(token)}`)
      .then(async (r) => {
        if (!r.ok) {
          const d = await r.json().catch(() => ({}))
          setError(d.error || 'We could not find this invitation, or it has expired')
        } else {
          const d = await r.json()
          setInvite({
            teamName: d.invite.teamName,
            invitedBy: d.invite.invitedBy,
            role: d.invite.role,
            expiresAt: d.invite.expiresAt,
          })
          if (d.invite.isExpired) setError('This invitation has expired')
        }
      })
      .catch(() => setError('The invitation did not load. Check your connection and try again'))
      .finally(() => setIsLoading(false))
  }, [token])

  const handleAccept = async () => {
    setIsAccepting(true)
    try {
      const response = await fetch('/api/team/accept-invite', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          invitationId: token,
          accept: true,
        }),
      })

      if (response.ok) {
        setIsAccepted(true)
        setTimeout(() => {
          router.push('/')
        }, 2000)
      } else {
        const data = await response.json()
        setError(data.error || 'You could not be added to the team')
      }
    } catch {
      setError('Something went wrong. Please try again')
    } finally {
      setIsAccepting(false)
    }
  }

  const handleDecline = async () => {
    try {
      await fetch('/api/team/accept-invite', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          invitationId: token,
          accept: false,
        }),
      })
      router.push('/')
    } catch {
      setError('That did not go through. Please try again')
    }
  }

  if (isLoading) {
    return (
      <AuthLayout>
        <p role="status" className="text-lg text-slate-600">
          Opening your invitation…
        </p>
      </AuthLayout>
    )
  }

  if (error) {
    return (
      <Screen title="This invitation doesn’t work">
        <p role="alert" className="mb-7 mt-3 text-lg text-slate-600">
          {error.replace(/\.$/, '')}. Ask the person who invited you for a new link.
        </p>
        <Button size="lg" onClick={() => router.push('/')}>
          Go to Stopline
        </Button>
      </Screen>
    )
  }

  if (isAccepted) {
    return (
      <Screen title={`You’re in ${invite?.teamName}`}>
        <p role="status" className="mt-3 text-lg text-slate-600">
          Opening your day…
        </p>
      </Screen>
    )
  }

  const signedIn = status !== 'unauthenticated'

  return (
    <Screen title={`Join ${invite?.teamName}`}>
      <p className="mb-7 mt-3 text-lg text-slate-600">
        {invite?.invitedBy} invited you. Your role will be {invite?.role.toLowerCase()}.
      </p>
      {signedIn ? (
        <div className="flex flex-col gap-3">
          <Button size="lg" fullWidth onClick={handleAccept} loading={isAccepting}>
            Join the team
          </Button>
          <Button size="lg" variant="ghost" fullWidth onClick={handleDecline} disabled={isAccepting}>
            No thanks
          </Button>
        </div>
      ) : (
        <Button
          size="lg"
          fullWidth
          onClick={() => router.push(`/auth/login?callbackUrl=${encodeURIComponent(router.asPath)}`)}
        >
          Sign in to join
        </Button>
      )}
    </Screen>
  )
}
