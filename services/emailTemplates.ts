// Email templates for Fleetvera
// All templates return HTML and plain text versions

import { APP_URL } from './emailService'
import { escapeHtml } from '../lib/email'

// Every caller-supplied value is escaped before it is interpolated into HTML
// (text and attributes alike). Numbers and dates go through `esc` too so no
// template has to reason about which inputs are "safe".
const esc = (value: unknown): string => escapeHtml(value === null || value === undefined ? '' : String(value))

// Only http(s) links survive; anything else (javascript:, data:, etc.) becomes '#'.
function safeUrl(value: string): string {
  try {
    const url = new URL(value)
    return url.protocol === 'https:' || url.protocol === 'http:' ? esc(value) : '#'
  } catch {
    return '#'
  }
}

const SAFE_APP_URL = safeUrl(APP_URL)

// Shared payload types — extracted so the email layer can't drift from
// the Prisma schema again. (History: v1→v2→v3 of PR #54 had to chase
// three separate type bugs (id: number vs string, Date? vs string?,
// string? vs string) because the inline types in lib/email.server.ts
// and the template signatures here were duplicated. Now they share a
// single source of truth.)
//
// These are intentionally a subset of the Prisma model — only the
// fields the email layer actually uses. Callers pass Prisma objects
// directly; structural typing makes the assignment work without
// explicit cast.
export type DeliveryEmailPayload = {
  id: string
  customer: string
  address: string
  items: number
  scheduledTime?: Date | null
}

// Brand colors
const BRAND = {
  primary: '#3B82F6',
  primaryDark: '#2563EB',
  success: '#10B981',
  warning: '#F59E0B',
  danger: '#EF4444',
  gray: '#6B7280',
  lightGray: '#F3F4F6',
}

// Base email layout wrapper
function wrapEmail(content: string, title: string): { html: string; text: string } {
  const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${esc(title)}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; line-height: 1.6; color: #374151; margin: 0; padding: 0; background: #F3F4F6; }
    .container { max-width: 600px; margin: 0 auto; background: white; }
    .header { background: linear-gradient(135deg, ${BRAND.primary} 0%, ${BRAND.primaryDark} 100%); padding: 30px; text-align: center; }
    .header h1 { color: white; margin: 0; font-size: 24px; }
    .content { padding: 30px; }
    .footer { background: ${BRAND.lightGray}; padding: 20px; text-align: center; font-size: 12px; color: ${BRAND.gray}; }
    .button { display: inline-block; background: ${BRAND.primary}; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; font-weight: 600; }
    .button:hover { background: ${BRAND.primaryDark}; }
    .alert { padding: 16px; border-radius: 6px; margin: 16px 0; }
    .alert-success { background: #D1FAE5; border-left: 4px solid ${BRAND.success}; }
    .alert-warning { background: #FEF3C7; border-left: 4px solid ${BRAND.warning}; }
    .alert-danger { background: #FEE2E2; border-left: 4px solid ${BRAND.danger}; }
    .card { background: white; border: 1px solid #E5E7EB; border-radius: 8px; padding: 20px; margin: 16px 0; }
    .detail-row { display: flex; justify-content: space-between; padding: 8px 0; border-bottom: 1px solid #E5E7EB; }
    .detail-row:last-child { border-bottom: none; }
    .label { color: ${BRAND.gray}; font-size: 14px; }
    .value { font-weight: 600; }
    @media only screen and (max-width: 600px) {
      .container { width: 100% !important; }
      .content { padding: 20px !important; }
    }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h1>Fleetvera</h1>
    </div>
    <div class="content">
      ${content}
    </div>
    <div class="footer">
      <p>Fleetvera Fleet Operations</p>
      <p><a href="${SAFE_APP_URL}">${SAFE_APP_URL}</a></p>
      <p>This is an automated message. Please do not reply to this email.</p>
    </div>
  </div>
</body>
</html>`

  // Generate plain text version by stripping HTML
  const text = content
    .replace(/<style[\s\S]*?<\/style>/g, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&')
    .trim()

  return { html, text }
}

// ==================== AUTHENTICATION EMAILS ====================

// ==================== VEHICLE EMAILS ====================

// ==================== DELIVERY EMAILS ====================

export type DeliveryStatusPayload = {
  id: string
  customer: string
  status: string
  progress: number
  driver: string | null
}

export function deliveryStatusUpdateEmail(delivery: DeliveryStatusPayload, recipientType: 'customer' | 'admin') {
  // Fixed allow-list: the status string never reaches the style attribute.
  const statusColors: Record<string, string> = {
    pending: BRAND.warning,
    'picked-up': BRAND.primary,
    'in-transit': BRAND.primary,
    delivered: BRAND.success,
    failed: BRAND.danger,
    cancelled: BRAND.danger,
  }

  const statusMessages: Record<string, string> = {
    pending: 'Your delivery is pending and will be dispatched soon.',
    'picked-up': 'Your delivery has been picked up.',
    'in-transit': 'Your delivery is on the way!',
    delivered: 'Your delivery has been completed.',
    failed: 'Your delivery could not be completed.',
    cancelled: 'Your delivery has been cancelled.',
  }
  const statusColor = Object.prototype.hasOwnProperty.call(statusColors, delivery.status)
    ? statusColors[delivery.status]
    : BRAND.gray
  const statusMessage = Object.prototype.hasOwnProperty.call(statusMessages, delivery.status)
    ? statusMessages[delivery.status]
    : 'Your delivery status has been updated.'

  const content = `
    <h2>📦 Delivery Update</h2>
    
    <div class="alert" style="background: ${statusColor}20; border-left-color: ${statusColor};">
      <strong>Status: ${esc(delivery.status.toUpperCase())}</strong>
      <p>${statusMessage}</p>
    </div>
    
    <div class="card">
      <h3>Delivery Information</h3>
      <div class="detail-row">
        <span class="label">Customer</span>
        <span class="value">${esc(delivery.customer)}</span>
      </div>
      <div class="detail-row">
        <span class="label">Driver</span>
        <span class="value">${esc(delivery.driver)}</span>
      </div>
      <div class="detail-row">
        <span class="label">Progress</span>
        <span class="value">${esc(delivery.progress)}%</span>
      </div>
    </div>
    
    ${
      recipientType === 'customer'
        ? `
    <p>Track your delivery in real-time:</p>
    <p style="text-align: center; margin: 30px 0;">
      <a href="${SAFE_APP_URL}/track/${esc(encodeURIComponent(delivery.id))}" class="button">Track Delivery</a>
    </p>
    `
        : `
    <p style="text-align: center; margin: 30px 0;">
      <a href="${SAFE_APP_URL}?tab=deliveries" class="button">View All Deliveries</a>
    </p>
    `
    }
  `
  return wrapEmail(content, 'Delivery Status Update')
}

export function deliveryAssignedEmail(delivery: DeliveryEmailPayload, driverName: string, assignedBy: string) {
  const content = `
    <h2>📦 New Delivery Assignment</h2>
    <p>Hello ${esc(driverName)},</p>
    <p>You have been assigned a new delivery by ${esc(assignedBy)}.</p>
    
    <div class="card">
      <h3>Delivery Details</h3>
      <div class="detail-row">
        <span class="label">Customer</span>
        <span class="value">${esc(delivery.customer)}</span>
      </div>
      <div class="detail-row">
        <span class="label">Address</span>
        <span class="value">${esc(delivery.address)}</span>
      </div>
      <div class="detail-row">
        <span class="label">Items</span>
        <span class="value">${esc(delivery.items)}</span>
      </div>
      ${
        delivery.scheduledTime
          ? `
      <div class="detail-row">
        <span class="label">Scheduled</span>
        <span class="value">${esc(new Date(delivery.scheduledTime).toLocaleString())}</span>
      </div>
      `
          : ''
      }
    </div>
    
    <p style="text-align: center; margin: 30px 0;">
      <a href="${SAFE_APP_URL}?tab=deliveries" class="button">View Delivery</a>
    </p>
    
    <p>Please update the delivery status as you progress.</p>
  `
  return wrapEmail(content, 'New Delivery Assignment')
}

// ==================== MAINTENANCE EMAILS ====================

// ==================== CLIENT EMAILS ====================

// ==================== ANNOUNCEMENT EMAILS ====================

// ==================== REPORT EMAILS ====================

// ==================== VENDING MACHINE EMAILS ====================

// ==================== SUMMARY/NEWSLETTER EMAILS ====================

export { BRAND }
