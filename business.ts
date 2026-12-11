import { DatabaseSync, constants } from "node:sqlite"
import { mkdirSync } from "node:fs"
import { join } from "node:path"
import { randomUUID } from "node:crypto"
import type { Company } from "./company.ts"
import { checkSetting } from "./runtime.ts"

export const scenarios = [
  {
    id: "gateway",
    title: "Provider slowdown",
    description: "Payments begin exceeding the checkout deadline.",
  },
  { id: "pool", title: "Connection leak", description: "A batch process holds the database pool open." },
  {
    id: "inventory",
    title: "Bad stock import",
    description: "The warehouse feed publishes incorrect counts.",
  },
  {
    id: "traffic",
    title: "Campaign surge",
    description: "A newsletter brings in eight times the usual traffic.",
  },
  { id: "worker", title: "Stalled fulfillment", description: "Paid orders pile up in the dispatch queue." },
]

const catalog = [
  ["Ridge 28L", "Daypack", 12900],
  ["Cairn 2P", "Shelter", 24900],
  ["Summit 750", "Bottle", 3200],
  ["Trailhead", "Cap", 2600],
  ["Beacon Mini", "Lantern", 4800],
  ["Alpine Duo", "Cookset", 7900],
]
const names = [
  "Ash",
  "Emery",
  "Jo",
  "Noah",
  "Bryn",
  "Lee",
  "Sara",
  "Dani",
  "Val",
  "Sam",
  "Yara",
  "Uma",
  "Ben",
  "Min",
  "Ari",
  "Cleo",
  "Pat",
  "Ira",
  "Kim",
  "Lou",
]
const surnames = [
  "Tate",
  "Yang",
  "Chan",
  "Flores",
  "Cho",
  "Patel",
  "Ali",
  "Khan",
  "Gray",
  "Ruiz",
  "Diaz",
  "Ito",
  "Green",
  "Ford",
  "Roy",
  "Bell",
  "West",
  "Cruz",
  "Park",
  "Shah",
]
const config = {
  payment_ms: 100,
  pool_size: 30,
  held_connections: 2,
  worker_enabled: 1,
  traffic_factor: 1,
  checkout_replicas: 2,
}
const round = (n: number) => Math.round(n * 100) / 100
const pct = (n: number, d: number) => (d ? round((n * 100) / d) : 0)
const randint = (n: number) => Math.floor(Math.random() * n)
const pick = <T>(items: T[]) => items[randint(items.length)]
const bucket = (time: number) => Math.floor(time / 30000) * 30000
const pad = (n: number) => String(n).padStart(3, "0")
type Metric = {
  time: number
  revenue: number
  orders: number
  errors: number
  visits: number
  latency: number
  rps: number
  activeCustomers: number
  samples: number[]
}
type Product = { id: number; name: string; category: string; price: number; stock: number }
type Env = typeof config
type Context = { env: Env; products: Product[]; rps: number }
type Rules = (input: {
  price: number
  quantity: number
  stock: number
  latencyMs: number
  vip: boolean
  attempts: number
}) => { total: number; allowed: boolean; timeoutMs: number }

export function createBusiness(dir: string, evaluate: Rules, company?: Company) {
  mkdirSync(dir, { recursive: true })
  const database = join(dir, (company?.slug.replace(/[^a-z0-9-]/g, "") || "parcel") + ".sqlite")
  const db = new DatabaseSync(database)
  let providerOnline = true
  db.exec(`
    PRAGMA journal_mode=WAL;
    PRAGMA synchronous=NORMAL;
    PRAGMA foreign_keys=ON;
    CREATE TABLE IF NOT EXISTS products (id INTEGER PRIMARY KEY, name TEXT, category TEXT, price INTEGER, stock INTEGER CHECK(stock BETWEEN 0 AND 1000000));
    CREATE TABLE IF NOT EXISTS stock_backup (id INTEGER PRIMARY KEY, stock INTEGER);
    CREATE TABLE IF NOT EXISTS runtime (key TEXT PRIMARY KEY, value INTEGER CHECK(value BETWEEN 0 AND 100000));
    CREATE TABLE IF NOT EXISTS customers (id INTEGER PRIMARY KEY, name TEXT, vip INTEGER, loyalty INTEGER, visits INTEGER DEFAULT 0, purchases INTEGER DEFAULT 0, churned INTEGER DEFAULT 0);
    CREATE TABLE IF NOT EXISTS orders (id INTEGER PRIMARY KEY AUTOINCREMENT, time INTEGER, customer_id INTEGER, product_id INTEGER, quantity INTEGER, amount INTEGER, status TEXT, trace TEXT UNIQUE, latency INTEGER, reason TEXT, request_key TEXT UNIQUE);
    CREATE INDEX IF NOT EXISTS status_idx ON orders(status, time);
    CREATE TABLE IF NOT EXISTS logs (id INTEGER PRIMARY KEY AUTOINCREMENT, time INTEGER, level TEXT, service TEXT, message TEXT, trace TEXT);
    CREATE TABLE IF NOT EXISTS feedback (id INTEGER PRIMARY KEY AUTOINCREMENT, time INTEGER, customer TEXT, message TEXT, rating INTEGER, trace TEXT);
    CREATE TABLE IF NOT EXISTS checkpoint (id INTEGER PRIMARY KEY, data TEXT);
  `)
  const statements = new Map<string, any>()
  function statement(sql: string) {
    if (!statements.has(sql)) statements.set(sql, db.prepare(sql))
    return statements.get(sql)
  }
  const run = (s: string, ...a: any[]) => statement(s).run(...a)
  const all = (s: string, ...a: any[]): any[] => statement(s).all(...a)
  const get = (s: string, ...a: any[]): any => statement(s).get(...a)
  const readConfig = (): Env =>
    Object.fromEntries(all("SELECT * FROM runtime").map(({ key, value }) => [key, value])) as Env
  const set = (key: keyof Env, value: number) =>
    run("INSERT OR REPLACE INTO runtime VALUES (?,?)", key, value)
  const readProducts = (): Product[] => all("SELECT * FROM products ORDER BY id")
  const initial = get("SELECT data FROM checkpoint WHERE id=1")
  let sim = {
    now: Date.now() - 1800000,
    revenue: 0,
    lostRevenue: 0,
    orders: 0,
    failed: 0,
    visits: 0,
    cost: 0,
    seconds: 0,
    badSeconds: 0,
    series: [] as Metric[],
    lastRestock: 0,
    customerCount: 2400,
    checkoutCarry: 0,
    visitCarry: 0,
    shippingCarry: 0,
    lastCleanup: 0,
    lastSignal: "",
    lastFeedback: 0,
    lastRequest: 0,
    refunded: 0,
    lostCustomers: 0,
    campaignEnd: 0,
  }
  if (initial) sim = JSON.parse(initial.data)
  const save = () => run("INSERT OR REPLACE INTO checkpoint VALUES (1,?)", JSON.stringify(sim))
  function atomic<T>(fn: () => T): T {
    db.exec("BEGIN IMMEDIATE")
    try {
      const result = fn()
      save()
      db.exec("COMMIT")
      return result
    } catch (e) {
      db.exec("ROLLBACK")
      const restore = get("SELECT data FROM checkpoint WHERE id=1")
      if (restore) sim = JSON.parse(restore.data)
      throw e
    }
  }
  const log = (level: string, service: string, message: string, trace = "—") =>
    run(
      "INSERT INTO logs(time,level,service,message,trace) VALUES (?,?,?,?,?)",
      sim.now,
      level,
      service,
      message,
      trace,
    )
  function context(): Context {
    const env = readConfig()
    const base = 23 + 4 * Math.sin(sim.now / 70000) + 2 * Math.cos(sim.now / 21000)
    return { env, products: readProducts(), rps: Math.max(1, Math.round(base * env.traffic_factor)) }
  }
  function metric(c: Context) {
    const time = bucket(sim.now)
    let current = sim.series.at(-1)
    if (!current || current.time !== time) {
      current = {
        time,
        revenue: 0,
        orders: 0,
        errors: 0,
        visits: 0,
        latency: 0,
        rps: 0,
        activeCustomers: 0,
        samples: [],
      }
      sim.series.push(current)
      if (sim.series.length > 60) sim.series.shift()
    }
    current.rps = c.rps
    current.activeCustomers = Math.round(c.rps * 7.8)
    return current
  }
  function payment(c: Context, p: Product, quantity: number, vip: boolean, attempts: number, probe = false) {
    const { env, rps } = c
    const remote = env.payment_ms + (probe ? 55 : randint(101))
    const latency = remote + 32
    const amount = p.price * quantity
    const fail = (service: string, code: number, reason: string, ms: number) => ({
      ok: false,
      service,
      code,
      reason,
      latency: ms,
      amount,
    })
    if (env.held_connections >= env.pool_size)
      return fail(
        "database",
        503,
        `Checkout connection wait exceeded 3s • ${env.held_connections}/${env.pool_size} slots held`,
        3000,
      )
    if (rps > env.checkout_replicas * 36 && (probe || Math.random() > (env.checkout_replicas * 36) / rps))
      return fail(
        "checkout",
        429,
        `Request queue full • ${rps} req/s on ${env.checkout_replicas} replicas`,
        1620,
      )
    if (p.stock < quantity)
      return fail("inventory", 409, `Reservation refused • SKU ${pad(p.id)} has ${p.stock} units`, 46)
    let result
    try {
      result = evaluate({ price: p.price, quantity, stock: p.stock, latencyMs: remote, vip, attempts })
    } catch {
      return fail("checkout", 500, "Checkout policy threw an exception", 36)
    }
    if (
      !result ||
      !Number.isSafeInteger(result.total) ||
      result.total <= 0 ||
      result.total > amount * 2 ||
      !Number.isFinite(result.timeoutMs)
    )
      return fail("checkout", 500, "Checkout policy produced an invalid quote", 32)
    if (!providerOnline)
      return fail("payments", 503, "Payment service unreachable • internal /authorize failed", 5000)
    if (remote > result.timeoutMs)
      return fail(
        "payments",
        504,
        `POST /authorize took ${remote} ms • client deadline ${result.timeoutMs} ms`,
        result.timeoutMs + 32,
      )
    if (!result.allowed) return fail("checkout", 403, "Purchase denied by deployed checkout policy", 42)
    return { ok: true, service: "checkout", code: 201, reason: "", latency, amount: result.total }
  }
  function diagnose(c: Context) {
    const fault =
      c.env.held_connections >= c.env.pool_size
        ? "pool"
        : c.env.payment_ms > 2000
          ? "gateway"
          : c.products.every((p) => !p.stock)
            ? "inventory"
            : c.rps > c.env.checkout_replicas * 36
              ? "traffic"
              : !c.env.worker_enabled
                ? "worker"
                : null
    const result = payment(c, c.products.find((p) => p.stock > 0) ?? c.products[0], 1, false, 1, true)
    const unhealthy = !result.ok || !c.env.worker_enabled
    const symptom = !result.ok
      ? (
          {
            database: "Checkout is timing out while saving orders",
            payments: "Payment authorizations are timing out",
            inventory: "Customers cannot reserve products",
            checkout:
              result.code === 429 ? "Checkout is dropping requests" : "Checkout is rejecting valid orders",
          } as Record<string, string>
        )[result.service]
      : !c.env.worker_enabled
        ? "Paid orders are waiting for dispatch"
        : ""
    return { fault, result, symptom, unhealthy }
  }
  function review(customer: string, message: string, rating: number, trace: string) {
    run(
      "INSERT INTO feedback(time,customer,message,rating,trace) VALUES (?,?,?,?,?)",
      sim.now,
      customer,
      message,
      rating,
      trace,
    )
    sim.lastFeedback = sim.now
  }
  function purchase(c: Context, p: Product, quantity: number, buyer: any, key: string | null = null) {
    const trace = randomUUID().slice(0, 12)
    const result = payment(c, p, quantity, !!buyer.vip, 1)
    const { ok, service, code, reason, amount, latency } = result
    const status = ok ? "paid" : "failed"
    const res = run(
      "INSERT INTO orders(time,customer_id,product_id,quantity,amount,status,trace,latency,reason,request_key) VALUES (?,?,?,?,?,?,?,?,?,?)",
      sim.now,
      buyer.id,
      p.id,
      quantity,
      amount,
      status,
      trace,
      latency,
      reason,
      key,
    )
    const id = Number(res.lastInsertRowid)
    const series = metric(c)
    series.samples.push(latency)
    if (series.samples.length > 200) series.samples.shift()
    const sorted = [...series.samples].sort((a, b) => a - b)
    series.latency = sorted[Math.ceil(sorted.length * 0.95) - 1]
    if (ok) {
      run("UPDATE products SET stock=stock-? WHERE id=?", quantity, p.id)
      p.stock -= quantity
      sim.revenue += amount
      sim.orders++
      series.revenue += amount
      series.orders++
      log(
        "info",
        service,
        `POST /checkout ${code} • order #${id} • ${quantity} × ${p.name} • ${latency} ms`,
        trace,
      )
      if (sim.now - sim.lastFeedback > 60000 && Math.random() < 0.12)
        review(
          buyer.name,
          pick([
            `${p.name} is back in stock. Ordered in seconds.`,
            "My order confirmation arrived right away.",
            "Super easy checkout on my phone.",
            `Someone take my card away. That’s my third ${p.name} this month.`,
            `${company?.name || "Parcel"} got me again. I only meant to browse.`,
          ]),
          5,
          trace,
        )
    } else {
      sim.failed++
      sim.lostRevenue += amount
      series.errors++
      log("error", service, `${code} • ${reason}`, trace)
      if (sim.now - sim.lastFeedback > 12000 || !sim.lastRequest)
        review(
          buyer.name,
          service === "inventory"
            ? `The ${p.name} is listed but I can’t add it to my order.`
            : service === "payments"
              ? "Checkout timed out. Was my card charged? I’m afraid to try again."
              : "I keep getting an error at checkout. Can you check my order?",
          1,
          trace,
        )
    }
    if (buyer.id > 0) {
      const churned = !ok && Math.random() * 100 > buyer.loyalty
      if (churned) sim.lostCustomers++
      run(
        "UPDATE customers SET visits=visits+1, purchases=purchases+?, loyalty=max(0,min(100,loyalty+?)), churned=? WHERE id=?",
        +ok,
        ok ? 2 : -18,
        +churned,
        buyer.id,
      )
    }
    sim.lastRequest = sim.now
    return { id, trace, status, amount: round(amount / 100), reason, replayed: false }
  }
  function step(seconds: number) {
    if (sim.campaignEnd && sim.now >= sim.campaignEnd) {
      set("traffic_factor", 1)
      sim.campaignEnd = 0
      log("info", "checkout", "Campaign traffic returned to baseline. Check replica costs.")
    }
    const c = context()
    const { env } = c
    const signal = diagnose(c)
    if (signal.symptom !== sim.lastSignal) {
      log(
        signal.unhealthy ? "error" : "info",
        signal.result.ok ? "worker" : signal.result.service,
        signal.unhealthy
          ? signal.result.reason || "Consumer heartbeat missing • dispatch queue stopped"
          : "Synthetic order and queue checks passed",
      )
      sim.lastSignal = signal.symptom
    }
    const m = metric(c)
    sim.seconds += seconds
    if (signal.unhealthy) sim.badSeconds += seconds
    sim.cost += seconds * (0.0015 + env.checkout_replicas * 0.0008 + c.rps * 0.000015)
    sim.visitCarry += (c.rps * seconds) / 3.5
    const visits = Math.floor(sim.visitCarry)
    sim.visitCarry -= visits
    sim.visits += visits
    m.visits += visits
    sim.checkoutCarry += visits * (0.043 + Math.random() * 0.03)
    const checkouts = Math.min(200, Math.floor(sim.checkoutCarry))
    sim.checkoutCarry -= checkouts
    for (let i = 0; i < checkouts; i++) {
      const buyer = get("SELECT * FROM customers WHERE id=?", randint(sim.customerCount) + 1)
      if (!buyer || buyer.churned) continue
      if (signal.result.latency > 1000 && Math.random() < 0.25) {
        run("UPDATE customers SET visits=visits+1 WHERE id=?", buyer.id)
        continue
      }
      purchase(c, pick(c.products), Math.random() < 0.9 ? 1 : 2, buyer)
    }
    if (env.worker_enabled) {
      sim.shippingCarry += seconds * Math.max(1.5, env.checkout_replicas)
      const count = Math.floor(sim.shippingCarry)
      sim.shippingCarry -= count
      if (count) {
        const shipped = run(
          "UPDATE orders SET status='shipped' WHERE id IN (SELECT id FROM orders WHERE status='paid' AND time < ? ORDER BY time ASC LIMIT ?)",
          sim.now - 45000,
          count,
        )
        if (shipped.changes > 4) log("info", "worker", `Dispatched ${shipped.changes} orders from the queue`)
      }
    } else if (sim.now - sim.lastFeedback > 30000) {
      const waiting = get("SELECT trace, customer_id FROM orders WHERE status='paid' ORDER BY time LIMIT 1")
      if (waiting)
        review(
          get("SELECT name FROM customers WHERE id=?", waiting.customer_id)?.name || "Guest",
          "My order is paid, but I still have no dispatch email.",
          2,
          waiting.trace,
        )
    }
    // Periodic warehouse and retention jobs keep a long-running company bounded.
    if (
      sim.now - sim.lastRestock > 300000 &&
      !get("SELECT id FROM stock_backup LIMIT 1") &&
      c.products.some((p) => p.stock)
    ) {
      const updated = run("UPDATE products SET stock=stock+500 WHERE stock<180")
      if (updated.changes) log("info", "inventory", `Replenished ${updated.changes} products from warehouse`)
      sim.lastRestock = sim.now
    }
    if (sim.now - sim.lastCleanup > 60000) {
      run("DELETE FROM logs WHERE id < (SELECT max(id)-5000 FROM logs)")
      run("DELETE FROM feedback WHERE id < (SELECT max(id)-500 FROM feedback)")
      run(
        "DELETE FROM orders WHERE id < (SELECT max(id)-40000 FROM orders) AND status <> 'paid' AND request_key IS NULL",
      )
      sim.lastCleanup = sim.now
      if (sim.lostCustomers > sim.customerCount - 1200) {
        for (let i = 0; i < 300; i++) addCustomer(++sim.customerCount)
      }
    }
  }
  function addCustomer(i: number) {
    run(
      "INSERT INTO customers(id,name,vip,loyalty) VALUES (?,?,?,?)",
      i,
      pick(names) + " " + pick(surnames),
      +(i % 7 === 0),
      45 + randint(55),
    )
  }
  if (!initial)
    atomic(() => {
      const available = company?.products || catalog
      available.forEach(([name, category, price], i) =>
        run("INSERT INTO products VALUES (?,?,?,?,?)", i + 1, name, category, price, 500 + randint(500)),
      )
      for (let i = 1; i <= sim.customerCount; i++) addCustomer(i)
      for (const [key, value] of Object.entries(config)) set(key as keyof Env, value)
      for (let i = 0; i < 180; i++) {
        sim.now += 10000
        step(10)
      }
    })
  function tick(simTimeMs: number, elapsedSeconds: number) {
    if (!Number.isFinite(elapsedSeconds) || elapsedSeconds <= 0 || !Number.isFinite(simTimeMs)) return
    atomic(() => {
      let remaining = Math.min(elapsedSeconds, 3600)
      while (remaining > 0) {
        const slice = Math.min(remaining, 10)
        remaining -= slice
        sim.now = Math.round(simTimeMs - remaining * 1000)
        step(slice)
      }
    })
  }
  function snapshot() {
    const c = context()
    const { fault, result, unhealthy, symptom } = diagnose(c)
    const series = sim.series.map(({ samples, ...m }) => ({
      ...m,
      revenue: round(m.revenue / 100),
      errorRate: pct(m.errors, m.orders + m.errors),
    }))
    const recent = series.slice(-3)
    const errors = recent.reduce((sum, m) => sum + m.errors, 0)
    const paid = recent.reduce((sum, m) => sum + m.orders, 0)
    const errorRate = pct(errors, errors + paid)
    const latency = Math.max(...recent.map((m) => m.latency), result.ok ? 0 : result.latency)
    const backlog = get("SELECT count(*) AS n FROM orders WHERE status='paid'").n
    const services = [
      ["checkout", "Checkout API", latency],
      ["payments", "Payment gateway", c.env.payment_ms + 55],
      ["inventory", "Inventory", 17],
      ["database", "Order database", 9],
      ["worker", "Fulfillment", 28],
    ].map(([id, name, ms]) => {
      const down =
        id === "worker" ? !c.env.worker_enabled : !result.ok && (id === result.service || id === "checkout")
      const degraded = !down && ((id === "checkout" && errorRate > 2) || (id === "worker" && backlog > 120))
      return {
        id,
        name,
        status: down ? "down" : degraded ? "degraded" : "healthy",
        latency: down ? (id === "worker" ? 0 : result.latency) : ms,
        errorRate: id === "checkout" ? errorRate : down ? 100 : 0,
      }
    })
    return {
      now: sim.now,
      revenue: round(sim.revenue / 100),
      lostRevenue: round(sim.lostRevenue / 100),
      orders: sim.orders,
      failed: sim.failed,
      refunded: round(sim.refunded / 100),
      customers: sim.customerCount - sim.lostCustomers,
      lostCustomers: sim.lostCustomers,
      activeCustomers: Math.round(c.rps * 7.8),
      conversion: pct(sim.orders, sim.visits),
      satisfaction: Math.max(
        0,
        round(98 - pct(sim.failed, sim.orders + sim.failed) * 0.75 - Math.max(0, backlog - 80) * 0.02),
      ),
      uptime: round(100 - pct(sim.badSeconds, sim.seconds)),
      cost: round(sim.cost),
      inventory: c.products.reduce((sum, p) => sum + p.stock, 0),
      latency,
      rps: c.rps,
      errorRate,
      backlog,
      symptom,
      unhealthy,
      series,
      services,
      scenarios,
      activeFault: fault,
      runtime: c.env,
      products: c.products.map((p) => ({ ...p, price: p.price / 100 })),
      recentOrders: all(
        "SELECT o.id,o.time,p.name AS product,o.quantity,o.amount/100.0 AS amount,o.status,o.trace FROM orders o JOIN products p ON p.id=o.product_id ORDER BY o.id DESC LIMIT 20",
      ),
      logs: all("SELECT * FROM logs ORDER BY id DESC LIMIT 100"),
      feedback: all("SELECT * FROM feedback ORDER BY id DESC LIMIT 12"),
    }
  }
  function inject(id: string) {
    if (diagnose(context()).fault) throw new Error("Recover the active fault before introducing another.")
    switch (id) {
      case "gateway":
        set("payment_ms", 65000)
        break
      case "pool":
        set("held_connections", readConfig().pool_size)
        break
      case "inventory":
        run("INSERT OR REPLACE INTO stock_backup SELECT id,stock FROM products")
        run("UPDATE products SET stock=0")
        break
      case "traffic":
        set("traffic_factor", 8)
        set("checkout_replicas", 2)
        sim.campaignEnd = 0
        break
      case "worker":
        set("worker_enabled", 0)
        break
      default:
        throw new Error("Unknown scenario.")
    }
    const c = context()
    const signal = diagnose(c)
    log(
      "error",
      signal.result.ok ? "worker" : signal.result.service,
      signal.result.reason || "Consumer heartbeat missing • dispatch queue stopped",
    )
    sim.lastSignal = signal.symptom
    return { id }
  }
  function recover(id: string, user: string) {
    const c = context()
    let label = ""
    switch (id) {
      case "gateway":
        set("payment_ms", 100)
        label = "Routed payments to the standby provider"
        break
      case "pool":
        set("held_connections", 2)
        set("pool_size", 30)
        label = "Drained stuck connections and recycled pool"
        break
      case "inventory":
        if (!get("SELECT * FROM stock_backup LIMIT 1"))
          throw new Error("No warehouse snapshot available. Inspect stock in the SQL console.")
        run(
          "UPDATE products SET stock=(SELECT stock FROM stock_backup WHERE stock_backup.id=products.id) WHERE stock=0",
        )
        run("DELETE FROM stock_backup")
        label = "Restored missing stock from warehouse"
        break
      case "traffic":
        if (c.env.traffic_factor <= 1 && c.env.checkout_replicas > 2) {
          set("checkout_replicas", 2)
          label = "Scaled back to two checkout replicas"
        } else {
          set("checkout_replicas", Math.max(8, Math.ceil(c.rps / 28)))
          if (c.env.traffic_factor > 1) sim.campaignEnd = sim.now + 120000
          label = "Added checkout replicas"
        }
        break
      case "worker":
        set("worker_enabled", 1)
        label = "Restarted dispatch consumer"
        break
      default:
        throw new Error("Unknown service operation.")
    }
    log("info", "ops", `${user} • ${label}`)
    const after = diagnose(context())
    return {
      message: label + (after.unhealthy ? ". Service checks still failing." : ". Service checks passed."),
    }
  }
  // Narrow SQL surface for shared rooms. Only the two documented UPDATE forms
  // are writable. Read queries operate on the same live SQLite database.
  function query(input: unknown, confirm: boolean, user: string) {
    const sql = String(input || "")
      .trim()
      .replace(/;$/, "")
      .trim()
    const source = sql.replace(/'(?:[^']|'')*'/g, "''")
    if (
      !sql ||
      sql.length > 1800 ||
      /[;\x00]|--|\/\*|[^\w\s(),.*%=+\-\/'<>!]/.test(source) ||
      (source.match(/'/g) || []).length % 2
    )
      throw new Error("Use one statement. Quote text with single quotes.")
    const stock =
      /^update\s+products\s+set\s+stock\s*=\s*(\d{1,6})(?:\s+where\s+(id|stock)\s*=\s*(\d{1,6}))?$/i.exec(sql)
    const runtime = /^update\s+runtime\s+set\s+value\s*=\s*(\d{1,5})\s+where\s+key\s*=\s*'(\w+)'$/i.exec(sql)
    if (stock || runtime) {
      if (runtime) checkSetting(runtime[2], +runtime[1])
      const changes = stock
        ? get("SELECT count(*) n FROM products" + (stock[2] ? " WHERE " + stock[2] + "=" + stock[3] : "")).n
        : 1
      if (!confirm) return { pending: true, changes, rows: [], columns: [] }
      return atomic(() => {
        db.prepare(sql).run()
        if (stock && !get("SELECT id FROM products WHERE stock=0 LIMIT 1")) run("DELETE FROM stock_backup")
        log("warn", "ops", `${user} applied SQL • ${changes} rows • ${sql.slice(0, 150)}`)
        return { changes, rows: [], columns: [] }
      })
    }
    const from = /\bfrom\s+(products|runtime|orders|feedback|logs|customers)\b(.*)$/is.exec(source)
    if (
      !/^select\s/i.test(source) ||
      !from ||
      (source.match(/\bselect\b/gi) || []).length !== 1 ||
      /\b(join|union|except|intersect|with|over|pragma|attach|detach|returning|window)\b/i.test(source) ||
      !/^\s*(?:(?:where|order\s+by|group\s+by|limit)\b[\s\S]*)?$/i.test(from[2]) ||
      /,/.test(from[2].split(/\b(?:where|order|group|limit)\b/i)[0])
    ) {
      throw new Error(
        "Select from one listed table, or update products.stock or runtime.value using the examples.",
      )
    }
    for (const [, name] of source.matchAll(/\b(\w+)\s*\(/gi)) {
      if (
        !/^(count|sum|avg|round|min|max|total|date|time|datetime|strftime|substr|length|lower|upper|coalesce|nullif|abs|ifnull|in|and|or|where|not|by|as)$/i.test(
          name,
        )
      )
        throw new Error(`Function ${name} is unavailable in the shared console.`)
    }
    if (!reader) throw new Error("The SQL console requires Node 24.10 or later.")
    if ((source.match(/\(/g) || []).length > 20 || (source.match(/,/g) || []).length > 24)
      throw new Error("Simplify the query to fit the shared console.")
    const stmt = reader.prepare(sql)
    const columns = stmt.columns().map((x: any) => x.name)
    if (columns.length > 24) throw new Error("Please select at most 24 columns.")
    const rows = []
    for (const row of stmt.iterate()) {
      if (rows.length >= 100) break
      rows.push(row)
    }
    return { rows, columns, capped: rows.length === 100 }
  }
  function action(type: string, body: any = {}, user = "Engineer") {
    const kind = type.replace(/^business\./, "")
    if (kind === "sql") return query(body.query, body.confirm === true, user)
    return atomic(() => {
      if (kind === "inject") return inject(body.id)
      if (kind === "recover") return recover(body.id, user)
      if (kind === "order") {
        const c = context()
        const p = c.products.find((x) => x.id === Number(body.id))
        const quantity = Number(body.quantity ?? 1)
        if (!p || !Number.isInteger(quantity) || quantity < 1 || quantity > 10)
          throw new Error("Choose a product and 1–10 units.")
        const token = String(body.key || randomUUID())
        if (!/^[a-zA-Z0-9_-]{1,80}$/.test(token)) throw new Error("Invalid request key.")
        const key = user + ":" + token
        const prior = get(
          "SELECT id,trace,status,amount/100.0 AS amount,reason,product_id,quantity FROM orders WHERE request_key=?",
          key,
        )
        if (prior) {
          if (prior.product_id !== p.id || prior.quantity !== quantity)
            throw new Error("This key belongs to another order.")
          log("info", "checkout", `Replayed receipt #${prior.id} • no second charge`, prior.trace)
          return { ...prior, replayed: true }
        }
        sim.visits++
        metric(c).visits++
        return purchase(c, p, quantity, { id: 0, vip: false, name: user }, key)
      }
      if (kind === "refund") {
        const order = get("SELECT * FROM orders WHERE id=? AND status IN ('paid','shipped')", Number(body.id))
        if (!order) throw new Error("Only paid or shipped orders can be refunded once.")
        run("UPDATE orders SET status='refunded' WHERE id=?", order.id)
        if (get("SELECT id FROM stock_backup WHERE id=?", order.product_id))
          run("UPDATE stock_backup SET stock=stock+? WHERE id=?", order.quantity, order.product_id)
        else
          run("UPDATE products SET stock=min(stock+?,1000000) WHERE id=?", order.quantity, order.product_id)
        sim.refunded += order.amount
        sim.revenue -= order.amount
        metric(context()).revenue -= order.amount
        log("info", "payments", `${user} refunded order #${order.id}`, order.trace)
        return { message: `Order #${order.id} refunded.` }
      }
      throw new Error("Unknown business action.")
    })
  }
  const reader =
    typeof db.setAuthorizer === "function" ? new DatabaseSync(database, { readOnly: true }) : null
  reader?.setAuthorizer((code, table, column) => {
    if (code === constants.SQLITE_SELECT) return constants.SQLITE_OK
    if (
      code === constants.SQLITE_READ &&
      /^(products|orders|customers|feedback|logs|runtime)$/.test(table ?? "")
    )
      return constants.SQLITE_OK
    if (
      code === constants.SQLITE_FUNCTION &&
      /^(count|sum|avg|round|min|max|total|date|time|datetime|strftime|substr|length|lower|upper|coalesce|nullif|abs|ifnull)$/i.test(
        column ?? "",
      )
    )
      return constants.SQLITE_OK
    return constants.SQLITE_DENY
  })
  return {
    snapshot,
    tick,
    action,
    configureSandbox: (settings: Record<string, number>, user: string) =>
      atomic(() => {
        if (
          !settings ||
          typeof settings !== "object" ||
          Array.isArray(settings) ||
          !Object.keys(settings).length
        )
          throw Error("Choose at least one service setting.")
        for (const [key, value] of Object.entries(settings)) {
          checkSetting(key, value)
          set(key, value)
          if (key === "traffic_factor") sim.campaignEnd = 0
        }
        const changes = Object.entries(settings)
          .map(([key, value]) => key + "=" + value)
          .join(", ")
        log("warn", "ops", user + " changed sandbox services · " + changes)
        return { message: "Applied custom service settings.", changes }
      }),
    restoreSandbox: (user: string) =>
      atomic(() => {
        for (const [key, value] of Object.entries(config)) set(key as keyof Env, value)
        sim.campaignEnd = 0
        sim.lastSignal = ""
        run(
          "UPDATE products SET stock=COALESCE(NULLIF((SELECT stock FROM stock_backup WHERE stock_backup.id=products.id),0),500) WHERE stock=0",
        )
        run("DELETE FROM stock_backup")
        log("info", "ops", user + " restored sandbox service settings and replenished empty shelves")
      }),
    setProviderOnline: (online: boolean) => {
      providerOnline = online
    },
    close: () => {
      reader?.close()
      db.close()
    },
  }
}
