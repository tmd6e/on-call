/** Parcel · all monetary values are in cents. Times are in milliseconds. */
export interface Order {
  price: number
  quantity: number
  stock: number
  latencyMs: number
  vip: boolean
  attempts: number
}
