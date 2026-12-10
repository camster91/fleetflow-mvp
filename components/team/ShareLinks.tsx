import { useState } from 'react'
import { Check, Copy } from 'lucide-react'
import { Card } from '../ui/Card'

export interface ShareLink {
  kind: 'invite' | 'reset'
  email: string
  path: string
}

/** Links the owner sends by hand, by text or chat. */
export function ShareLinks({ links }: { links: ShareLink[] }) {
  const [copied, setCopied] = useState('')
  return (
    <Card className="mb-6">
      <h2 className="text-lg font-semibold text-slate-900">Send {links.length === 1 ? 'this link' : 'these links'}</h2>
      <p className="mt-1 text-sm text-slate-600">
        Text or message each link to that person only. Anyone with the link can set the password.
      </p>
      <ul className="mt-4 space-y-4">
        {links.map((link) => {
          const url = window.location.origin + link.path
          return (
            <li key={link.email}>
              <p className="text-sm font-medium text-slate-700">
                {link.kind === 'reset' ? 'Password reset' : 'Invitation'} for {link.email}
              </p>
              <div className="mt-1 flex gap-2">
                <input
                  readOnly
                  value={url}
                  aria-label={`Link for ${link.email}`}
                  onFocus={(event) => event.target.select()}
                  className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-700"
                />
                <button
                  type="button"
                  aria-label={`Copy link for ${link.email}`}
                  onClick={() =>
                    navigator.clipboard.writeText(url).then(
                      () => setCopied(link.path),
                      () => undefined
                    )
                  }
                  className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-emerald-900 px-4 text-sm font-semibold text-white hover:bg-emerald-800"
                >
                  {copied === link.path ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                  {copied === link.path ? 'Copied' : 'Copy'}
                </button>
              </div>
            </li>
          )
        })}
      </ul>
    </Card>
  )
}
