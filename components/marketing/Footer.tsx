import Image from 'next/image'
import Link from 'next/link'

export function Footer() {
  return (
    <footer className="bg-emerald-950 text-emerald-50/80">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid grid-cols-2 gap-8 md:grid-cols-3 lg:grid-cols-6">
          <div className="col-span-2">
            <Link href="/" className="mb-4 flex items-center">
              <Image
                src="/brand/logo/logo-horizontal-dark.svg"
                alt="Stopline"
                width={160}
                height={32}
                className="h-8 w-auto"
              />
            </Link>
            <p className="max-w-xs text-sm text-slate-400">
              Simple delivery dispatch for small businesses and their drivers.
            </p>
          </div>
        </div>
      </div>

      <div className="border-t border-slate-800">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-6 text-sm text-slate-300 sm:flex-row sm:justify-between sm:px-6 lg:px-8">
          <p>© {new Date().getFullYear()} Stopline. All rights reserved.</p>
          <nav aria-label="Legal" className="flex gap-6">
            <Link href="/privacy" className="hover:text-white">
              Privacy
            </Link>
            <Link href="/terms" className="hover:text-white">
              Terms
            </Link>
          </nav>
        </div>
      </div>
    </footer>
  )
}
