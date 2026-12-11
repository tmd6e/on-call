import type { Order } from './order.ts'

/** Compute the amount to capture. Never round individual line items. */
export function orderTotal(order: Order): number {
  const subtotal = order.price * order.quantity
  const discount = order.vip ? 0.10 : 0
  return Math.round(subtotal * (1 - discount))
}
