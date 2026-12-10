import { randomBytes, scrypt, timingSafeEqual } from 'crypto'
import { z } from 'zod'

export const PASSWORD_MIN_LENGTH = 10
export const passwordSchema = z.string().min(PASSWORD_MIN_LENGTH).max(128)

// OWASP's recommended scrypt settings. scrypt is built into Workers, so it runs natively.
function derive(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) =>
    scrypt(password.normalize('NFKC'), salt, 32, { N: 16384, r: 8, p: 5 }, (error, key) =>
      error ? reject(error) : resolve(key)
    )
  )
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16)
  return `scrypt$${salt.toString('base64')}$${(await derive(password, salt)).toString('base64')}`
}

/** Does the same work when there is no stored password, so timing does not reveal which accounts exist. */
export async function verifyPassword(password: string, stored: string | null | undefined): Promise<boolean> {
  const [scheme, salt, key] = (stored ?? '').split('$')
  const valid = scheme === 'scrypt' && Boolean(salt && key)
  const actual = await derive(password, valid ? Buffer.from(salt, 'base64') : Buffer.alloc(16))
  const expected = valid ? Buffer.from(key, 'base64') : Buffer.alloc(0)
  return expected.length === actual.length && timingSafeEqual(expected, actual)
}
