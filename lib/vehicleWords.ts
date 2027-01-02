/** Saved vehicle values and the words people see for them. */
export const VEHICLE_TYPES: Record<string, string> = {
  van: 'Van',
  truck: 'Truck',
  'box-truck': 'Box truck',
  flatbed: 'Flatbed',
  refrigerated: 'Refrigerated',
  pickup: 'Pickup',
  other: 'Other',
}

export const VEHICLE_STATUS: Record<'active' | 'inactive' | 'delayed', string> = {
  active: 'In use',
  inactive: 'Not in use',
  delayed: 'Delayed',
}

/** "Van, ABC 123" */
export function vehicleKind(vehicle: { vehicleType?: string; licensePlate?: string }): string {
  const type = vehicle.vehicleType && (VEHICLE_TYPES[vehicle.vehicleType] ?? vehicle.vehicleType)
  return [type, vehicle.licensePlate].filter(Boolean).join(', ')
}
