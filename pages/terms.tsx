import Link from 'next/link'
import { LegalPage, LegalSection, legalLink } from '../components/marketing/LegalPage'
import { SUPPORT_EMAIL } from '../lib/support'

export default function TermsPage() {
  return (
    <LegalPage title="Terms" updated="December 23, 2026">
      <p>
        These are the rules for using Stopline, which is run by Cameron Ashley, operating as Ashbi Design, in Ontario,
        Canada. By using Stopline you agree to them.
      </p>

      <LegalSection title="Your account">
        <p>
          Give a real email and keep your password to yourself. You are responsible for what happens in your account and
          for the people you add to your team. You need to be old enough to make a contract where you live.
        </p>
      </LegalSection>

      <LegalSection title="Your data">
        <p>
          What you put in Stopline stays yours. You let us store and show it so Stopline can work. Only add information
          about clients and drivers that you are allowed to use. Our <PrivacyLink /> explains the rest.
        </p>
      </LegalSection>

      <LegalSection title="Fair use">
        <p>
          Don’t use Stopline to break the law, harm someone, try to get into other accounts, or overload the service. We
          may pause an account that does.
        </p>
      </LegalSection>

      <LegalSection title="AI apps">
        <p>
          You can connect an AI app such as Claude or ChatGPT. It acts for you, with your access. AI can make mistakes,
          so check what it does, especially before you delete or cancel something.
        </p>
      </LegalSection>

      <LegalSection title="Paying">
        <p>
          When a plan has a price, you see it before you subscribe. Plans renew every month through Stripe until you
          cancel. If your plan charges for extra drivers, adding or removing one changes your next bill, not the month
          you are in. You can cancel any time under Billing, and you keep access until the end of the month you paid
          for. There are no refunds for a month you have already paid for.
        </p>
      </LegalSection>

      <LegalSection title="What we can’t promise">
        <p>
          We work to keep Stopline running and your data safe, but it is provided as it is, and it may sometimes be down
          or wrong. Don’t rely on it alone where a late or missed delivery could hurt someone. As far as the law allows,
          we aren’t liable for indirect losses, and our total liability is limited to what you paid us in the last 12
          months.
        </p>
      </LegalSection>

      <LegalSection title="Ending and changes">
        <p>
          You can stop using Stopline any time. We may change these terms, and we will update the date above when we do.
          The laws of Ontario, Canada apply.
        </p>
      </LegalSection>

      <LegalSection title="Questions">
        <p>
          Email{' '}
          <a href={`mailto:${SUPPORT_EMAIL}`} className={legalLink}>
            {SUPPORT_EMAIL}
          </a>
          .
        </p>
      </LegalSection>
    </LegalPage>
  )
}

function PrivacyLink() {
  return (
    <Link href="/privacy" className={legalLink}>
      privacy page
    </Link>
  )
}
