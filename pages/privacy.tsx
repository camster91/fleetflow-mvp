import { LegalPage, LegalSection, legalLink, legalList } from '../components/marketing/LegalPage'
import { SUPPORT_EMAIL } from '../lib/support'

const support = (
  <a href={`mailto:${SUPPORT_EMAIL}`} className={legalLink}>
    {SUPPORT_EMAIL}
  </a>
)

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy" updated="December 23, 2026">
      <p>
        Stopline is run by Cameron Ashley, operating as Ashbi Design, in Ontario, Canada. This page says what Stopline
        keeps, why, and what you can do about it. Canadian privacy law (PIPEDA) applies to us.
      </p>

      <LegalSection title="What we keep">
        <ul className={legalList}>
          <li>Your account: name, email, business name, phone if you add it, and a scrambled copy of your password.</li>
          <li>Your team: the names, emails and roles of the people you add.</li>
          <li>Your work: vehicles, maintenance, clients, stops, notes, and delivery history.</li>
          <li>
            Where a driver was when they updated a stop, only if they let their browser share it. We don’t follow
            drivers between stops.
          </li>
          <li>Short technical records, such as sign-in attempts and errors, to keep Stopline safe and working.</li>
        </ul>
      </LegalSection>

      <LegalSection title="How we use it">
        <p>
          Only to run Stopline: sign you in, show your team their work, take payment and answer your questions. We don’t
          sell your information or use it for ads.
        </p>
      </LegalSection>

      <LegalSection title="Who else handles it">
        <ul className={legalList}>
          <li>
            <strong>Cloudflare</strong> hosts Stopline and its database.
          </li>
          <li>
            <strong>Stripe</strong> takes payments when a business subscribes. Your card goes straight to Stripe. We
            never see the full number.
          </li>
          <li>
            <strong>Google</strong> supplies the font on our pages, and its maps open when you tap a map link. When you
            plan a best route, Google gets the start address and the stop addresses, without customer names.
          </li>
        </ul>
        <p>These companies may store data outside Canada. We may also share information if the law requires it.</p>
      </LegalSection>

      <LegalSection title="If you connect Claude, ChatGPT or another AI app">
        <p>
          Nothing is shared with an AI app until you connect it and press Connect. After that it can see and change what
          your own account can, when you ask it to. What it reads goes to the company behind that app, under that
          company’s privacy policy. You can disconnect it any time in Settings, under Connect AI.
        </p>
      </LegalSection>

      <LegalSection title="Cookies">
        <p>We use only the cookies needed to keep you signed in. There are no ad or tracking cookies.</p>
      </LegalSection>

      <LegalSection title="How long we keep it, and your choices">
        <p>
          We keep your data while your account is open. To get a copy, fix something or delete your account, email{' '}
          {support}. If a business added you to its team, we may need to check with that business first. We keep payment
          records for as long as tax law requires.
        </p>
      </LegalSection>

      <LegalSection title="Children">
        <p>Stopline is for businesses. It isn’t meant for anyone under 16.</p>
      </LegalSection>

      <LegalSection title="Questions or complaints">
        <p>
          Email Cameron Ashley at {support}. If we can’t fix it, you can contact the{' '}
          <a href="https://www.priv.gc.ca" className={legalLink}>
            Office of the Privacy Commissioner of Canada
          </a>
          .
        </p>
      </LegalSection>
    </LegalPage>
  )
}
