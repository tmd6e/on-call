import type { Order } from './order.ts'

/** Standalone cart reservations. The database confirms stock at payment. */
export function canReserve(order: Order): boolean {
  return order.quantity > 0 && order.quantity <= order.stock
}
