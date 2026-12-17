import type { GetServerSideProps } from 'next'
import Head from 'next/head'
import Link from 'next/link'
import { Bot, ClipboardList, Gauge, PackageCheck, Smartphone, Truck } from 'lucide-react'
import { Footer } from '../components/marketing/Footer'
import { Navbar } from '../components/marketing/Navbar'

/** The three things a new business does to plan its first delivery. Each step is what the app really asks for. */
const steps = [
  {
    title: 'Create your account',
    description: 'Your name, your business, an email and a password. You land on your dashboard.',
  },
  {
    title: 'Add your drivers',
    description: 'Make a sign-in link for each driver on the Team page and send it to them by text or email.',
  },
  {
    title: 'Plan a delivery',
    description: 'Enter the stop and pick a driver. It shows up in their list of stops on their phone.',
  },
]

const features = [
  {
    title: 'Deliveries',
    description: 'Each stop with its address, driver and status, plus a history of every change.',
    icon: PackageCheck,
  },
  {
    title: 'A phone view for drivers',
    description: 'Drivers see their stops, tap Navigate to open maps, and mark each one delivered.',
    icon: Smartphone,
  },
  {
    title: 'Today at a glance',
    description: 'What is unassigned, on the road, running into problems and delivered today.',
    icon: Gauge,
  },
  {
    title: 'Clients',
    description: 'Save the places you deliver to, with contacts and access notes.',
    icon: ClipboardList,
  },
  {
    title: 'Vehicles and maintenance',
    description: 'Keep track of your vans and when they are due for service.',
    icon: Truck,
  },
  {
    title: 'Works with your AI app',
    description: 'Connect Claude or ChatGPT and ask it to add stops, assign drivers or check what is running late.',
    icon: Bot,
  },
]

interface HomeProps {
  /** The monthly price the platform owner saved, e.g. "$29 USD/month"; null until billing is set up. */
  price?: string | null
}

export const getServerSideProps: GetServerSideProps<HomeProps> = async () => {
  // Loaded here so the page itself stays free of server code.
  const { publicPriceLabel } = await import('../lib/billing')
  return { props: { price: await publicPriceLabel() } }
}

export default function HomePage({ price = null }: HomeProps) {
  const plan = price ? `Free for 14 days, then ${price}.` : 'Free 14-day trial.'
  return (
    <>
      <Head>
        <title>Stopline | Delivery dispatch for small businesses</title>
        <meta
          name="description"
          content="Plan today's deliveries, send each driver their stops, and see what is on the road, delivered or running late."
        />
      </Head>
      <div className="min-h-screen bg-white text-slate-900">
        <Navbar />
        <main>
          <section className="relative overflow-hidden bg-linear-to-b from-emerald-50 via-white to-white px-4 pb-20 pt-36 text-center sm:px-6">
            <div className="pointer-events-none absolute left-1/2 top-20 h-80 w-80 -translate-x-1/2 rounded-full bg-teal-200/30 blur-3xl" />
            <div className="mx-auto max-w-4xl">
              <p className="relative mb-4 text-sm font-semibold uppercase tracking-[0.2em] text-emerald-800">
                Delivery dispatch for small businesses
              </p>
              <h1 className="relative text-4xl font-bold tracking-tight text-slate-950 sm:text-6xl">
                Plan today&apos;s deliveries.
                <br className="hidden sm:block" /> Send each driver their stops.
              </h1>
              <p className="mx-auto mt-6 max-w-2xl text-lg leading-8 text-slate-600">
                Add your stops, pick a driver, and see what is on the road, delivered or running late. Drivers use it in
                their phone&apos;s browser, so there is nothing to install.
              </p>
              <div className="mt-10 flex flex-col justify-center gap-3 sm:flex-row">
                <Link
                  href="/auth/signup"
                  className="rounded-xl bg-emerald-900 px-6 py-3 font-semibold text-white shadow-lg shadow-emerald-900/15 transition hover:bg-emerald-800"
                >
                  Create your account
                </Link>
                <Link
                  href="/auth/login"
                  className="rounded-xl border border-emerald-950/15 bg-white px-6 py-3 font-semibold text-emerald-950 transition hover:bg-emerald-50"
                >
                  Sign in
                </Link>
              </div>
              <p className="relative mt-4 text-sm text-slate-600">{plan}</p>
            </div>
          </section>

          <section className="px-4 py-16 sm:px-6" aria-labelledby="how-it-works">
            <div className="mx-auto max-w-5xl">
              <h2 id="how-it-works" className="text-center text-3xl font-bold tracking-tight sm:text-4xl">
                Your first delivery in three steps
              </h2>
              <ol className="mt-12 grid gap-6 md:grid-cols-3">
                {steps.map(({ title, description }, index) => (
                  <li key={title} className="rounded-2xl border border-emerald-950/10 bg-emerald-50/40 p-6">
                    <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-emerald-900 font-semibold text-white">
                      {index + 1}
                    </span>
                    <h3 className="mt-4 text-lg font-semibold">{title}</h3>
                    <p className="mt-2 text-sm leading-6 text-slate-600">{description}</p>
                  </li>
                ))}
              </ol>
            </div>
          </section>

          <section className="px-4 pb-20 pt-4 sm:px-6">
            <div className="mx-auto max-w-7xl">
              <h2 className="text-center text-3xl font-bold tracking-tight sm:text-4xl">What you get</h2>
              <div className="mt-12 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                {features.map(({ title, description, icon: Icon }) => (
                  <article
                    key={title}
                    className="rounded-2xl border border-emerald-950/10 bg-white p-6 shadow-xs transition hover:-translate-y-0.5 hover:shadow-lg"
                  >
                    <div className="inline-flex rounded-xl bg-emerald-50 p-3">
                      <Icon className="h-6 w-6 text-emerald-800" />
                    </div>
                    <h3 className="mt-4 text-lg font-semibold">{title}</h3>
                    <p className="mt-2 text-sm leading-6 text-slate-600">{description}</p>
                  </article>
                ))}
              </div>
            </div>
          </section>

          <section className="bg-emerald-950 px-4 py-20 text-center text-white sm:px-6">
            <h2 className="text-3xl font-bold">Ready to plan your first delivery?</h2>
            <p className="mx-auto mt-4 max-w-xl text-slate-300">
              Sign-up asks for four things and takes you straight in. {plan}
            </p>
            <Link
              href="/auth/signup"
              className="mt-8 inline-block rounded-xl bg-white px-6 py-3 font-semibold text-slate-950 hover:bg-slate-100"
            >
              Create your account
            </Link>
            <p className="mt-6 text-sm text-slate-300">
              Already have an account?{' '}
              <Link href="/auth/login" className="font-semibold text-white underline">
                Sign in
              </Link>
            </p>
          </section>
        </main>
        <Footer />
      </div>
    </>
  )
}
