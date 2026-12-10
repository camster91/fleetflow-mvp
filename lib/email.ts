// Email service using Mailgun's HTTP API
const baseUrl = process.env.MAILGUN_BASE_URL || 'https://api.mailgun.net/v3'
const domain = process.env.MAILGUN_DOMAIN

const FROM_EMAIL = process.env.FROM_EMAIL || 'Fleetvera <notifications@fleetflow.ashbi.ca>'

export function getEmailAppUrl(env: NodeJS.ProcessEnv = process.env): string | null {
  const configured = (env.NEXTAUTH_URL || env.NEXT_PUBLIC_APP_URL)?.trim()
  if (!configured) return null
  try {
    const url = new URL(configured)
    if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) return null
    return url.origin
  } catch {
    return null
  }
}

const CONFIGURED_APP_URL = getEmailAppUrl()
const APP_URL = CONFIGURED_APP_URL || 'http://localhost:3000'
const APP_NAME = process.env.NEXT_PUBLIC_APP_NAME || 'Fleetvera'
const MAILGUN_DOMAIN = domain || ''

export function escapeHtml(value: string): string {
  return value.replace(
    /[&<>"']/g,
    (character) =>
      ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      })[character] || character
  )
}

function safeEmailSubject(value: string): string {
  return value.replace(/[\r\n]+/g, ' ').trim()
}

export interface DeliveryMetadata {
  correlationId?: string
}

export interface SendEmailOptions {
  to: string | string[]
  subject: string
  html: string
  text?: string
  from?: string
  cc?: string | string[]
  bcc?: string | string[]
  replyTo?: string
  metadata?: DeliveryMetadata
}

export interface EmailResult {
  success: boolean
  messageId?: string
  /** Sanitized compatibility alias; never contains provider response text. */
  error?: string
  errorCode?:
    | 'configuration_error'
    | 'provider_unavailable'
    | 'provider_rate_limited'
    | 'provider_rejected'
    | 'delivery_exception'
    | 'delivery_timeout'
}

// Base email template with brand styling
function getBaseEmailTemplate(content: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${APP_NAME}</title>
  <style>
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
      line-height: 1.6;
      color: #1e293b;
      background-color: #f8fafc;
      margin: 0;
      padding: 0;
    }
    .container {
      max-width: 600px;
      margin: 0 auto;
      background-color: #ffffff;
      border-radius: 8px;
      overflow: hidden;
      box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
    }
    .header {
      background: linear-gradient(135deg, #1e3a8a 0%, #1e40af 100%);
      padding: 32px 24px;
      text-align: center;
    }
    .header h1 {
      color: #ffffff;
      margin: 0;
      font-size: 24px;
      font-weight: 600;
    }
    .content {
      padding: 32px 24px;
    }
    .button {
      display: inline-block;
      background: linear-gradient(135deg, #1e3a8a 0%, #1e40af 100%);
      color: #ffffff !important;
      text-decoration: none;
      padding: 12px 24px;
      border-radius: 6px;
      font-weight: 500;
      margin: 16px 0;
    }
    .footer {
      background-color: #f1f5f9;
      padding: 24px;
      text-align: center;
      font-size: 12px;
      color: #64748b;
    }
    .footer a {
      color: #1e40af;
      text-decoration: none;
    }
    .warning {
      background-color: #fef3c7;
      border-left: 4px solid #f59e0b;
      padding: 12px 16px;
      margin: 16px 0;
      border-radius: 0 4px 4px 0;
    }
    .info-box {
      background-color: #eff6ff;
      border: 1px solid #dbeafe;
      border-radius: 6px;
      padding: 16px;
      margin: 16px 0;
    }
    .code {
      font-family: 'Courier New', monospace;
      background-color: #f1f5f9;
      padding: 2px 6px;
      border-radius: 3px;
      font-size: 14px;
    }
    @media only screen and (max-width: 600px) {
      .container {
        width: 100% !important;
        border-radius: 0;
      }
      .content {
        padding: 24px 16px;
      }
    }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h1>${APP_NAME}</h1>
    </div>
    <div class="content">
      ${content}
    </div>
    <div class="footer">
      <p>&copy; ${new Date().getFullYear()} ${APP_NAME}. All rights reserved.</p>
      <p style="margin-top: 16px; color: #94a3b8;">
        This email was sent from ${APP_URL}
      </p>
    </div>
  </div>
</body>
</html>`
}

// Send email wrapper with error handling
export async function sendEmail({
  to,
  subject,
  html,
  text = '',
  from = FROM_EMAIL,
  cc,
  bcc,
  replyTo,
  metadata,
}: SendEmailOptions): Promise<EmailResult> {
  try {
    if (process.env.NODE_ENV === 'production' && !CONFIGURED_APP_URL) {
      return { success: false, errorCode: 'configuration_error', error: 'configuration_error' }
    }
    const apiKey = process.env.MAILGUN_API_KEY
    // In development, a missing key just skips sending. In production it is reported as an error.
    if (!apiKey || !domain) {
      if (process.env.NODE_ENV !== 'production') {
        console.info({
          event: 'email.delivery.skipped',
          provider: 'mailgun',
          recipientCount: Array.isArray(to) ? to.length : 1,
          correlationId: metadata?.correlationId,
        })
        return { success: true }
      }
      throw new Error('MAILGUN_API_KEY and MAILGUN_DOMAIN must be set')
    }

    const form = new FormData()
    const append = (name: string, value?: string | string[]) => {
      for (const item of Array.isArray(value) ? value : value ? [value] : []) form.append(name, item)
    }
    append('from', from)
    append('to', to)
    append('cc', cc)
    append('bcc', bcc)
    append('subject', subject)
    append('html', html)
    append('text', text)
    append('h:Reply-To', replyTo)
    append('v:correlation-id', metadata?.correlationId)
    const response = await fetch(`${baseUrl}/${domain}/messages`, {
      method: 'POST',
      headers: { Authorization: `Basic ${btoa(`api:${apiKey}`)}` },
      body: form,
    })
    if (!response.ok) throw Object.assign(new Error('Mailgun rejected the message'), { status: response.status })
    const result = (await response.json()) as { id?: string }

    return { success: true, messageId: result.id }
  } catch (error: unknown) {
    const status =
      typeof error === 'object' && error && 'status' in error
        ? Number((error as { status?: unknown }).status)
        : undefined
    const errorCode: EmailResult['errorCode'] =
      status === 429
        ? 'provider_rate_limited'
        : status && status >= 500
          ? 'provider_unavailable'
          : status
            ? 'provider_rejected'
            : process.env.NODE_ENV === 'production'
              ? 'configuration_error'
              : 'delivery_exception'
    return { success: false, errorCode, error: errorCode }
  }
}

// Send security alert email
export async function sendSecurityAlertEmail(
  email: string,
  name: string,
  alertType: 'login' | 'password_changed' | '2fa_enabled' | '2fa_disabled',
  details: { ip?: string; location?: string; time?: string; device?: string }
) {
  const alertMessages = {
    login: {
      title: 'New Sign-In Detected',
      message: 'A new sign-in was detected on your account.',
    },
    password_changed: {
      title: 'Password Changed',
      message: 'Your password was recently changed.',
    },
    '2fa_enabled': {
      title: 'Two-Factor Authentication Enabled',
      message: 'Two-factor authentication has been enabled on your account.',
    },
    '2fa_disabled': {
      title: 'Two-Factor Authentication Disabled',
      message: 'Two-factor authentication has been disabled on your account.',
    },
  }

  const alert = alertMessages[alertType]
  if (!alert) {
    return { success: false, error: 'Invalid alert type' }
  }
  const settingsUrl = `${APP_URL}/settings/security`
  const safeName = escapeHtml(name || 'there')
  const safeDetails = {
    ip: details.ip && escapeHtml(details.ip),
    location: details.location && escapeHtml(details.location),
    device: details.device && escapeHtml(details.device),
    time: details.time && escapeHtml(details.time),
  }

  const html = getBaseEmailTemplate(`
    <h2 style="margin-top: 0; color: #1e293b;">${alert.title}</h2>
    <p>Hi ${safeName},</p>
    <p>${alert.message}</p>
    
    ${
      safeDetails.ip
        ? `
    <div class="info-box">
      <h4 style="margin-top: 0; color: #1e40af;">Details</h4>
      <p style="margin: 4px 0;"><strong>IP Address:</strong> ${safeDetails.ip}</p>
      ${safeDetails.location ? `<p style="margin: 4px 0;"><strong>Location:</strong> ${safeDetails.location}</p>` : ''}
      ${safeDetails.device ? `<p style="margin: 4px 0;"><strong>Device:</strong> ${safeDetails.device}</p>` : ''}
      ${safeDetails.time ? `<p style="margin: 4px 0;"><strong>Time:</strong> ${safeDetails.time}</p>` : ''}
    </div>
    `
        : ''
    }
    
    <div class="warning">
      <strong>Not you?</strong> If you don't recognize this activity, please secure your account immediately by changing your password.
    </div>
    
    <div style="text-align: center; margin: 32px 0;">
      <a href="${settingsUrl}" class="button">Review Account Security</a>
    </div>
  `)

  const text = `
${alert.title}

Hi ${name || 'there'},

${alert.message}

${
  details.ip
    ? `Details:
- IP Address: ${details.ip}
${details.location ? `- Location: ${details.location}` : ''}
${details.device ? `- Device: ${details.device}` : ''}
${details.time ? `- Time: ${details.time}` : ''}
`
    : ''
}

Not you? If you don't recognize this activity, please secure your account immediately:
${settingsUrl}

---
${APP_NAME}
${APP_URL}
  `.trim()

  return sendEmail({
    to: email,
    subject: `Security Alert: ${alert.title} - ${APP_NAME}`,
    html,
    text,
  })
}

// Send magic login code email
export async function sendBackupCodesEmail(
  email: string,
  name: string,
  backupCodes: string[]
): Promise<{ success: boolean; error?: string }> {
  const safeName = escapeHtml(name || 'there')
  const codesHtml = backupCodes
    .map(
      (code) =>
        `<code class="code" style="display: inline-block; margin: 4px; padding: 8px 12px; font-size: 16px;">${escapeHtml(code)}</code>`
    )
    .join('')

  const codesText = backupCodes.join('\n')

  const html = getBaseEmailTemplate(`
    <h2 style="margin-top: 0; color: #1e293b;">Two-Factor Authentication Backup Codes</h2>
    <p>Hi ${safeName},</p>
    <p>You've enabled two-factor authentication on your ${APP_NAME} account. Here are your backup codes:</p>
    
    <div class="info-box" style="text-align: center;">
      ${codesHtml}
    </div>
    
    <div class="warning">
      <strong>Important:</strong> Save these codes in a secure location. Each code can only be used once. If you lose access to your authenticator app, you'll need these codes to sign in.
    </div>
    
    <p style="color: #64748b; font-size: 14px;">
      These codes were generated when you set up 2FA. If you didn't enable 2FA or believe your account has been compromised, please contact support immediately.
    </p>
  `)

  const text = `
Two-Factor Authentication Backup Codes

Hi ${name || 'there'},

You've enabled two-factor authentication on your ${APP_NAME} account. Here are your backup codes:

${codesText}

IMPORTANT: Save these codes in a secure location. Each code can only be used once. 
If you lose access to your authenticator app, you'll need these codes to sign in.

If you didn't enable 2FA or believe your account has been compromised, please contact support immediately.

---
${APP_NAME}
${APP_URL}
  `.trim()

  return sendEmail({
    to: email,
    subject: `Your 2FA Backup Codes - ${APP_NAME}`,
    html,
    text,
  })
}

export async function sendLoginCodeEmail(
  email: string,
  name: string,
  code: string,
  metadata?: DeliveryMetadata
): Promise<EmailResult> {
  const safeName = escapeHtml(name || 'there')
  const safeCode = escapeHtml(code)
  const html = getBaseEmailTemplate(`
    <h2 style="margin-top: 0; color: #1e293b;">Your Login Code</h2>
    <p>Hi ${safeName},</p>
    <p>Use the code below to sign in to your ${APP_NAME} account:</p>

    <div style="text-align: center; margin: 32px 0;">
      <div style="display: inline-block; background: #f1f5f9; border: 2px solid #e2e8f0; border-radius: 12px; padding: 20px 40px;">
        <span style="font-family: 'Courier New', monospace; font-size: 36px; font-weight: 700; letter-spacing: 8px; color: #1e3a8a;">${safeCode}</span>
      </div>
    </div>

    <div class="warning">
      <strong>This code expires in 10 minutes.</strong> If you didn't request this, you can safely ignore this email.
    </div>

    <p style="color: #64748b; font-size: 14px;">
      For security, never share this code with anyone. ${APP_NAME} will never ask you for this code.
    </p>
  `)

  const text = `
Your Login Code

Hi ${name || 'there'},

Your ${APP_NAME} login code is: ${code}

This code expires in 10 minutes.

If you didn't request this, you can safely ignore this email.

---
${APP_NAME}
${APP_URL}
  `.trim()

  return sendEmail({
    to: email,
    subject: `${code} is your ${APP_NAME} login code`,
    html,
    text,
    metadata,
  })
}

/**
 * Operations alert for the address set in /admin/settings. `facts` must be content-free (route
 * templates, job names, error class names): never request bodies, error messages or customer data.
 */
// Re-export for convenience
export async function sendTeamInvitationEmail(
  email: string,
  invitedByName: string,
  role: string,
  teamName: string,
  invitationId: string
): Promise<{ success: boolean; error?: string }> {
  const inviteUrl = `${APP_URL}/accept-invite/${encodeURIComponent(invitationId)}`
  const displayRole = role.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
  const safeInviterName = escapeHtml(invitedByName)
  const safeTeamName = escapeHtml(teamName)
  const safeAppName = escapeHtml(APP_NAME)
  const safeDisplayRole = escapeHtml(displayRole)

  const html = getBaseEmailTemplate(`
    <h2 style="margin-top: 0; color: #1e293b;">You've been invited to ${safeAppName}</h2>
    <p>Hi there,</p>
    <p><strong>${safeInviterName}</strong> has invited you to join <strong>${safeTeamName}</strong> on ${safeAppName} as a <strong>${safeDisplayRole}</strong>.</p>

    <div style="text-align: center; margin: 32px 0;">
      <a href="${inviteUrl}" class="button">Accept Invitation</a>
    </div>

    <div class="info-box">
      <p style="margin: 0;"><strong>Or copy and paste this link:</strong></p>
      <p style="margin: 8px 0 0 0; word-break: break-all;">
        <a href="${inviteUrl}" style="color: #1e40af;">${inviteUrl}</a>
      </p>
    </div>

    <p style="color: #64748b; font-size: 14px;">
      Sign in with this email address and its one-time login code to accept the invitation. If you weren't expecting this invitation, you can safely ignore this email.
    </p>
  `)

  const text = `
You've been invited to ${APP_NAME}

Hi there,

${invitedByName} has invited you to join ${teamName} on ${APP_NAME} as a ${displayRole}.

Sign in here to accept:
${inviteUrl}

If you weren't expecting this invitation, you can safely ignore this email.

---
${APP_NAME}
${APP_URL}
  `.trim()

  return sendEmail({
    to: email,
    subject: safeEmailSubject(`${invitedByName} invited you to ${teamName} on ${APP_NAME}`),
    html,
    text,
  })
}

export { FROM_EMAIL, APP_URL, APP_NAME, MAILGUN_DOMAIN }
