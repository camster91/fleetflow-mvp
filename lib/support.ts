/** Public support contact shown to users. Override per deployment with NEXT_PUBLIC_SUPPORT_EMAIL. */
export const SUPPORT_EMAIL = process.env.NEXT_PUBLIC_SUPPORT_EMAIL?.trim() || 'support@ashbi.ca'

/**
 * New teams are set up by hand (there is no self sign-up), so visitors ask for access by email.
 * The draft asks only what is needed to set a team up.
 */
export function accessRequestMailto(email = SUPPORT_EMAIL): string {
  const subject = 'Stopline access request'
  const body = [
    'Hi,',
    '',
    "I'd like to try Stopline for my delivery team.",
    '',
    'Business name:',
    'Number of vehicles:',
    'Number of drivers:',
    '',
    'Thanks,',
  ].join('\n')
  return `mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
}
