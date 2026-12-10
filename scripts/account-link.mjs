// Makes a one-time link for getting into the live app.
//   npm run account-link                    first administrator (only works while there are no accounts)
//   npm run account-link -- you@example.com reset that account's password
// Add --local to use the local database.
import { execFileSync } from 'node:child_process'
import { createHash, randomBytes } from 'node:crypto'

const args = process.argv.slice(2)
const local = args.includes('--local')
const email = args.find((arg) => !arg.startsWith('--'))?.toLowerCase()
if (email && !/^[a-z0-9._%+-]+@[a-z0-9.-]+$/.test(email)) throw new Error('That is not a valid email address')

const token = randomBytes(32).toString('hex')
const hash = createHash('sha256').update(token).digest('hex')
const days = email ? 1 : 7
const expires = new Date(Date.now() + days * 86_400_000).toISOString().replace('Z', '+00:00')
const source = email
  ? `SELECT 'reset:' || id, '${hash}', '${expires}' FROM User WHERE email = '${email}'`
  : `SELECT 'setup', '${hash}', '${expires}' WHERE NOT EXISTS (SELECT 1 FROM User)`
const target = email ? `(SELECT 'reset:' || id FROM User WHERE email = '${email}')` : `'setup'`
const sql = `DELETE FROM VerificationToken WHERE identifier = ${target}; INSERT INTO VerificationToken (identifier, token, expires) ${source}; SELECT count(*) AS made FROM VerificationToken WHERE token = '${hash}';`

const output = execFileSync(
  'npx',
  ['wrangler', 'd1', 'execute', 'DB', local ? '--local' : '--remote', '--json', '--command', sql],
  {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'inherit'],
  }
)
if (JSON.parse(output).at(-1).results[0].made !== 1) {
  throw new Error(
    email ? 'No account uses that email' : 'An account already exists. Add its email to reset the password.'
  )
}
const origin = local ? 'http://localhost:8787' : 'https://fleetvera.camster915391.workers.dev'
console.log(`${origin}/set-password#${token}`)
