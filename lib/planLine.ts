/** One line about what Stopline costs, for the home and sign-up pages. The price is null until billing is set up. */
export function planLine(price: string | null): string {
  return price ? `Free for 14 days, then ${price}. Office users are free.` : 'Free 14-day trial.'
}
