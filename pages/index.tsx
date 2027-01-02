import { useEffect, useState } from 'react'
import type { GetServerSideProps } from 'next'
import Head from 'next/head'
import Link from 'next/link'
import { Footer } from '../components/marketing/Footer'
import { Navbar } from '../components/marketing/Navbar'
import { PhoneTour } from '../components/marketing/PhoneTour'
import { PriceSection, type PublicPlan } from '../components/marketing/PriceSection'
import { planLine } from '../lib/planLine'

/** Short silent clips that play over their still picture. Put the files in public/site and name them here. */
const HERO_CLIP: string | null = null
const DOOR_CLIP: string | null = null

interface HomeProps {
  /** The monthly price the platform owner saved, e.g. "$29 USD/month"; null until billing is set up. */
  price?: string | null
  /** The same plan as numbers. */
  plan?: PublicPlan | null
}

export const getServerSideProps: GetServerSideProps<HomeProps> = async () => {
  // Loaded here so the page itself stays free of server code.
  const [{ publicPriceLabel }, { publicPlan }] = await Promise.all([
    import('../lib/billing'),
    import('../lib/publicPlan'),
  ])
  const [price, plan] = await Promise.all([publicPriceLabel(), publicPlan()])
  return { props: { price, plan } }
}

/** A clip over its still picture. People who asked for less motion or less data keep the picture. */
function Clip({ src, className }: { src: string | null; className: string }) {
  const [play, setPlay] = useState(false)
  useEffect(() => {
    const { connection } = navigator as Navigator & { connection?: { saveData?: boolean } }
    setPlay(!window.matchMedia('(prefers-reduced-motion: reduce)').matches && !connection?.saveData)
  }, [])
  if (!src || !play) return null
  return <video src={src} className={className} autoPlay muted loop playsInline preload="auto" aria-hidden="true" />
}

const signUpClass =
  'inline-flex min-h-[62px] items-center rounded-full bg-go px-8 text-[1.3rem] font-bold text-deep hover:bg-go-strong'
const headingClass = 'text-balance text-[clamp(2.4rem,5vw,4.4rem)] font-bold leading-[0.98] tracking-[-0.045em]'
const coverClass = 'absolute inset-0 h-full w-full object-cover'

export default function HomePage({ price = null, plan = null }: HomeProps) {
  const cost = planLine(price)
  return (
    <>
      <Head>
        <title>Stopline | Delivery dispatch for small businesses</title>
        <meta
          name="description"
          content="Plan today's deliveries, send each driver their stops, and see what is on the road, delivered or running late."
        />
      </Head>
      <div className="bg-white text-slate-900">
        <main>
          <section className="relative flex min-h-[min(800px,100svh)] items-end overflow-hidden bg-[#1b1512] text-white md:min-h-[min(900px,100svh)]">
            <Navbar overPicture />
            <picture>
              <source media="(max-width: 767px)" srcSet="/site/load-phone.webp" />
              <img
                src="/site/load.webp"
                alt="A baker carries crates of bread to a white van early in the morning"
                fetchPriority="high"
                className={`${coverClass} hero-push object-[50%_40%] md:object-[70%_60%]`}
              />
            </picture>
            <Clip src={HERO_CLIP} className={`${coverClass} object-[50%_40%] md:object-[70%_60%]`} />
            <div className="hero-shade absolute inset-0" aria-hidden="true" />
            <div className="relative mx-auto w-full max-w-7xl px-5 pb-10 pt-32 sm:px-10 md:pb-[clamp(44px,7vh,84px)]">
              <h1 className="max-w-[7.6em] text-balance text-[clamp(3.1rem,5.9vw,5.5rem)] font-bold leading-[0.95] tracking-[-0.045em]">
                Plan today&apos;s deliveries. Send each driver their stops.
              </h1>
              <p className="mb-7 mt-5 max-w-[25em] text-xl md:text-[1.4rem]">
                Add your stops, pick a driver, and see what is on the road, delivered or running late.
              </p>
              <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
                <Link href="/auth/signup" className={signUpClass}>
                  Create your account
                </Link>
                <span className="max-w-sm">{cost}</span>
              </div>
            </div>
          </section>

          <PhoneTour />

          <section className="grid md:grid-cols-[1.15fr_1fr]">
            <div className="relative h-[380px] md:h-auto md:min-h-[560px]">
              <img
                src="/site/door.webp"
                alt="A driver hands a crate of bread to a cafe worker at the back door"
                width={1500}
                height={847}
                loading="lazy"
                className={`${coverClass} object-[50%_30%]`}
              />
              <Clip src={DOOR_CLIP} className={`${coverClass} object-[50%_30%]`} />
            </div>
            <div className="self-center px-5 py-14 sm:px-10 md:py-24 lg:px-20">
              <h2 className={headingClass}>Know it got there</h2>
              <p className="mt-5 text-[1.35rem] text-slate-600">
                You see each stop as soon as it is done, and which one is running late, before anyone calls to ask.
              </p>
            </div>
          </section>

          <section className="overflow-hidden bg-tint pt-20 md:pt-28">
            <div className="mx-auto max-w-7xl px-5 sm:px-10">
              <h2 className={`${headingClass} max-w-[11em]`}>Your whole day in one sentence</h2>
              <p className="mb-12 mt-5 max-w-[28em] text-[1.35rem] text-slate-600">
                Stopline tells you what needs you first. The rest is one simple list, with your clients, vans and their
                service dates a tap away.
              </p>
              <img
                src="/site/screen-today.webp"
                alt="The Stopline day screen: two stops need a driver and one is running late"
                width={1366}
                height={800}
                loading="lazy"
                className="h-auto w-[760px] max-w-none rounded-t-[22px] shadow-[0_30px_90px_#0c2f2940] md:w-full"
              />
            </div>
          </section>

          {plan && <PriceSection plan={plan} />}

          <section className="mx-auto grid max-w-7xl items-center gap-10 px-5 py-20 sm:px-10 md:grid-cols-2 md:gap-20 md:py-28">
            <div>
              <h2 className={headingClass}>Or just ask Claude or ChatGPT</h2>
              <p className="mt-5 text-[1.35rem] text-slate-600">
                Connect the AI app you already use. It can add stops, pick drivers and tell you what is late.
              </p>
            </div>
            <figure className="grid justify-items-start gap-3 text-xl">
              <p className="max-w-[90%] rounded-3xl bg-tint px-6 py-4">
                What deliveries do I have today, and is anything late?
              </p>
              <p className="max-w-[90%] justify-self-end rounded-3xl bg-deep px-6 py-4 text-white">
                You have 11 today. Harlow Dental is late, with Priya.
              </p>
              <p className="max-w-[90%] rounded-3xl bg-tint px-6 py-4">Give Corner Cup Cafe to Sam.</p>
              <p className="max-w-[90%] justify-self-end rounded-3xl bg-deep px-6 py-4 text-white">
                Done. Sam has it now.
              </p>
              <figcaption className="text-base text-slate-500">An example, with a made-up bakery.</figcaption>
            </figure>
          </section>

          <section className="bg-deep text-white">
            <div className="mx-auto max-w-7xl px-5 pb-16 pt-20 sm:px-10 md:pt-28">
              <h2 className={`${headingClass} max-w-[12em]`}>Plan your first delivery in a minute</h2>
              <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
                <Link href="/auth/signup" className={signUpClass}>
                  Create your account
                </Link>
                <span className="text-blue-200">{cost}</span>
              </div>
            </div>
          </section>
        </main>
        <Footer />
      </div>
    </>
  )
}
