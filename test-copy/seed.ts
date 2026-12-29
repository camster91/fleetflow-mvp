/** Made-up people and stops for the test copy. */
export interface TestDb {
  prepare(sql: string): TestStatement
  batch(statements: TestStatement[]): Promise<unknown>
}
export interface TestStatement {
  bind(...values: unknown[]): TestStatement
  first<T>(): Promise<T | null>
}

export const PEOPLE = {
  owner: { id: 'test-owner', email: 'owner@example.com', name: 'Test Owner', role: 'admin', home: '/deliveries' },
  driver: { id: 'test-driver', email: 'driver@example.com', name: 'Sam Driver', role: 'user', home: '/dashboard' },
} as const
export type Person = keyof typeof PEOPLE

const TEAM = 'test-team'
const START = '1 Depot Road, Toronto, ON'
const STOPS: Array<[customer: string, address: string, items: number, dropoff: string | null]> = [
  ['Corner Bakery', '12 Test Street, Toronto, ON', 2, null],
  ['Lakeside Cafe', '48 Test Street, Toronto, ON', 1, 'Leave with the front counter.'],
  ['Pine Grocery', '230 Test Street', 6, null],
  ['Hill Florist', '77 Test Street, Toronto, ON', 1, null],
  ['East Side Family Diner and Catering', '905 Test Street East, Unit 14, Toronto, ON', 3, 'Back door, ring twice.'],
  ['North Books', '16 Test Street, Toronto, ON', 4, null],
  ['Market Deli', '340 Test Street, Toronto, ON', 2, null],
]
const TABLES = [
  'IdempotencyKey',
  'AuditLog',
  'DeliveryEvent',
  'Delivery',
  'MaintenanceTask',
  'Client',
  'Vehicle',
  'PlatformSetting',
  'Subscription',
  'TeamMember',
  'Team',
  'User',
]

/** Wipes the test database and puts the made-up people and stops back. */
export async function startOver(db: TestDb): Promise<void> {
  const time = (offsetSeconds = 0) => new Date(Date.now() + offsetSeconds * 1000).toISOString().replace('Z', '+00:00')
  const now = time()
  const { owner, driver } = PEOPLE
  const person = 'INSERT INTO User (id, email, name, role, onboardingCompleted, updatedAt) VALUES (?, ?, ?, ?, 1, ?)'
  await db.batch([
    ...TABLES.map((table) => db.prepare(`DELETE FROM "${table}"`)),
    db.prepare(person).bind(owner.id, owner.email, owner.name, owner.role, now),
    db.prepare(person).bind(driver.id, driver.email, driver.name, driver.role, now),
    db
      .prepare('INSERT INTO Team (id, name, ownerId, address, updatedAt) VALUES (?, ?, ?, ?, ?)')
      .bind(TEAM, 'Test Deliveries', owner.id, START, now),
    db
      .prepare('INSERT INTO TeamMember (id, teamId, userId, role, status) VALUES (?, ?, ?, ?, ?)')
      .bind('test-member', TEAM, driver.id, 'DRIVER', 'ACCEPTED'),
    ...STOPS.map(([customer, address, items, dropoff], index) =>
      db
        .prepare(
          `INSERT INTO Delivery (id, customer, address, items, dropoffInstructions, driver, assignedDriverId, ownerId, teamId, createdAt, updatedAt)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .bind(
          `test-stop-${index + 1}`,
          customer,
          address,
          items,
          dropoff,
          driver.name,
          driver.id,
          owner.id,
          TEAM,
          time(index - STOPS.length),
          now
        )
    ),
  ])
}
