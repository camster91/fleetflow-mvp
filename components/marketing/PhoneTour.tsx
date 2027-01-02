import { useEffect, useRef, useState } from 'react'

const STEPS = [
  {
    title: 'Type where it is going',
    text: 'A name, a street and a time. That is all it needs.',
    screen: '/site/screen-new.webp',
    alt: 'The New delivery form on a phone',
  },
  {
    title: 'Pick who is taking it',
    text: 'One tap, and your driver sees it in their list.',
    screen: '/site/screen-pick.webp',
    alt: 'Picking a driver for a delivery on a phone',
  },
  {
    title: 'They tap Delivered',
    text: 'Drivers use the browser on their own phone, so there is nothing to install.',
    screen: '/site/screen-driver.webp',
    alt: 'A driver’s stop on a phone, with a Delivered button',
  },
]

/** Phones that would struggle with 3D, and people who asked for less motion or less data, get still pictures. */
function wantsStill(): boolean {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return true
  const device = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } }
  if (device.connection?.saveData || (device.deviceMemory ?? 8) < 4) return true
  return !document.createElement('canvas').getContext('webgl2')
}

/** How it works, in three steps: a 3D phone that turns and changes screen as the page scrolls. */
export function PhoneTour() {
  const section = useRef<HTMLElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const [still, setStill] = useState(false)
  const [step, setStep] = useState(0)

  useEffect(() => {
    if (wantsStill()) return setStill(true)
    const root = section.current
    const target = canvas.current
    if (!root || !target) return
    let stop: (() => void) | undefined
    let left = false

    const progress = () => {
      const box = root.getBoundingClientRect()
      return Math.min(1, Math.max(0, -box.top / Math.max(1, box.height - window.innerHeight)))
    }
    const onScroll = () => setStep(Math.min(STEPS.length - 1, Math.floor(progress() * STEPS.length)))
    window.addEventListener('scroll', onScroll, { passive: true })
    onScroll()

    // three.js loads only when this part of the page is about to be seen.
    const near = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return
        near.disconnect()
        import('../../lib/phoneScene')
          .then(({ startPhoneScene }) => {
            if (!left)
              stop = startPhoneScene(
                target,
                STEPS.map(({ screen }) => screen),
                progress
              )
          })
          .catch(() => setStill(true))
      },
      { rootMargin: '900px' }
    )
    near.observe(root)
    return () => {
      left = true
      near.disconnect()
      window.removeEventListener('scroll', onScroll)
      stop?.()
    }
  }, [])

  if (still)
    return (
      <section aria-label="How it works" className="bg-deep px-5 py-20 text-white sm:px-10">
        <ol className="mx-auto grid max-w-6xl gap-14 md:grid-cols-3 md:gap-10">
          {STEPS.map(({ title, text, screen, alt }) => (
            <li key={title}>
              <h2 className="text-4xl font-bold leading-none tracking-[-0.045em]">{title}</h2>
              <p className="mb-7 mt-3 text-xl text-blue-200">{text}</p>
              <img
                src={screen}
                alt={alt}
                width={390}
                height={844}
                loading="lazy"
                className="h-auto w-64 rounded-[32px] border-8 border-black"
              />
            </li>
          ))}
        </ol>
      </section>
    )

  return (
    <section ref={section} aria-label="How it works" className="h-[330vh] bg-deep text-white">
      <div className="sticky top-0 h-svh overflow-hidden">
        <canvas ref={canvas} aria-hidden="true" className="absolute inset-0 h-full w-full" />
        <ol className="pointer-events-none relative mx-auto h-full max-w-7xl">
          {STEPS.map(({ title, text }, index) => (
            <li
              key={title}
              className={`absolute inset-x-5 bottom-[4svh] transition duration-500 md:inset-x-auto md:bottom-auto md:left-10 md:top-1/2 md:w-[min(430px,38%)] md:-translate-y-1/2 ${
                index === step ? 'opacity-100' : index < step ? '-mb-8 opacity-0' : 'mb-8 opacity-0'
              }`}
            >
              <h2 className="text-balance text-[2.4rem] font-bold leading-none tracking-[-0.045em] md:text-[clamp(2.4rem,5vw,4.4rem)]">
                {title}
              </h2>
              <p className="mt-2 text-xl text-blue-200 md:mt-4 md:text-2xl">{text}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}
