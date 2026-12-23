/**
 * The sample business that Claude's and ChatGPT's app-directory reviewers sign in to.
 *
 * The platform owner makes it on /settings/app-directories: a normal account with a password, no
 * two-step sign-in and made-up deliveries, that reaches nothing but its own workspace. Making it
 * again starts over with fresh data and a new password. It works for 90 days or until turned off.
 */
import { randomBytes } from 'crypto'
import { newTrial } from './billing'
import { prisma } from './prisma'
import { runWrites } from './runWrites'
import { decryptSecret, encryptSecret } from './cryptoSecrets'
import { hashPassword } from './passwords'

// .invalid can never receive mail and is refused at sign-up, so only this code makes these accounts.
export const REVIEW_DOMAIN = '@review.invalid'
export const REVIEW_EMAIL = `reviewer${REVIEW_DOMAIN}`
export const REVIEW_DAYS = 90
const REVIEW_SETTING_KEY = 'review-account'
const HOUR_MS = 3_600_000

export const isReviewEmail = (email: string) => email.trim().toLowerCase().endsWith(REVIEW_DOMAIN)

/** When the sample account stops working, or null when it is off. */
export async function reviewAccountExpiry(now = new Date()): Promise<Date | null> {
  const row = await prisma.platformSetting.findUnique({ where: { key: REVIEW_SETTING_KEY } })
  if (!row) return null
  try {
    const { expiresAt } = JSON.parse(decryptSecret(row.envelope)) as { expiresAt: string }
    const expires = new Date(expiresAt)
    return expires.getTime() > now.getTime() ? expires : null
  } catch {
    return null
  }
}

/** Removes the sample accounts. Their workspace and everything in it goes with them. */
export async function removeReviewAccount(): Promise<void> {
  await prisma.platformSetting.deleteMany({ where: { key: REVIEW_SETTING_KEY } })
  await prisma.user.deleteMany({ where: { email: { endsWith: REVIEW_DOMAIN } } })
}

/** Makes the sample account from scratch. The password is returned once and only its hash is kept. */
export async function makeReviewAccount(updatedById: string, now = new Date()) {
  await removeReviewAccount()
  const password = randomBytes(15).toString('base64url')
  const expiresAt = new Date(now.getTime() + REVIEW_DAYS * 24 * HOUR_MS)
  const hash = await hashPassword(password)

  await runWrites(async (db) => {
    const owner = await db.user.create({
      data: { email: REVIEW_EMAIL, name: 'Riley Reviewer', password: hash, company: 'Sample Deliveries' },
      select: { id: true },
    })
    const team = await db.team.create({
      data: { name: 'Sample Deliveries', ownerId: owner.id },
      select: { id: true },
    })
    // On trial the whole time, so a reviewer never meets a paywall.
    await db.subscription.create({ data: { ...newTrial(owner.id, now), trialEndsAt: expiresAt } })
    await addSampleData(db, owner.id, team.id, now)
    // Last: sign-in stays closed until the sample business is complete.
    const envelope = encryptSecret(JSON.stringify({ expiresAt: expiresAt.toISOString() }))
    await db.platformSetting.upsert({
      where: { key: REVIEW_SETTING_KEY },
      create: { key: REVIEW_SETTING_KEY, envelope, updatedById },
      update: { envelope, updatedById },
    })
  })
  return { email: REVIEW_EMAIL, password, expiresAt }
}

type Db = Parameters<Parameters<typeof runWrites>[0]>[0]

async function addSampleData(db: Db, ownerId: string, teamId: string, now: Date) {
  const hoursFromNow = (hours: number) => new Date(now.getTime() + hours * HOUR_MS)
  const scope = { ownerId, teamId }

  const drivers: { id: string; name: string }[] = []
  for (const name of ['Sam Driver', 'Alex Driver']) {
    const email = `${name.split(' ')[0].toLowerCase()}${REVIEW_DOMAIN}`
    const { id } = await db.user.create({ data: { email, name }, select: { id: true } })
    await db.teamMember.create({
      data: { teamId, userId: id, inviteeEmail: email, role: 'DRIVER', status: 'ACCEPTED', joinedAt: now },
    })
    drivers.push({ id, name })
  }
  const [sam, alex] = drivers

  const van = await db.vehicle.create({
    data: { ...scope, name: 'Van 1', vehicleType: 'van', year: 2023, driver: sam.name, assignedDriverId: sam.id },
    select: { id: true, name: true },
  })
  const truck = await db.vehicle.create({
    data: {
      ...scope,
      name: 'Box truck',
      vehicleType: 'truck',
      year: 2021,
      driver: alex.name,
      assignedDriverId: alex.id,
    },
    select: { id: true, name: true },
  })
  await db.maintenanceTask.create({
    data: {
      ...scope,
      title: 'Oil change',
      type: 'Oil change',
      vehicleId: truck.id,
      vehicleName: truck.name,
      dueDate: hoursFromNow(5 * 24),
      priority: 'medium',
    },
  })

  const clients = [
    { name: 'Maple Street Bakery', type: 'cafe', address: '12 Maple St, Toronto' },
    { name: 'Harbour Hotel', type: 'hotel', address: '200 Lake Shore Blvd, Toronto' },
    { name: 'Northside Office Supply', type: 'office', address: '48 Finch Ave, Toronto' },
  ]
  for (const client of clients) await db.client.create({ data: { ...scope, ...client } })

  const [bakery, hotel, office] = clients
  const assigned = (driver: { id: string; name: string }, vehicleId: string) => ({
    driver: driver.name,
    assignedDriverId: driver.id,
    vehicleId,
  })
  const deliveries = [
    { stop: bakery, status: 'delivered', hours: -3, items: 4, progress: 100, ...assigned(sam, van.id) },
    { stop: hotel, status: 'in-transit', hours: 1, items: 12, progress: 50, ...assigned(sam, van.id) },
    { stop: office, status: 'pending', hours: 3, items: 6, progress: 0, ...assigned(alex, truck.id) },
    { stop: bakery, status: 'pending', hours: 26, items: 3, progress: 0 },
  ]
  for (const { stop, hours, ...rest } of deliveries) {
    const delivery = await db.delivery.create({
      data: {
        ...scope,
        ...rest,
        customer: stop.name,
        address: stop.address,
        scheduledTime: hoursFromNow(hours),
        completedTime: rest.status === 'delivered' ? hoursFromNow(hours) : null,
      },
      select: { id: true },
    })
    await db.deliveryEvent.create({ data: { deliveryId: delivery.id, status: rest.status, createdBy: ownerId } })
  }
}
