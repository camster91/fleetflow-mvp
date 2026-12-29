import { prisma } from './prisma'
import { decryptSecret, encryptSecret } from './cryptoSecrets'

/** The platform owner's Google Maps key, saved on /settings/maps and stored encrypted. */
const SETTING_KEY = 'google-maps-key'
export const GOOGLE_MAPS_KEY = /^[A-Za-z0-9._-]{20,200}$/

export async function loadMapsKey(): Promise<string | null> {
  const row = await prisma.platformSetting.findUnique({ where: { key: SETTING_KEY } })
  if (!row) return null
  try {
    return decryptSecret(row.envelope)
  } catch {
    console.error('The saved Google Maps key could not be read; Best route stays off')
    return null
  }
}

export async function saveMapsKey(apiKey: string, updatedById: string): Promise<void> {
  const envelope = encryptSecret(apiKey)
  await prisma.platformSetting.upsert({
    where: { key: SETTING_KEY },
    create: { key: SETTING_KEY, envelope, updatedById },
    update: { envelope, updatedById },
  })
}

export async function clearMapsKey(): Promise<void> {
  await prisma.platformSetting.deleteMany({ where: { key: SETTING_KEY } })
}
