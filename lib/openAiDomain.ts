import { prisma } from './prisma'
import { decryptSecret, encryptSecret } from './cryptoSecrets'

/**
 * The code OpenAI gives when Stopline is submitted to ChatGPT's directory. The app shows it at
 * /.well-known/openai-apps-challenge to prove the address is ours, so it is public once saved.
 */
const SETTING_KEY = 'openai-domain-code'
export const OPENAI_DOMAIN_CODE = /^[A-Za-z0-9._~=-]{8,300}$/

export async function loadOpenAiDomainCode(): Promise<string | null> {
  const row = await prisma.platformSetting.findUnique({ where: { key: SETTING_KEY } })
  if (!row) return null
  try {
    return decryptSecret(row.envelope)
  } catch {
    return null
  }
}

export async function saveOpenAiDomainCode(code: string, updatedById: string): Promise<void> {
  if (!code) {
    await prisma.platformSetting.deleteMany({ where: { key: SETTING_KEY } })
    return
  }
  const envelope = encryptSecret(code)
  await prisma.platformSetting.upsert({
    where: { key: SETTING_KEY },
    create: { key: SETTING_KEY, envelope, updatedById },
    update: { envelope, updatedById },
  })
}
