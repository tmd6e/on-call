import { test, type TestContext } from "node:test"
import assert from "node:assert/strict"
import { mkdtempSync, rmSync } from "node:fs"
import { join } from "node:path"
import { tmpdir } from "node:os"
import { createBusiness } from "./business.ts"
import { generateCompany } from "./company.ts"

const standard = (i: any) => ({
  total: i.price * i.quantity,
  timeoutMs: 1200,
  allowed: i.stock >= i.quantity,
})
function fixture(t: TestContext) {
  const dir = mkdtempSync(join(tmpdir(), "relay-biz-"))
  let b = createBusiness(dir, standard)
  t.after(() => {
    b.close()
    rmSync(dir, { force: true, recursive: true, maxRetries: 3 })
  })
  return {
    get b() {
      return b
    },
    reload() {
      b.close()
      b = createBusiness(dir, standard)
    },
    act: (type: string, body: any) => b.action("business." + type, body, "Harper") as any,
    fastForward: (s: number) => b.tick(b.snapshot().now + s * 1000, s),
  }
}

test("a repeated checkout request returns one receipt across restarts and refunds are applied once", (t) => {
  const f = fixture(t)
  const before = f.b.snapshot()
  const params = { id: 1, quantity: 2, key: "phone-checkout" }
  const paid = f.act("order", params)
  assert.equal(paid.status, "paid")
  f.reload()
  const duplicate = f.act("order", params)
  assert.equal(duplicate.replayed, true)
  assert.equal(duplicate.id, paid.id)
  assert.equal(f.b.snapshot().orders, before.orders + 1)
  assert.equal(f.b.snapshot().inventory, before.inventory - 2)
  assert.throws(() => f.act("order", { ...params, quantity: 1 }))
  f.act("refund", { id: paid.id })
  assert.throws(() => f.act("refund", { id: paid.id }))
  assert.equal(f.b.snapshot().revenue, before.revenue)
  assert.equal(f.b.snapshot().inventory, before.inventory)
})

test("all five drills change runtime behavior and require targeted mitigations", (t) => {
  const f = fixture(t)
  for (const { id } of f.b.snapshot().scenarios) {
    f.act("inject", { id })
    const bad = f.b.snapshot()
    assert.equal(bad.activeFault, id)
    assert.ok(bad.unhealthy && bad.symptom)
    assert.throws(() => f.act("inject", { id }))
    if (id === "worker") {
      f.fastForward(150)
      assert.ok(f.b.snapshot().backlog > bad.backlog)
    } else {
      f.fastForward(30)
      assert.ok(f.b.snapshot().lostRevenue > bad.lostRevenue)
      assert.ok(f.b.snapshot().logs.some((row) => row.level === "error"))
    }
    f.act("recover", { id })
    assert.equal(f.b.snapshot().unhealthy, false)
    assert.equal(f.b.snapshot().activeFault, null)
  }
})

test("live database updates have a preview and affect real customer checkouts", (t) => {
  const f = fixture(t)
  const query = "UPDATE products SET stock=0"
  assert.equal(f.act("sql", { query }).changes, 6)
  assert.ok(f.b.snapshot().inventory)
  f.act("sql", { query, confirm: true })
  assert.equal(f.b.snapshot().activeFault, "inventory")
  const failed = f.act("order", { id: 2, quantity: 2 })
  assert.equal(failed.status, "failed")
  const result = f.act("sql", {
    query: "SELECT status, COUNT(*) AS requests FROM orders WHERE status='failed' GROUP BY status;",
  })
  assert.equal(result.rows[0].requests, 1)
  f.act("sql", { query: "UPDATE products SET stock=500 WHERE stock=0", confirm: true })
  assert.equal(f.b.snapshot().inventory, 3000)
  assert.equal(f.act("order", { id: 2, quantity: 2 }).status, "paid")
  f.act("sql", { query: "UPDATE runtime SET value = 0 WHERE key = 'worker_enabled';", confirm: true })
  assert.equal(f.b.snapshot().activeFault, "worker")
})

test("shared SQL rejects filesystem, extension, recursive, large allocation and cross-product queries", (t) => {
  const f = fixture(t)
  for (const query of [
    "ATTACH DATABASE '../outside.db' AS ext",
    "SELECT * FROM orders; DROP TABLE orders",
    "SELECT load_extension('/tmp/fake') FROM orders",
    "SELECT readfile('/etc/hosts') FROM orders",
    "SELECT 'zeroblob'(100) FROM orders",
    "SELECT 'randomblob'(1000) FROM orders",
    "SELECT * FROM orders, customers",
    "SELECT * FROM orders JOIN orders ON true",
    "SELECT * FROM orders WHERE id IN (SELECT id FROM orders)",
    "SELECT * FROM sqlite_master",
    "UPDATE runtime SET value=5000 WHERE key='checkout_replicas'",
    "DELETE FROM customers",
    "SELECT printf(1000) FROM orders",
    "WITH RECURSIVE x(i) AS (SELECT 1) SELECT * FROM x",
    "SELECT * FROM checkpoint",
    "SELECT * FROM customers /* limit */",
    "SELECT * FROM orders AS a, orders AS b",
  ])
    assert.throws(() => f.act("sql", { query, confirm: true }), query)
  assert.equal(f.act("sql", { query: "SELECT * FROM orders" }).rows.length, 100)
})

test("provider outage overrides deployed rules and cannot be fixed with an unrelated repair", (t) => {
  const f = fixture(t)
  f.b.setProviderOnline(false)
  f.act("recover", { id: "gateway" })
  assert.ok(f.b.snapshot().unhealthy)
  assert.equal(f.act("order", { id: 1 }).status, "failed")
  f.b.setProviderOnline(true)
  assert.equal(f.act("order", { id: 1 }).status, "paid")
})

test("new company seeds change the retail niche, product mix and policy without changing a saved run", () => {
  const companies = Array.from({ length: 350 }, (_, i) => generateCompany(i))
  assert.equal(new Set(companies.map((c) => c.sector)).size, 12)
  assert.ok(new Set(companies.map((c) => c.name)).size > 120)
  assert.ok(new Set(companies.map((c) => c.repo)).size > 220)
  for (const c of companies) {
    assert.deepEqual(c, generateCompany(c.seed))
    assert.match(c.slug, /^[a-z]+-[a-z]+$/)
    assert.match(c.color, /^#[\da-f]{6}$/i)
    assert.equal(c.products.length, 6)
    assert.equal(new Set(c.products.map(([name]) => name)).size, 6)
    assert.ok(c.products.every(([, , price]) => Number.isInteger(price) && price > 0))
    assert.ok(c.timeout >= 500 && c.timeout <= 1400)
    assert.ok(c.discount >= 4 && c.discount <= 18)
  }
})

test("the generated company stocks and charges for its own products", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "relay-shop-"))
  const company = generateCompany(771)
  const b = createBusiness(dir, standard, company)
  t.after(() => {
    b.close()
    rmSync(dir, { force: true, recursive: true, maxRetries: 3 })
  })
  assert.deepEqual(
    b.snapshot().products.map((p) => [p.name, p.category, p.price * 100]),
    company.products,
  )
  const receipt: any = b.action("business.order", { id: 1 }, "Harper")
  assert.equal(receipt.amount, company.products[0][2] / 100)
  assert.equal(b.snapshot().recentOrders[0].product, company.products[0][0])
})
