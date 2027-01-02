import type { ReactNode } from 'react'
import Head from 'next/head'
import { Footer } from './Footer'
import { Navbar } from './Navbar'

/** The plain layout the privacy and terms pages share. */
export function LegalPage({ title, updated, children }: { title: string; updated: string; children: ReactNode }) {
  return (
    <div className="min-h-screen bg-white">
      <Head>
        <title>{`${title} | Stopline`}</title>
      </Head>
      <Navbar />
      <main className="mx-auto max-w-3xl px-4 pb-20 pt-8 sm:px-6">
        <h1 className="text-5xl font-bold leading-none tracking-[-0.045em] text-slate-900">{title}</h1>
        <p className="mt-2 text-sm text-slate-600">Last updated: {updated}</p>
        <div className="mt-10 space-y-8 leading-relaxed text-slate-700">{children}</div>
      </main>
      <Footer />
    </div>
  )
}

export function LegalSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="text-2xl font-bold tracking-tight text-slate-900">{title}</h2>
      {children}
    </section>
  )
}

export const legalList = 'list-disc space-y-1 pl-6'
export const legalLink = 'font-medium text-deep underline underline-offset-4'
