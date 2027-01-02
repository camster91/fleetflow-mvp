import { useRouter } from 'next/router'
import { Button } from '@/components/ui/Button'
import { signOut } from '@/lib/session'
import { SUPPORT_EMAIL } from '@/lib/support'

export default function UnauthorizedPage() {
  const router = useRouter()

  return (
    <main className="grid min-h-dvh place-items-center bg-white p-5">
      <div className="w-full max-w-md">
        <h1 className="text-5xl font-bold leading-none tracking-[-0.045em]">You can’t open this page</h1>
        <p className="mb-7 mt-3 text-lg text-slate-600">
          Your role on this team doesn’t include it. Ask the owner or an admin if you need it.
        </p>
        <div className="flex flex-wrap gap-3">
          <Button size="lg" onClick={() => router.push('/dashboard')}>
            Go to Today
          </Button>
          <Button size="lg" variant="outline" onClick={() => void signOut({ callbackUrl: '/auth/login' })}>
            Use another account
          </Button>
        </div>
        <p className="mt-8 text-slate-500">
          Need help? Email{' '}
          <a href={`mailto:${SUPPORT_EMAIL}`} className="font-semibold text-deep underline underline-offset-4">
            {SUPPORT_EMAIL}
          </a>
          .
        </p>
      </div>
    </main>
  )
}
