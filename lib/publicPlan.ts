import { billingIsOn, loadBillingSettings } from './billing'
import type { PublicPlan } from '../components/marketing/PriceSection'

/** The saved plan as plain numbers for the home page, or null until billing is turned on. Never throws. */
export async function publicPlan(): Promise<PublicPlan | null> {
  try {
    const settings = await loadBillingSettings()
    const { monthlyPriceCents, includedDrivers, extraDriverCents, currency } = settings
    if (!billingIsOn(settings) || !monthlyPriceCents || !includedDrivers || !extraDriverCents || !currency) return null
    return {
      monthly: monthlyPriceCents / 100,
      includedDrivers,
      extraDriver: extraDriverCents / 100,
      currency,
    }
  } catch {
    return null
  }
}
