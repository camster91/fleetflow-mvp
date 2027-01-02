import type { Client } from './fleet'

export const CLIENT_TYPES: Record<Client['type'], string> = {
  restaurant: 'Restaurant',
  hotel: 'Hotel',
  office: 'Office',
  retail: 'Shop',
  warehouse: 'Warehouse',
  cafe: 'Cafe',
  institution: 'School, hospital or other institution',
  other: 'Other',
}

export const DELIVERY_FREQUENCIES: Record<NonNullable<Client['deliveryFrequency']>, string> = {
  daily: 'Every day',
  weekly: 'Every week',
  'bi-weekly': 'Every two weeks',
  monthly: 'Every month',
  'as-needed': 'When they order',
}
