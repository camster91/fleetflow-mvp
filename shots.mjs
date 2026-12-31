import { chromium } from 'playwright'
import { mkdirSync } from 'node:fs'
mkdirSync('shots-out', { recursive: true })
const price = '$29 USD/month with 3 drivers, plus $9 for each extra driver'
const end = new Date(Date.now() + 9 * 864e5).toISOString()
const bills = {
  trial: { state: 'trial', trialDaysLeft: 9, trialEndsAt: end, price, drivers: 5, monthlyTotal: '$47 USD/month', canManage: true, cancelAtPeriodEnd: false, hasStripeCustomer: false, currentPeriodEnd: null },
  active: { state: 'active', trialDaysLeft: null, trialEndsAt: null, price, drivers: 5, monthlyTotal: '$47 USD/month', canManage: true, cancelAtPeriodEnd: false, hasStripeCustomer: true, currentPeriodEnd: end },
  ended: { state: 'ended', trialDaysLeft: 0, trialEndsAt: end, price, drivers: 2, monthlyTotal: '$29 USD/month', canManage: true, cancelAtPeriodEnd: false, hasStripeCustomer: false, currentPeriodEnd: null },
}
const stripeOff = { secretKeySet: true, secretKeyHint: 'sk_live_…0000', monthlyPrice: '', includedDrivers: '', extraDriverPrice: '', currency: 'usd', price: null, billingOn: false }
const jobs = [['home'], ['signup'], ['terms'], ['invite'], ['invite', 'open'], ['billing', 'trial'], ['billing', 'active'], ['billing', 'ended'], ['stripe'], ['stripe', 'error'], ['stripe', 'on']]
const browser = await chromium.launch()
for (const [size, viewport] of [['phone', { width: 390, height: 844 }], ['computer', { width: 1280, height: 900 }]]) {
  for (const [name, kind = ''] of jobs) {
    const page = await browser.newPage({ viewport, deviceScaleFactor: 1 })
    await page.route('**/api/**', (route) => {
      const path = new URL(route.request().url()).pathname
      const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
      if (path === '/api/auth/me') return json({ user: { id: 'u1', name: 'Sam Example', email: 'sam@example.com', role: 'admin' }, expires: end })
      if (path === '/api/team/workspaces') return json({ activeTeamId: 't1', workspaces: [{ id: 't1', name: 'Example Deliveries', role: 'OWNER' }] })
      if (path === '/api/billing') return json(bills[kind] ?? bills.trial)
      if (path === '/api/billing/stripe-settings') {
        if (route.request().method() === 'PUT') return json({ error: 'Enter how many drivers are included, like 3.', field: 'includedDrivers' }, 400)
        return json(kind === 'on' ? { ...stripeOff, monthlyPrice: '29.00', includedDrivers: '3', extraDriverPrice: '9.00', price, billingOn: true } : stripeOff)
      }
      return json({})
    })
    await page.goto(`http://localhost:3000/shots/${name}`, { waitUntil: 'networkidle' })
    if (kind === 'open') {
      await page.getByRole('button', { name: 'Add another' }).click()
      await page.getByLabel('Choose role for invite 2').click()
    }
    if (kind === 'error') {
      await page.getByLabel('Drivers included').fill('')
      await page.getByRole('button', { name: 'Save' }).click()
      await page.getByText('Enter how many drivers').waitFor()
    }
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    console.log(size, name, kind, wide > 0 ? `SCROLLS SIDEWAYS by ${wide}px` : 'fits')
    await page.addStyleTag({ content: 'nextjs-portal{display:none}' })
    await page.screenshot({ path: `shots-out/${size}-${name}${kind ? '-' + kind : ''}.png`, fullPage: true })
    await page.close()
  }
}
await browser.close()
