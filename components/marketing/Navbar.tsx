import { useState, useEffect } from 'react'
import Link from 'next/link'
import Image from 'next/image'

export function Navbar() {
  const [isScrolled, setIsScrolled] = useState(false)

  useEffect(() => {
    const handleScroll = () => setIsScrolled(window.scrollY > 20)
    window.addEventListener('scroll', handleScroll)
    return () => window.removeEventListener('scroll', handleScroll)
  }, [])

  return (
    <nav
      className={`fixed top-0 left-0 right-0 z-50 transition-all duration-300 ${
        isScrolled ? 'bg-white/95 backdrop-blur-md shadow-soft' : 'bg-transparent'
      }`}
    >
      <div className="max-w-7xl mx-auto flex items-center justify-between h-16 px-4 sm:px-6 lg:h-20 lg:px-8">
        <Link href="/" className="flex items-center">
          <Image src="/brand/logo/logo-horizontal.svg" alt="Stopline" width={160} height={32} className="h-8 w-auto" />
        </Link>
        <div className="flex items-center gap-2">
          <Link
            href="/auth/login"
            className="inline-flex min-h-11 items-center justify-center whitespace-nowrap rounded-xl px-3 py-2 text-sm font-semibold text-emerald-950 transition hover:bg-emerald-50"
          >
            Sign in
          </Link>
          <Link
            href="/auth/signup"
            className="inline-flex min-h-11 items-center justify-center whitespace-nowrap rounded-xl bg-emerald-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-emerald-800"
          >
            Create account
          </Link>
        </div>
      </div>
    </nav>
  )
}
