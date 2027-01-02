import type { ReactNode } from 'react'
import Link from 'next/link'
import Image from 'next/image'

interface AuthLayoutProps {
  children: ReactNode
  /** Said over the picture on a computer. */
  title?: string
  subtitle?: string
}

/** Sign-in and sign-up: the form, next to the picture from the home page where there is room for it. */
export function AuthLayout({
  children,
  title = 'Plan today’s deliveries. Send each driver their stops.',
  subtitle,
}: AuthLayoutProps) {
  return (
    <div className="grid min-h-dvh bg-white lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <div
        className="relative hidden flex-col justify-between bg-deep bg-cover bg-[position:72%_60%] p-12 text-white lg:flex"
        style={{
          backgroundImage: 'linear-gradient(#0a1f1b99, #0a1f1b40 35%, #0a1f1bd9), url(/site/load.webp)',
        }}
      >
        <Link href="/">
          <Image
            src="/brand/logo/logo-horizontal-dark.svg"
            alt="Stopline"
            width={200}
            height={40}
            className="h-10 w-auto"
          />
        </Link>
        <div>
          <p className="max-w-md text-balance text-5xl font-bold leading-none tracking-[-0.045em]">{title}</p>
          {subtitle && <p className="mt-4 text-xl text-blue-100">{subtitle}</p>}
        </div>
      </div>

      <div className="flex min-w-0 flex-col">
        <div className="p-5 lg:hidden">
          <Link href="/" className="inline-block">
            <Image
              src="/brand/logo/logo-horizontal.svg"
              alt="Stopline"
              width={160}
              height={32}
              className="h-9 w-auto"
            />
          </Link>
        </div>
        <div className="flex flex-1 items-center justify-center px-5 pb-10 pt-4 sm:px-8 lg:p-12">
          <div className="w-full max-w-md">{children}</div>
        </div>
      </div>
    </div>
  )
}

export default AuthLayout
