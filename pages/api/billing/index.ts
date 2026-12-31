import type { NextApiRequest, NextApiResponse } from 'next'
import { requireTenantContext } from '../../../lib/apiAuth'
import { currentBill, getBillingStatus } from '../../../lib/billing'

/** The active workspace's plan: trial days left, subscribed, or trial ended. `state: 'off'` until billing is set up. */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET')
    return res.status(405).json({ error: 'Method not allowed' })
  }
  const context = await requireTenantContext(req, res)
  if (!context) return
  res.setHeader('Cache-Control', 'private, no-store')
  const { tenant } = context
  const status = await getBillingStatus(tenant.ownerId)
  const bill = status.state === 'off' || status.state === 'free' ? null : await currentBill(tenant.ownerId)
  return res.json({ ...status, ...bill, canManage: tenant.role === 'OWNER' })
}
