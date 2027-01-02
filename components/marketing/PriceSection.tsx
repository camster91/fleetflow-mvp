import { useState } from 'react'
import { Minus, Plus } from 'lucide-react'

/** The plan as plain numbers, so the page can add it up for any number of drivers. */
export interface PublicPlan {
  monthly: number
  includedDrivers: number
  extraDriver: number
  currency: string
}

const roundButton =
  'inline-flex h-16 w-16 items-center justify-center rounded-full bg-deep text-white hover:bg-deep-2 disabled:opacity-40'

/** What it costs, worked out for the number of drivers someone has. */
export function PriceSection({ plan }: { plan: PublicPlan }) {
  const [drivers, setDrivers] = useState(plan.includedDrivers)
  const money = (amount: number) =>
    new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: plan.currency,
      currencyDisplay: 'narrowSymbol',
      minimumFractionDigits: Number.isInteger(amount) ? 0 : 2,
    }).format(amount)
  const total = plan.monthly + Math.max(0, drivers - plan.includedDrivers) * plan.extraDriver

  return (
    <section aria-labelledby="price" className="bg-go text-deep">
      <div className="mx-auto grid max-w-7xl items-center gap-12 px-5 py-20 sm:px-10 md:grid-cols-2 md:py-28">
        <p aria-live="polite" aria-atomic="true">
          <span className="block text-[clamp(6.5rem,16vw,14rem)] font-bold leading-[0.8] tracking-[-0.05em]">
            {money(total)}
          </span>
          <span className="mt-6 block text-2xl font-semibold">{plan.currency.toUpperCase()} a month</span>
        </p>
        <div>
          <h2 id="price" className="text-4xl font-bold tracking-tight">
            How many drivers?
          </h2>
          <div className="mb-7 mt-4 flex items-center gap-5">
            <button
              type="button"
              aria-label="One driver less"
              disabled={drivers <= 1}
              onClick={() => setDrivers(drivers - 1)}
              className={roundButton}
            >
              <Minus className="h-7 w-7" aria-hidden="true" />
            </button>
            <output className="min-w-[1.3em] text-center text-6xl font-bold leading-none tracking-[-0.05em] tabular-nums">
              {drivers}
            </output>
            <button
              type="button"
              aria-label="One driver more"
              disabled={drivers >= 50}
              onClick={() => setDrivers(drivers + 1)}
              className={roundButton}
            >
              <Plus className="h-7 w-7" aria-hidden="true" />
            </button>
          </div>
          <ul className="grid gap-2 text-xl">
            <li>
              {plan.includedDrivers} {plan.includedDrivers === 1 ? 'driver is' : 'drivers are'} included. Each extra one
              is {money(plan.extraDriver)}.
            </li>
            <li>People in the office are free.</li>
            <li>Try it free for 14 days.</li>
          </ul>
        </div>
      </div>
    </section>
  )
}
