import test from 'node:test'
import assert from 'node:assert/strict'
import { paymentTimeout } from './checkout.ts'
import { canReserve } from './inventory.ts'
import { orderTotal } from './pricing.ts'

const cart = {price: 1250, quantity: 2, stock: 4, latencyMs: 70, vip: false, attempts: 1}
test('Two items at full price', () => assert.equal(orderTotal(cart), 2500))
test('VIPs pay a reduced amount', () => {
  const amount = orderTotal({...cart, vip: true})
  assert.ok(amount > 0 && amount < 2500)
})
test('Stock is available', () => assert.equal(canReserve(cart), true))
test('Overselling is blocked', () => assert.equal(canReserve({...cart, stock: 1}), false))
test('Fast payment succeeds', () => assert.ok(paymentTimeout(cart) >= cart.latencyMs))
