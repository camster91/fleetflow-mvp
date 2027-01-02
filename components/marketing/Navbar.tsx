import Link from 'next/link'
import Image from 'next/image'

/** `overPicture` sits the bar on top of the home page's picture; other pages get a plain one. */
export function Navbar({ overPicture = false }: { overPicture?: boolean }) {
  return (
    <nav aria-label="Main" className={overPicture ? 'absolute inset-x-0 top-0 z-20 text-white' : 'text-deep'}>
      <div className="mx-auto flex h-[74px] max-w-7xl items-center justify-between gap-3 px-5 sm:h-[84px] sm:px-10">
        <Link href="/">
          <Image
            src={`/brand/logo/logo-horizontal${overPicture ? '-dark' : ''}.svg`}
            alt="Stopline"
            width={190}
            height={38}
            className="h-8 w-auto sm:h-9"
          />
        </Link>
        <div className="flex items-center gap-1 sm:gap-4">
          <Link
            href="/auth/login"
            className="inline-flex min-h-11 items-center whitespace-nowrap px-2 text-lg font-semibold underline-offset-4 hover:underline"
          >
            Sign in
          </Link>
          <Link
            href="/auth/signup"
            className="inline-flex min-h-11 items-center whitespace-nowrap rounded-full bg-go px-5 text-lg font-bold text-deep hover:bg-go-strong"
          >
            Start free
          </Link>
        </div>
      </div>
    </nav>
  )
}
