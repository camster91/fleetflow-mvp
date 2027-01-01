import { useRouter } from 'next/router'
import Link from 'next/link'
import { AuthLayout } from '../../components/layouts/AuthLayout'
import { SUPPORT_EMAIL } from '../../lib/support'

const errorMessages: Record<string, { title: string; message: string }> = {
  default: {
    title: 'Sign-in didn’t work',
    message: 'Something went wrong on the way in. Please try again.',
  },
  Configuration: {
    title: 'Something is wrong on our side',
    message: 'Please try again in a few minutes, or email us.',
  },
  AccessDenied: {
    title: 'You can’t open this',
    message: 'Your account isn’t allowed in here. Ask your team’s owner.',
  },
  CredentialsSignin: {
    title: 'That didn’t match',
    message: 'The email or password is incorrect. Please try again.',
  },
  AccountNotFound: {
    title: 'No account with that email',
    message: 'Ask your team’s owner for an invitation.',
  },
  AccountLocked: {
    title: 'Too many tries',
    message: 'Your account is locked for a little while. Please try again later.',
  },
  Callback: {
    title: 'Sign-in didn’t finish',
    message: 'Please try again.',
  },
}

export default function AuthErrorPage() {
  const router = useRouter()
  const { error } = router.query

  const errorKey = typeof error === 'string' && errorMessages[error] ? error : 'default'
  const errorData = errorMessages[errorKey]

  return (
    <AuthLayout>
      <h1 className="text-5xl font-bold leading-none tracking-[-0.045em]">{errorData.title}</h1>
      <p className="mb-7 mt-3 text-lg text-slate-600">{errorData.message}</p>
      <Link
        href="/auth/login"
        className="inline-flex min-h-14 items-center rounded-full bg-go px-7 text-xl font-semibold text-deep hover:bg-go-strong"
      >
        Go to sign in
      </Link>
      <p className="mt-8 text-slate-500">
        Need help? Email{' '}
        <a href={`mailto:${SUPPORT_EMAIL}`} className="font-semibold text-deep underline underline-offset-4">
          {SUPPORT_EMAIL}
        </a>
        .
      </p>
    </AuthLayout>
  )
}
