import Head from 'next/head'
import Link from 'next/link'
import { ClipboardList, LayoutDashboard, Mail, PackageCheck, Smartphone, Users, Wrench } from 'lucide-react'
import { Footer } from '../components/marketing/Footer'
import { Navbar } from '../components/marketing/Navbar'
import { accessRequestMailto } from '../lib/support'

const pageTitle = 'Stopline | Delivery and fleet app for small teams'
const pageDescription =
  'Stopline helps small delivery teams plan the day, give each driver an ordered stop list on their phone, and keep vans serviced on time.'

const features = [
  {
    title: "Today's numbers first",
    description: 'Open the app and see what is waiting for a driver, on the road, delivered, or running late.',
    icon: LayoutDashboard,
  },
  {
    title: 'A stop list for each driver',
    description: 'Drivers see their next stop first on their phone, with drop-off and parking notes.',
    icon: Smartphone,
  },
  {
    title: 'Deliveries with a history',
    description: 'Create deliveries, assign a driver, and see every status change as it happens.',
    icon: PackageCheck,
  },
  {
    title: 'Maintenance that stays on time',
    description: 'Plan service for each vehicle, track costs, and see what is overdue.',
    icon: Wrench,
  },
  {
    title: 'Clients and their details',
    description: 'Keep contacts, locations, and access notes in one place for every customer.',
    icon: ClipboardList,
  },
  {
    title: 'Your team, your roles',
    description: 'Add dispatchers, drivers, and technicians with a link. Each one sees only what they need.',
    icon: Users,
  },
]

const steps = [
  {
    title: 'Email us about your team',
    description: 'Tell us your business name and how many vehicles and drivers you run.',
  },
  {
    title: 'Get your link',
    description: 'We set up your workspace and send you a link to choose your password.',
  },
  {
    title: 'Add your vans and drivers',
    description: 'Add your vehicles, then send each driver a link to join from their phone.',
  },
]

export default function HomePage() {
  const requestAccessHref = accessRequestMailto()

  return (
    <>
      <Head>
        <title>{pageTitle}</title>
        <meta name="description" content={pageDescription} />
        <meta property="og:title" content={pageTitle} />
        <meta property="og:description" content={pageDescription} />
      </Head>
      <div className="min-h-screen bg-white text-slate-900">
        <Navbar />
        <main>
          <section className="relative overflow-hidden bg-linear-to-b from-emerald-50 via-white to-white px-4 pb-24 pt-36 text-center sm:px-6">
            <div className="pointer-events-none absolute left-1/2 top-20 h-80 w-80 -translate-x-1/2 rounded-full bg-teal-200/30 blur-3xl" />
            <div className="mx-auto max-w-4xl">
              <p className="relative mb-4 text-sm font-semibold uppercase tracking-[0.2em] text-emerald-800">
                For small delivery teams
              </p>
              <h1 className="relative text-4xl font-bold tracking-tight text-slate-950 sm:text-6xl">
                Run your delivery day
                <br className="hidden sm:block" /> from one simple app.
              </h1>
              <p className="mx-auto mt-6 max-w-2xl text-lg leading-8 text-slate-600">
                Plan deliveries, give each driver an ordered stop list on their phone, and keep your vans serviced on
                time.
              </p>
              <div className="mt-10 flex flex-col justify-center gap-3 sm:flex-row">
                <a
                  href={requestAccessHref}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-900 px-6 py-3 font-semibold text-white shadow-lg shadow-emerald-900/15 transition hover:bg-emerald-800"
                >
                  <Mail className="h-5 w-5" aria-hidden="true" />
                  Request access
                </a>
                <Link
                  href="/auth/login"
                  className="rounded-xl border border-emerald-950/15 bg-white px-6 py-3 font-semibold text-emerald-950 transition hover:bg-emerald-50"
                >
                  Sign in
                </Link>
              </div>
              <p className="mx-auto mt-4 max-w-md text-sm text-slate-500">
                We set up each new team by hand. Request access and we&apos;ll email you a link to get started.
              </p>
            </div>
          </section>

          <section className="px-4 py-20 sm:px-6">
            <div className="mx-auto max-w-7xl">
              <div className="mx-auto max-w-2xl text-center">
                <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">What you get</h2>
                <p className="mt-4 text-slate-600">
                  The everyday tools a small delivery team needs, and nothing extra.
                </p>
              </div>
              <div className="mt-12 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                {features.map(({ title, description, icon: Icon }) => (
                  <article
                    key={title}
                    className="rounded-2xl border border-emerald-950/10 bg-white p-6 shadow-xs transition hover:-translate-y-0.5 hover:shadow-lg"
                  >
                    <div className="inline-flex rounded-xl bg-emerald-50 p-3">
                      <Icon className="h-6 w-6 text-emerald-800" aria-hidden="true" />
                    </div>
                    <h3 className="mt-4 text-lg font-semibold">{title}</h3>
                    <p className="mt-2 text-sm leading-6 text-slate-600">{description}</p>
                  </article>
                ))}
              </div>
            </div>
          </section>

          <section className="bg-emerald-50/60 px-4 py-20 sm:px-6">
            <div className="mx-auto max-w-5xl">
              <h2 className="text-center text-3xl font-bold tracking-tight sm:text-4xl">How to get started</h2>
              <ol className="mt-12 grid gap-6 md:grid-cols-3">
                {steps.map(({ title, description }, index) => (
                  <li key={title} className="rounded-2xl border border-emerald-950/10 bg-white p-6">
                    <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-emerald-900 text-sm font-semibold text-white">
                      {index + 1}
                    </span>
                    <h3 className="mt-4 text-lg font-semibold">{title}</h3>
                    <p className="mt-2 text-sm leading-6 text-slate-600">{description}</p>
                  </li>
                ))}
              </ol>
            </div>
          </section>

          <section className="bg-emerald-950 px-4 py-20 text-center text-white sm:px-6">
            <h2 className="text-3xl font-bold">Want to try Stopline with your team?</h2>
            <p className="mx-auto mt-4 max-w-xl text-slate-300">
              Send us a short email and we&apos;ll set up your workspace.
            </p>
            <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <a
                href={requestAccessHref}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-white px-6 py-3 font-semibold text-slate-950 hover:bg-slate-100"
              >
                <Mail className="h-5 w-5" aria-hidden="true" />
                Request access
              </a>
              <Link
                href="/auth/login"
                className="px-6 py-3 font-semibold text-emerald-100 underline-offset-4 hover:underline"
              >
                Already invited? Sign in
              </Link>
            </div>
          </section>
        </main>
        <Footer />
      </div>
    </>
  )
}
