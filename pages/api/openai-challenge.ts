import type { NextApiRequest, NextApiResponse } from 'next'
import { loadOpenAiDomainCode } from '../../lib/openAiDomain'

/** Served at /.well-known/openai-apps-challenge (next.config.js): the bare code, as OpenAI asks. */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET')
    return res.status(405).json({ error: 'Method not allowed' })
  }
  const code = await loadOpenAiDomainCode()
  res.setHeader('Content-Type', 'text/plain; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store')
  return code ? res.status(200).send(code) : res.status(404).send('Not found')
}
