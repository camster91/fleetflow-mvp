import { sendEmail } from '../services/emailService'
import * as templates from '../services/emailTemplates'
import type { DeliveryEmailPayload, DeliveryStatusPayload } from '../services/emailTemplates'

// Helper to send delivery assignment
export async function notifyDeliveryAssigned(
  delivery: DeliveryEmailPayload,
  driverName: string,
  driverEmail: string,
  assignedBy: string
) {
  const { html, text } = templates.deliveryAssignedEmail(delivery, driverName, assignedBy)

  return sendEmail({
    to: driverEmail,
    subject: `New Delivery Assignment: ${delivery.customer}`,
    html,
    text,
  })
}

async function sendToAll(recipients: string[], subject: string, html: string, text: string) {
  return Promise.all(recipients.map((to) => sendEmail({ to, subject, html, text })))
}

// Helper to send delivery status updates
export async function notifyDeliveryStatus(
  delivery: DeliveryStatusPayload,
  recipientEmails: string[],
  recipientType: 'customer' | 'admin' = 'admin'
) {
  const { html, text } = templates.deliveryStatusUpdateEmail(delivery, recipientType)

  return sendToAll(recipientEmails, `Delivery Update: ${delivery.customer} - ${delivery.status}`, html, text)
}
