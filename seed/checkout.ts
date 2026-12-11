import type { Order } from './order.ts'

/** Budget for authorization, including upstream processing time. */
export function paymentTimeout(order: Order): number {
  const baseMs = 1200
  const retryMs = order.attempts > 1 ? 400 : 0
  return baseMs + retryMs
}
