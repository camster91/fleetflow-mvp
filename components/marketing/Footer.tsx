import Link from 'next/link'
import { SUPPORT_EMAIL } from '../../lib/support'

const linkClass = 'inline-flex min-h-11 items-center underline-offset-4 hover:text-white hover:underline'

export function Footer() {
  return (
    <footer className="bg-deep text-blue-200">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-7 gap-y-1 px-5 py-8 sm:px-10">
        <p className="mr-auto">© {new Date().getFullYear()} Stopline</p>
        <a href={`mailto:${SUPPORT_EMAIL}`} className={linkClass}>
          {SUPPORT_EMAIL}
        </a>
        <Link href="/privacy" className={linkClass}>
          Privacy
        </Link>
        <Link href="/terms" className={linkClass}>
          Terms
        </Link>
      </div>
    </footer>
  )
}
