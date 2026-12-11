"use client"
import React, { useState } from "react"
import {
  Activity,
  ArrowRight,
  Backpack,
  CheckCheck,
  Clock3,
  CookingPot,
  Database,
  Flashlight,
  HatGlasses,
  Milk,
  MountainSnow,
  Pause,
  Play,
  RefreshCw,
  Search,
  ShoppingBag,
  Table2,
  TentTree,
  X,
} from "lucide-react"
import {
  Cat,
  PawPrint,
  MoonStar,
  Keyboard,
  Coffee,
  Sprout,
  Bird,
  Dices,
  NotebookPen,
  Footprints,
  Flame,
  Gamepad2,
  Shirt,
  Gem,
  Gift,
  Crown,
  Radio,
  MemoryStick,
  Palette,
  Cable,
  Headphones,
  LampDesk,
  CloudMoon,
  BedDouble,
  EyeClosed,
  AlarmClock,
  Fan,
  Bean,
  CupSoda,
  Scale,
  Gauge,
  Leaf,
  Flower,
  Trees,
  Droplets,
  Sun,
  PartyPopper,
  Music,
  Glasses,
  Scroll,
  Map as MapIcon,
  Castle,
  BookOpen,
  Pencil,
  Sticker,
  StickyNote,
  Pen,
  Ruler,
  Paperclip,
  Box,
  Sofa,
  House,
  Armchair,
  Sparkles,
  Candy,
  Snowflake,
  Pizza,
  Cherry,
  Citrus,
  Drumstick,
  Apple,
  Grape,
  PcCase,
  Disc3,
  Joystick,
  MonitorPlay,
  PackageOpen,
  Puzzle,
  CircuitBoard,
  Bot,
  Cpu,
  Orbit,
  LampFloor,
  type LucideIcon,
} from "lucide-react"
import "./business.css"

const money = (n: number) =>
  n.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: Number.isInteger(n) ? 0 : 2,
  })
const time = (n: number) => new Date(n).toLocaleTimeString("en-GB", { hour12: false })
const traceIcons = [Backpack, TentTree, Milk, HatGlasses, Flashlight, CookingPot]
const themes: Record<string, LucideIcon> = {
  "pet fashion": PawPrint,
  "mechanical keyboards": Keyboard,
  "sleep gadgets": MoonStar,
  "specialty coffee": Coffee,
  houseplants: Sprout,
  "collectible rubber ducks": Bird,
  "tabletop games": Dices,
  "novelty stationery": NotebookPen,
  "cat furniture": Cat,
  "novelty socks": Footprints,
  "hot sauce": Flame,
  "retro gaming": Gamepad2,
}
const productIcons: Record<string, LucideIcon> = {
  Blazer: Shirt,
  Boots: Footprints,
  Raincoat: Shirt,
  Crown,
  Shades: Glasses,
  Scarf: Sparkles,
  Cape: Shirt,
  Knitwear: Shirt,
  Keyboard,
  Switches: Cpu,
  Keycaps: Puzzle,
  Cable,
  "Desk mat": Palette,
  Macropad: CircuitBoard,
  Foam: Box,
  Case: PcCase,
  Alarm: AlarmClock,
  Pillow: CloudMoon,
  "Eye mask": EyeClosed,
  "Sound machine": Radio,
  Lamp: LampFloor,
  Fan,
  Tracker: Gauge,
  Blanket: BedDouble,
  Espresso: Coffee,
  "Dark roast": Bean,
  Decaf: Coffee,
  Grinder: Gauge,
  Mug: Coffee,
  Brewer: CookingPot,
  Scale,
  "Cold brew": CupSoda,
  Fern: Leaf,
  Cactus: Sprout,
  Monstera: Trees,
  Calathea: Flower,
  Planter: Sprout,
  "Watering can": Droplets,
  "Grow light": Sun,
  Pothos: Leaf,
  Sailor: Bird,
  Programmer: Bot,
  "Rock star": Music,
  Royal: Crown,
  Painter: Palette,
  "Space duck": Orbit,
  "Giant duck": Bird,
  Multipack: PartyPopper,
  "Dice set": Dices,
  Journal: Scroll,
  "Battle mat": MapIcon,
  "Card game": Puzzle,
  "Gem dice": Gem,
  "Dice tower": Castle,
  Miniatures: Bot,
  Rulebook: BookOpen,
  Planner: NotebookPen,
  "Sticky notes": StickyNote,
  "Pencil set": Pencil,
  Stickers: Sticker,
  Ruler,
  Pen,
  "Paper clips": Paperclip,
  Notebook: BookOpen,
  "Cat tree": Trees,
  Cardboard: Box,
  Couch: Sofa,
  "Window perch": Bird,
  "Cat bed": BedDouble,
  Cave: House,
  Scratcher: Cat,
  Rug: Armchair,
  "Crew socks": Pizza,
  Thermal: Snowflake,
  "Ankle socks": Cherry,
  "Gift set": Gift,
  "Tube socks": Citrus,
  "Knee highs": Grape,
  Slippers: Candy,
  "Single sock": Footprints,
  "Mango sauce": Apple,
  "Ghost pepper": Flame,
  Verde: Citrus,
  "Hot honey": Droplets,
  Chipotle: Flame,
  "Gift pack": Gift,
  "Garlic sauce": CookingPot,
  Buffalo: Drumstick,
  Controller: Gamepad2,
  "Arcade stick": Joystick,
  Handheld: Gamepad2,
  "Memory card": MemoryStick,
  Monitor: MonitorPlay,
  Cartridge: Disc3,
  Console: PackageOpen,
  Soundtrack: Headphones,
}
function ShopBanner({ company }: any) {
  const Symbol = themes[company.sector] || LampDesk
  return (
    <div className="biz-brand">
      <div>
        <span>
          <Symbol size={20} />
          {company.name}
        </span>
        <strong>{company.tagline}</strong>
        <p>
          {company.sector} · {company.discount}% off for VIPs
        </p>
      </div>
      <div className="biz-emblem" aria-hidden="true">
        <svg viewBox="0 0 210 160" width="210" height="160" fill="currentColor" shapeRendering="crispEdges">
          <path
            fill="#000"
            opacity=".15"
            transform="translate(5 7)"
            d="M65 12H145V20H158V33H170V127H158V140H145V148H65V140H52V127H40V33H52V20H65Z"
          />
          <path
            fill="#ffefba"
            d="M65 12H145V20H158V33H170V127H158V140H145V148H65V140H52V127H40V33H52V20H65Z"
          />
          <path
            fill="#ffe27a"
            d="M9 35H15V29H21V35H27V41H21V47H15V41H9ZM180 115H187V108H194V115H201V122H194V129H187V122H180Z"
          />
          <path fill="#fff" d="M181 18H186V13H191V18H196V23H191V28H186V23H181ZM18 122H24V128H18Z" />
        </svg>
        <Symbol size={80} strokeWidth={1.65} />
      </div>
    </div>
  )
}
const operationLabels = [
  ["gateway", "Route to standby"],
  ["pool", "Recycle pool"],
  ["inventory", "Restore stock"],
  ["traffic", "Scale checkout"],
  ["worker", "Restart worker"],
]
const tables = {
  orders: "id, time, customer_id, product_id, quantity, amount, status, trace, latency, reason, request_key",
  products: "id, name, category, price, stock",
  runtime: "key, value",
  customers: "id, name, vip, loyalty, visits, purchases, churned",
  logs: "id, time, level, service, message, trace",
  feedback: "id, time, customer, message, rating, trace",
}
const examples = [
  [
    "Order health",
    "SELECT status, COUNT(*) AS orders, ROUND(AVG(latency)) AS avg_ms\nFROM orders GROUP BY status ORDER BY orders DESC;",
  ],
  [
    "Recent errors",
    "SELECT id, time, reason, trace FROM orders\nWHERE status = 'failed' ORDER BY id DESC LIMIT 25;",
  ],
  ["Restock sold-out items", "UPDATE products SET stock = 500 WHERE stock = 0;"],
  ["Start dispatch", "UPDATE runtime SET value = 1 WHERE key = 'worker_enabled';"],
]

function Title({ title, subtitle, children }: any) {
  return (
    <header className="biz-head">
      <div>
        <h1>{title}</h1>
        <p>{subtitle}</p>
      </div>
      {children}
    </header>
  )
}
function Query({ act, state }: any) {
  const [sql, setSQL] = useState(examples[0][1])
  const [data, setData] = useState<any>()
  const [loading, setLoading] = useState(false)
  const [elapsed, setElapsed] = useState(0)
  const [error, setError] = useState("")
  async function execute(confirm = false) {
    if (loading) return
    const t = performance.now()
    setLoading(true)
    setError("")
    try {
      const next = await act("business.sql", { query: sql, confirm })
      setData(next)
      setElapsed(Math.round(performance.now() - t))
    } catch (e: any) {
      setData(undefined)
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }
  function edit(value: string) {
    setSQL(value)
    setData(undefined)
    setError("")
  }
  return (
    <>
      <Title
        title="SQL console"
        subtitle={
          "Query the live " +
          (state.company?.name || "Parcel") +
          " database. Prices and amounts are stored in cents, times in Unix milliseconds."
        }
      >
        <span className="biz-chip">
          <Database size={15} /> {state.company?.slug || "parcel"}.sqlite
        </span>
      </Title>
      <div className="biz-sql">
        <aside className="biz-pane biz-schema">
          <h3>Tables</h3>
          {Object.entries(tables).map(([name, cols]) => (
            <button
              disabled={loading}
              title={"Inspect " + name}
              key={name}
              onClick={() =>
                edit(
                  "SELECT * FROM " +
                    name +
                    (["orders", "logs", "feedback"].includes(name) ? " ORDER BY id DESC" : "") +
                    " LIMIT 50;",
                )
              }
            >
              <b>
                <Table2 size={14} />
                {name}
              </b>
              <small>{cols}</small>
            </button>
          ))}
        </aside>
        <div className="biz-col">
          <section className="biz-pane">
            <div className="biz-bar">
              <h3>Query editor</h3>
              <span>One table per query</span>
            </div>
            <div className="biz-editor">
              <textarea
                aria-label="SQL query"
                value={sql}
                onChange={(e) => edit(e.target.value)}
                disabled={loading}
                spellCheck={false}
                onKeyDown={(e) => {
                  if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                    e.preventDefault()
                    void execute()
                  }
                }}
              />
            </div>
            <div className="biz-bar biz-run">
              <select
                disabled={loading}
                value=""
                aria-label="Load example"
                onChange={(e) => edit(examples[Number(e.target.value)][1])}
              >
                <option disabled value="">
                  Load example…
                </option>
                {examples.map(([name], i) => (
                  <option key={name} value={i}>
                    {name}
                  </option>
                ))}
              </select>
              <div className="biz-inline">
                <small>Ctrl ↵</small>
                <button
                  className="biz-btn biz-primary"
                  disabled={loading || !sql.trim()}
                  onClick={() => execute()}
                >
                  <Play size={14} />
                  {loading ? "Running…" : "Run query"}
                </button>
              </div>
            </div>
          </section>
          <section className="biz-pane">
            <div className="biz-bar">
              <h3>Results</h3>
              {data && (
                <span>
                  {data.changes == null
                    ? data.capped
                      ? "First 100 rows"
                      : data.rows.length + " rows"
                    : data.changes + " affected"}{" "}
                  · {elapsed} ms
                </span>
              )}
            </div>
            {error ? (
              <div className="biz-empty biz-fail">{error}</div>
            ) : !data ? (
              <div className="biz-empty">
                <Database size={22} />
                Run a query to see results here.
              </div>
            ) : data.pending ? (
              <div className="biz-empty">
                <strong>Update {data.changes} rows in production?</strong>
                <span>Everyone connected to this company will see the change.</span>
                <div className="biz-inline">
                  <button className="biz-btn" disabled={loading} onClick={() => setData(undefined)}>
                    Cancel
                  </button>
                  <button className="biz-btn biz-primary" disabled={loading} onClick={() => execute(true)}>
                    Apply update
                  </button>
                </div>
              </div>
            ) : data.changes != null ? (
              <div className="biz-empty">
                <CheckCheck size={24} />
                Updated {data.changes} rows.
              </div>
            ) : (
              <div className="biz-scroll">
                <table className="biz-table biz-mono">
                  <thead>
                    <tr>
                      {data.columns.map((col: string, i: number) => (
                        <th key={i}>{col}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {data.rows.map((row: any, i: number) => (
                      <tr key={i}>
                        {data.columns.map((col: string, k: number) => (
                          <td key={k}>{String(row[col] ?? "NULL")}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
                {!data.rows.length && <div className="biz-empty">No matching rows.</div>}
              </div>
            )}
          </section>
          <p className="biz-foot">
            SELECT supports filters, sorting and aggregates. UPDATE supports stock counts and runtime values.
            Preview changes before applying them.
          </p>
        </div>
      </div>
    </>
  )
}

function ServiceLogs({ b, act }: any) {
  const [search, setSearch] = useState("")
  const [level, setLevel] = useState("")
  const [service, setService] = useState("")
  const [frozen, freeze] = useState<any[] | null>(null)
  const [message, setMessage] = useState("")
  const [running, setRunning] = useState("")
  const rows = (frozen || b.logs).filter(
    (row: any) =>
      (!level || row.level === level) &&
      (!service || row.service === service) &&
      (row.message + " " + row.trace + " " + row.service).toLowerCase().includes(search.trim().toLowerCase()),
  )
  async function apply(id: string) {
    setRunning(id)
    try {
      setMessage((await act("business.recover", { id })).message)
    } catch (e: any) {
      setMessage(e.message)
    } finally {
      setRunning("")
    }
  }
  const e = b.runtime
  const metrics = [
    ["Payment baseline", e.payment_ms + " ms"],
    ["Connections held", e.held_connections + " / " + e.pool_size],
    ["Available stock", b.inventory.toLocaleString()],
    ["Checkout replicas", e.checkout_replicas],
    ["Dispatch queue", b.backlog + " paid"],
  ]
  return (
    <>
      <Title title="Service logs" subtitle="Trace requests and apply mitigations to the shared environment.">
        <button className="biz-btn" onClick={() => freeze(frozen ? null : b.logs)}>
          {frozen ? <Play size={14} /> : <Pause size={14} />}
          {frozen ? "Resume tail" : "Pause tail"}
        </button>
      </Title>
      <div className="biz-pane biz-ops">
        {operationLabels.map(([id, label], i) => (
          <div key={id}>
            <span>{metrics[i][0]}</span>
            <strong>{metrics[i][1]}</strong>
            <button disabled={!!running} onClick={() => apply(id)}>
              {running === id
                ? "Applying…"
                : id === "traffic" && e.traffic_factor === 1 && e.checkout_replicas > 2
                  ? "Scale down"
                  : label}
              <ArrowRight size={13} />
            </button>
          </div>
        ))}
      </div>
      {message && (
        <div className="biz-callout" role="status">
          <Activity size={16} />
          {message}
          <button aria-label="Dismiss" onClick={() => setMessage("")}>
            <X size={15} />
          </button>
        </div>
      )}
      <section className="biz-pane biz-gap">
        <div className="biz-bar biz-query">
          <label>
            <Search size={16} />
            <input
              aria-label="Search logs"
              value={search}
              placeholder="Find a trace, message or service"
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>
          <select aria-label="Service" value={service} onChange={(e) => setService(e.target.value)}>
            <option value="">All services</option>
            {[...b.services, { id: "ops", name: "Operations" }].map((s: any) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          <select aria-label="Log level" value={level} onChange={(e) => setLevel(e.target.value)}>
            <option value="">All levels</option>
            <option value="info">Info</option>
            <option value="warn">Warning</option>
            <option value="error">Error</option>
          </select>
        </div>
        <div className="biz-scroll biz-logtable">
          <table className="biz-table biz-mono">
            <thead>
              <tr>
                <th>Time</th>
                <th>Level</th>
                <th>Service</th>
                <th>Message</th>
                <th>Trace</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r: any) => (
                <tr key={r.id}>
                  <td>{time(r.time)}</td>
                  <td>
                    <span className={"biz-state biz-" + r.level}>{r.level}</span>
                  </td>
                  <td>{r.service}</td>
                  <td>{r.message}</td>
                  <td>
                    {r.trace === "—" ? (
                      "—"
                    ) : (
                      <button
                        className="biz-link"
                        title="Filter by trace"
                        onClick={() => {
                          setSearch(r.trace)
                          setService("")
                          setLevel("")
                        }}
                      >
                        {r.trace}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!rows.length && <div className="biz-empty">No matching events in the latest 100 logs.</div>}
        </div>
        <div className="biz-bar">
          <span>{rows.length} events · newest first</span>
          <span>{frozen ? "Tail paused" : "Live tail"}</span>
        </div>
      </section>
    </>
  )
}

function Store({ state, b, act }: any) {
  const [cart, setCart] = useState<any>()
  const [receipt, setReceipt] = useState<any>()
  const [pending, setPending] = useState(false)
  const [refund, setRefund] = useState<number>()
  const [mode, setMode] = useState("Catalog")
  const [error, setError] = useState("")
  const updates = state.incidents.find((i: any) => i.updates?.length)
  function change(next: string) {
    setMode(next)
    setCart(undefined)
    setReceipt(undefined)
    setRefund(undefined)
    setError("")
  }
  function select(product: any) {
    setCart({
      id: product.id,
      name: product.name,
      quantity: 1,
      key: Math.random().toString(36).slice(2) + Date.now(),
      price: product.price,
    })
    setReceipt(undefined)
    setError("")
  }
  async function order() {
    setPending(true)
    setError("")
    try {
      setReceipt(await act("business.order", cart))
    } catch (e: any) {
      setError(e.message)
    } finally {
      setPending(false)
    }
  }
  async function issueRefund() {
    setPending(true)
    try {
      await act("business.refund", { id: refund })
      setRefund(undefined)
    } catch (e: any) {
      setError(e.message)
    } finally {
      setPending(false)
    }
  }
  return (
    <>
      <Title
        title="Storefront"
        subtitle="Place a test order through the production checkout. All charges and customers are fictional."
      >
        <div className="biz-switch">
          {["Catalog", "Orders", "Feedback"].map((name) => (
            <button key={name} aria-pressed={mode === name} onClick={() => change(name)}>
              {name}
            </button>
          ))}
        </div>
      </Title>
      {updates && (
        <details className="biz-status">
          <summary>
            {updates.phase === "resolved" ? "Resolved" : "Service update"} · {updates.updates[0].text}
          </summary>
          {updates.updates.map((n: any, idx: number) => (
            <p key={idx}>
              {time(n.at)} · {n.text}
            </p>
          ))}
        </details>
      )}
      {error && <div className="biz-callout biz-fail">{error}</div>}
      {mode === "Catalog" ? (
        <>
          {state.company ? (
            <ShopBanner company={state.company} />
          ) : (
            <div className="biz-hero">
              <svg viewBox="0 0 720 176" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">
                <circle cx="550" cy="62" r="34" fill="#ffe2a2" />
                <path
                  d="M0 176 190 115 300 132 390 68 428 80 480 28 506 52 516 49 564 96 621 67 646 69 720 21V176Z"
                  fill="#89aba0"
                />
                <path
                  d="M436 71 480 28 506 52 516 49 545 78 504 61 491 66 479 48 459 69 458 58Z"
                  fill="#e2efdf"
                />
                <path
                  d="M0 176 228 132 306 145 380 114 396 118 438 95 502 122 567 92 605 103 680 60 720 78V176Z"
                  fill="#426e62"
                />
                <path d="M0 176 291 116 341 104 423 147 475 153 586 120 670 99 720 112V176Z" fill="#204e44" />
                <path d="M427 177 492 150 556 142 488 154 450 177Z" fill="#afcbad" />
                {[0, 1, 2, 3, 4, 5, 6].map((i) => (
                  <path
                    key={i}
                    transform={
                      "translate(" + (591 + i * 22) + " 172) scale(" + (1 + 0.5 * Math.sin(i * 4)) + ")"
                    }
                    fill="#113f36"
                    d="M-14 6 -5 -13 -11 -13 -4 -26 -8 -26 0 -50 8 -26 4 -26 11 -13 5 -13 14 6Z"
                  />
                ))}
              </svg>
              <div>
                <span>
                  <MountainSnow size={21} /> PARCEL
                </span>
                <strong>Out for the day.</strong>
                <p>Field essentials for the trail ahead.</p>
              </div>
            </div>
          )}
          {cart && (
            <div className="biz-pane biz-checkout" role="status">
              {receipt ? (
                <>
                  <div>
                    <strong>
                      {receipt.status === "failed"
                        ? "Order failed"
                        : "Order #" + receipt.id + " · " + money(receipt.amount)}
                    </strong>
                    <p>
                      {receipt.replayed
                        ? "Same receipt returned. No additional charge."
                        : receipt.reason || "Order confirmed."}{" "}
                      Trace {receipt.trace}
                    </p>
                  </div>
                  <button className="biz-btn" disabled={pending} onClick={order}>
                    <RefreshCw size={14} />
                    Replay request
                  </button>
                </>
              ) : (
                <>
                  <div>
                    <strong>
                      {cart.name} · {money(cart.quantity * cart.price)}
                    </strong>
                    <p>List price before checkout rules</p>
                  </div>
                  <select
                    aria-label="Quantity"
                    disabled={pending}
                    onChange={(e) => setCart({ ...cart, quantity: Number(e.target.value) })}
                    value={cart.quantity}
                  >
                    {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                      <option key={n} value={n}>
                        Qty {n}
                      </option>
                    ))}
                  </select>
                  <button className="biz-btn biz-primary" disabled={pending} onClick={order}>
                    <ShoppingBag size={15} />
                    {pending ? "Placing…" : "Place order"}
                  </button>
                </>
              )}
              <button
                className="biz-icon"
                aria-label="Close order"
                onClick={() => setCart(undefined)}
                disabled={pending}
              >
                <X size={17} />
              </button>
            </div>
          )}
          <div className="biz-catalog">
            {b.products.map((item: any, i: number) => {
              const Icon = productIcons[item.category] || traceIcons[i]
              return (
                <button key={item.id} className="biz-item" disabled={pending} onClick={() => select(item)}>
                  <div>
                    <Icon size={48} strokeWidth={1.35} />
                  </div>
                  <span>
                    <span>
                      {item.category} · {item.stock ? item.stock + " left" : "Sold out"}
                    </span>
                    <b>
                      {item.name} <strong>{money(item.price)}</strong>
                    </b>
                  </span>
                </button>
              )
            })}
          </div>
        </>
      ) : mode === "Orders" ? (
        <div className="biz-pane">
          <div className="biz-bar">
            <h3>Latest orders</h3>
            <span>Refunds to date · {money(b.refunded)}</span>
          </div>
          <div className="biz-scroll">
            <table className="biz-table">
              <thead>
                <tr>
                  <th>Order</th>
                  <th>Time</th>
                  <th>Item</th>
                  <th>Amount</th>
                  <th>Status</th>
                  <th>Trace</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {b.recentOrders.map((r: any) => (
                  <tr key={r.id}>
                    <td>#{r.id}</td>
                    <td>{time(r.time)}</td>
                    <td>
                      {r.quantity} × {r.product}
                    </td>
                    <td>{money(r.amount)}</td>
                    <td>
                      <span className={"biz-state biz-" + r.status}>{r.status}</span>
                    </td>
                    <td className="biz-mono">{r.trace}</td>
                    <td>
                      {["shipped", "paid"].includes(r.status) ? (
                        refund === r.id ? (
                          <div className="biz-inline">
                            <button className="biz-link" disabled={pending} onClick={issueRefund}>
                              Confirm {money(r.amount)}
                            </button>
                            <button
                              className="biz-icon"
                              aria-label="Cancel refund"
                              onClick={() => setRefund(undefined)}
                            >
                              <X size={14} />
                            </button>
                          </div>
                        ) : (
                          <button className="biz-link" onClick={() => setRefund(r.id)}>
                            Refund
                          </button>
                        )
                      ) : (
                        "—"
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="biz-pane">
          <div className="biz-bar">
            <h3>Customer feedback</h3>
            <span>Satisfaction · {b.satisfaction}%</span>
          </div>
          {b.feedback.map((f: any) => (
            <div className="biz-review" key={f.id}>
              <b>{f.customer}</b>
              <span className={"biz-state biz-" + (f.rating >= 4 ? "paid" : "warn")}>{f.rating}/5</span>
              <small>
                <Clock3 size={12} /> {time(f.time)}
              </small>
              <p>{f.message}</p>
              <small className="biz-mono">Trace {f.trace}</small>
            </div>
          ))}
          {!b.feedback.length && <div className="biz-empty">No feedback yet.</div>}
        </div>
      )}
    </>
  )
}

export function BusinessView({ state, act, tab }: any) {
  const props = { state, act, b: state.business }
  return (
    <div className="biz" style={{ "--biz-brand": state.company?.color || "#205a45" } as React.CSSProperties}>
      {tab === "store" ? (
        <Store {...props} />
      ) : tab === "sql" ? (
        <Query {...props} />
      ) : (
        <ServiceLogs {...props} />
      )}
    </div>
  )
}
