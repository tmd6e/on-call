import React, { useState, useId } from "react"
import {
  X,
  Play,
  Clock3,
  ArrowUpRight,
  ArrowDownRight,
  ChevronRight,
  ChevronDown,
  ArrowRight,
  Radio,
  Check,
  CheckCircle2,
  TriangleAlert,
  GitBranch,
  Rocket,
  UserRound,
  Activity,
  Box,
  Database,
  ShoppingBag,
  Globe2,
  Timer,
  Users,
  Package,
  PackageCheck,
  Server,
  Truck,
  CreditCard,
  Webhook,
  SquareTerminal,
  ScrollText,
  PhoneCall,
  Smartphone,
  BellRing,
  CircleDollarSign,
  TrendingUp,
  HeartPulse,
  AlertCircle,
  ArrowLeftRight,
  Store,
  ClipboardCheck,
  ChartLine,
} from "lucide-react"
export const display = (v: number) => v.toLocaleString("en-US", { maximumFractionDigits: 0 })
const money = (v: number) => "$" + display(v)
export const formatTime = (t: number, seconds = false) =>
  new Date(t).toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    second: seconds ? "2-digit" : undefined,
    hourCycle: "h23",
  })
const duration = (ms: number) => Math.floor(ms / 60000) + "m " + Math.floor((ms % 60000) / 1000) + "s"
export function Button({ primary, children, ...props }: any) {
  return (
    <button className={"rbtn" + (primary ? " solid" : "")} {...props}>
      {children}
    </button>
  )
}
export function Avatar({ name }: { name: string }) {
  return (
    <span className="avatar">
      {name
        .split(" ")
        .map((x) => x[0])
        .slice(0, 2)
        .join("")
        .toUpperCase()}
    </span>
  )
}
export function Field({ label, children }: any) {
  return (
    <label className="rfield">
      <span>{label}</span>
      {children}
    </label>
  )
}
export function Modal({ title, children, close }: any) {
  return (
    <div
      className="veil"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <section role="dialog" aria-modal="true" aria-label={title} className="dialog">
        <div className="flexline">
          <h2>{title}</h2>
          <button aria-label="Close dialog" className="close" onClick={close}>
            <X size={18} />
          </button>
        </div>
        {children}
      </section>
    </div>
  )
}
function Drill({ s, open }: any) {
  if (s.journal) return <Button onClick={() => open("mentor")}>Ask Nina</Button>
  return (
    s.host && (
      <Button
        primary
        disabled={s.incidents.some((i: any) => !i.end)}
        onClick={() => open(s.speed ? "drill" : "clock")}
      >
        <Play size={14} fill="currentColor" />
        Start drill
      </Button>
    )
  )
}
function Poly({
  values,
  color,
  max,
  min = 0,
  small = false,
}: {
  values: number[]
  color: string
  max: number
  min?: number
  small?: boolean
}) {
  const id = useId().replace(/:/g, "")
  const w = small ? 95 : 660,
    h = small ? 34 : 190
  const v = values.length > 1 ? values : [0, 0]
  const pts = v.map((n, i) => [(i * w) / (v.length - 1), h - ((n - min) / (max - min || 1)) * (h - 4) - 2])
  const d = pts.map(([x, y], i) => (i ? "L" + x + "," + y : "M" + x + "," + y)).join(" ")
  return (
    <svg
      className={small ? "mini" : "plot"}
      viewBox={"0 0 " + w + " " + h}
      preserveAspectRatio="none"
      aria-hidden
    >
      <defs>
        <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
          <stop stopColor={color} stopOpacity={small ? ".22" : ".16"} />
          <stop offset="1" stopColor={color} stopOpacity=".01" />
        </linearGradient>
      </defs>
      <path d={d + " L" + w + "," + h + " L0," + h + "Z"} fill={"url(#" + id + ")"} />
      <path
        d={d}
        fill="none"
        stroke={color}
        strokeLinejoin="round"
        strokeLinecap="round"
        strokeWidth={small ? 1.8 : 2.2}
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  )
}
function Chart({ b }: any) {
  const [window, setWindow] = useState(30),
    [point, hover] = useState<number | null>(null),
    [mode, setMode] = useState("Traffic")
  const s = b.series.slice(0, -1).slice(-2 * window),
    orders = mode === "Traffic",
    labels = orders ? ["Requests / s", "Checkouts / min"] : ["P95 latency (ms)", "Errors (%)"]
  const a = s.map((x: any) => (orders ? x.rps : x.latency)),
    c = s.map((x: any) => (orders ? 2 * (x.orders + x.errors) : x.errorRate))
  const max = Math.max(4, Math.ceil(Math.max(...a, ...c) / (orders ? 8 : 40)) * (orders ? 8 : 40))
  const i = point === null ? -1 : Math.max(0, Math.min(s.length - 1, Math.round(point * (s.length - 1))))
  return (
    <section className="panel chartbox">
      <div className="flexline">
        <h2>Production metrics</h2>
        <div className="tinyline">
          <select aria-label="Metric" value={mode} onChange={(e) => setMode(e.target.value)}>
            <option>Traffic</option>
            <option>Performance</option>
          </select>
          <select aria-label="Time range" value={window} onChange={(e) => setWindow(+e.target.value)}>
            {[30, 15, 5].map((v) => (
              <option value={v} key={v}>
                Last {v} min
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="legend">
        <span>{labels[0]}</span>
        <span>{labels[1]}</span>
      </div>
      <div
        className="graph"
        onMouseLeave={() => hover(null)}
        onMouseMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect()
          hover((e.clientX - r.left) / r.width)
        }}
      >
        {[4, 3, 2, 1, 0].map((v) => (
          <div key={v} className="gridline" style={{ top: (4 - v) * 25 + "%" }}>
            <span>{(v * max) / 4}</span>
          </div>
        ))}
        <Poly values={a} color="#654ceb" max={max} />
        <Poly values={c} color="#14ac91" max={max} />
        <div className="xlabels">
          {[0, 1, 2, 3, 4, 5].map((v) => (
            <span key={v}>{formatTime(s[Math.round(((s.length - 1) * v) / 5)]?.time)}</span>
          ))}
        </div>
        {i >= 0 && s[i] && (
          <div className="guide" style={{ left: (100 * i) / (s.length - 1) + "%" }}>
            <div style={i > s.length / 2 ? { right: 8 } : { left: 8 }}>
              <b>{formatTime(s[i].time, true)}</b>
              <br />
              {labels[0]} · {a[i]}
              <br />
              {labels[1]} · {c[i]}
            </div>
          </div>
        )}
      </div>
    </section>
  )
}
const icons: any = {
  checkout: ShoppingBag,
  inventory: Box,
  database: Database,
  worker: Truck,
  payments: CreditCard,
}
export function Dashboard({ state: s, act, go, open }: any) {
  const b = s.business,
    inc = s.incidents.find((i: any) => !i.end),
    series = b.series.slice(0, -1)
  const metrics = [
    ["Net revenue", money(b.revenue), "revenue", CircleDollarSign, "#6a51ea", "After refunds"],
    [
      "Paid orders",
      display(b.orders),
      "orders",
      ShoppingBag,
      "#159c85",
      b.conversion.toFixed(1) + "% conversion",
    ],
    ["P95 latency", display(b.latency), "latency", Timer, "#4988e5", "ms"],
    ["Error rate", b.errorRate.toFixed(2) + "%", "errorRate", AlertCircle, "#ec8b31", "Last 90 seconds"],
  ]
  const entries = [
    ...s.feed,
    ...s.repo.deployments
      .slice(0, 2)
      .map((x: any) => ({ user: x.author, at: x.at, text: x.title, kind: "deploy" })),
    ...b.feedback
      .slice(0, 2)
      .map((x: any) => ({ user: x.customer, at: x.time, text: x.message, kind: "customer" })),
  ]
    .sort((a, b) => b.at - a.at)
    .slice(0, 5)
  const up = b.services.filter((x: any) => x.status === "healthy").length
  return (
    <div className="relaypage">
      <div className="rhead">
        <div>
          <h1>Operations overview</h1>
          <div className="healthline">
            <span className={"dot " + (b.unhealthy ? "bad" : s.speed ? "" : "offline")} />
            {!s.speed
              ? "Simulation paused"
              : b.unhealthy
                ? "Production incident"
                : up === 5
                  ? "All systems operational"
                  : "Recovering"}
            <i />
            {s.company.name} production
          </div>
        </div>
        <div className="tinyline">
          <Button onClick={() => go("store")}>
            <Store size={16} />
            View store
            <ArrowUpRight size={14} />
          </Button>
          <Drill s={s} open={open} />
        </div>
      </div>
      <div className="kpis">
        {metrics.map(([label, value, key, Icon, color, desc]: any) => {
          const vals = series.slice(-25).map((x: any) => x[key]),
            max = Math.max(...vals, 0),
            min = Math.min(...vals, 0)
          return (
            <div key={key} className="panel kpi">
              <div className="klabel">
                <Icon size={16} />
                {label}
              </div>
              <div className="kvalue">
                {value}
                {key === "latency" && <small>ms</small>}
              </div>
              <Poly values={vals} max={max + 0.12 * (max - min)} min={min} color={color} small />
              <div className="kdesc">
                {key === "revenue"
                  ? money(b.lostRevenue) + " lost sales"
                  : key === "latency"
                    ? b.rps + " requests / s"
                    : desc}
              </div>
            </div>
          )
        })}
      </div>
      <div className="twogrid">
        <Chart b={b} />
        <section className="panel svcbox">
          <div className="flexline">
            <h2>Service health</h2>
            <span className={"pill " + (up < 5 ? "amber" : "")}>{up} / 5 healthy</span>
          </div>
          <div className="services">
            {b.services.map((x: any) => {
              const Icon = icons[x.id] || Server
              return (
                <button key={x.id} onClick={() => go("logs")}>
                  <Icon size={17} />
                  <b>{x.name}</b>
                  <small>{x.latency} ms</small>
                  <span
                    className={
                      "dot " + (x.status === "healthy" ? "" : x.status === "down" ? "bad" : "yellow")
                    }
                    title={x.status}
                  />
                </button>
              )
            })}
          </div>
          <button className="textlink" onClick={() => go("logs")}>
            View service logs <ArrowRight size={14} />
          </button>
        </section>
        <section className="panel activitybox">
          <div className="flexline">
            <h2>Recent activity</h2>
            <span className="liveflag">
              <Radio size={14} />
              {s.speed ? "Live" : "Paused"}
            </span>
          </div>
          {entries.map((x: any, j: number) => {
            const Icon =
              (
                {
                  deploy: Rocket,
                  incident: TriangleAlert,
                  person: UserRound,
                  customer: ShoppingBag,
                  pr: GitBranch,
                  clock: Clock3,
                  info: Activity,
                } as any
              )[x.kind] || ScrollText
            return (
              <button
                key={j}
                className="evt"
                onClick={() =>
                  go(
                    (
                      {
                        deploy: "deploys",
                        pr: "code",
                        customer: "store",
                        person: "pager",
                        info: "logs",
                      } as any
                    )[x.kind] || "incidents",
                  )
                }
              >
                <span className={"evticon e" + x.kind}>
                  <Icon size={15} />
                </span>
                <span>
                  <b>{x.text}</b>
                  <small>{x.user}</small>
                </span>
                <time>{formatTime(x.at, true)}</time>
              </button>
            )
          })}
        </section>
        <section className="panel shiftbox">
          <div className="flexline">
            <h2>On call</h2>
            <button className="textlink" onClick={() => go("pager")}>
              Manage <ArrowRight size={14} />
            </button>
          </div>
          <div className="shiftperson">
            <Avatar name={s.onCall} />
            <div>
              <b>
                {s.onCall}
                {s.onCall === s.user ? " (you)" : ""}
              </b>
              <small>Primary engineer</small>
            </div>
          </div>
          <div className="keyrow">
            <span>Shift ends</span>
            <b>
              {new Date(s.nextShift).toLocaleDateString("en-US", { month: "short", day: "numeric" })},{" "}
              {formatTime(s.nextShift)}
            </b>
          </div>
          <div className="keyrow">
            <span>Your phone alerts</span>
            <button className="textlink" onClick={() => go("pager")}>
              {s.room?.remote
                ? "In-game only"
                : s.game.mode === "sandbox"
                  ? "Off in Sandbox"
                  : s.pager?.enabled
                    ? "Enabled"
                    : "Set up"}{" "}
              <ChevronRight size={14} />
            </button>
          </div>
          <button className={"shiftstatus " + (inc ? "danger" : "")} onClick={() => go("incidents")}>
            {inc ? <TriangleAlert size={17} /> : <CheckCircle2 size={17} />}{" "}
            {inc ? inc.id + " · " + inc.phase : "No active incidents"}
            <ChevronRight size={15} />
          </button>
        </section>
      </div>
      <section className="panel rstrip">
        {[
          ["Active shoppers", display(b.activeCustomers)],
          ["Availability", b.uptime + "%"],
          ["Satisfaction", b.satisfaction + "%"],
          ["Operating costs", money(b.cost)],
          ["Churned shoppers", b.lostCustomers],
        ].map(([k, v]) => (
          <div key={k}>
            <small>{k}</small>
            <b>{v}</b>
          </div>
        ))}
      </section>
    </div>
  )
}

export function IncidentDesk({ state: s, act, go, open, notify }: any) {
  const [id, choose] = useState(""),
    [text, write] = useState(""),
    [scope, mode] = useState("note"),
    [next, handoff] = useState(""),
    [cause, describe] = useState(""),
    [task, plan] = useState("")
  const i = s.incidents.find((x: any) => x.id === id) || s.incidents[0]
  const stable = i?.healthyAt ? Math.max(0, Math.ceil((i.healthyAt + 20000 - s.now) / 1000)) : 20
  const run = (type: string, body: any = {}) => act("incident." + type, { id: i.id, ...body }).catch(() => {})
  return (
    <div className="relaypage">
      <div className="rhead">
        <div>
          <h1>Incidents</h1>
          <p>Acknowledge pages, coordinate the response and verify recovery.</p>
        </div>
        <Drill s={s} open={open} />
      </div>
      {!i ? (
        <section className="panel empty">
          <CheckCircle2 size={36} />
          <h2>No incidents yet</h2>
          <p>
            Production monitors are watching checkout and fulfillment. Start a drill to practice responding
            with your team.
          </p>
          {s.game.mode === "sandbox" ? (
            <Button onClick={() => open("goals")}>Open Sandbox</Button>
          ) : s.room?.remote ? (
            <p>The host manages phone alerts. Incidents will appear here during your shift.</p>
          ) : (
            <Button onClick={() => go("pager")}>Configure phone alerts</Button>
          )}
        </section>
      ) : (
        <>
          <div className="incnav">
            {s.incidents.map((x: any) => (
              <button
                key={x.id}
                className={x.id === i.id ? "chosen" : ""}
                onClick={() => {
                  choose(x.id)
                  write("")
                  plan("")
                  describe("")
                }}
              >
                {x.id} · {x.phase}
              </button>
            ))}
          </div>
          <div className="twogrid desk">
            <div className="rstack">
              <section className="panel rcard">
                <div className="tinyline">
                  <span className={"pill " + (i.end ? "" : "red")}>{i.severity}</span>
                  <b>{i.id}</b>
                  <span className="dimtxt">
                    {i.phase} · {duration((i.end || s.now) - i.start)}
                  </span>
                </div>
                <h2 className="symptom">{i.title}</h2>
                <p>
                  {i.ack ? "Incident lead" : "Paged"} · {i.owner} &nbsp; / &nbsp; {money(i.loss)} estimated
                  lost sales
                </p>
                {!i.end && (
                  <>
                    {!i.ack ? (
                      <div className="tinyline">
                        <Button primary onClick={() => run("ack")}>
                          Acknowledge
                        </Button>
                        <small>
                          {s.game.mode === "sandbox"
                            ? "Practice at your own pace"
                            : i.escalated
                              ? "Escalated to team"
                              : "Escalates in " + duration(Math.max(0, i.start + 300000 - s.now))}
                        </small>
                      </div>
                    ) : (
                      <>
                        <div className="tinyline">
                          <Button primary disabled={!i.healthyAt || !!stable} onClick={() => run("resolve")}>
                            Resolve incident
                          </Button>
                          <small>
                            {!i.healthyAt
                              ? "Probe failing"
                              : stable
                                ? "Verifying for " + stable + "s"
                                : "Stable for 20s"}
                          </small>
                        </div>
                      </>
                    )}
                    <div className="actions">
                      <Button onClick={() => go("logs")}>
                        <Activity size={15} />
                        Service logs
                      </Button>
                      <Button onClick={() => go("deploys")}>Releases</Button>
                      <Button onClick={() => go("sql")}>SQL</Button>
                      <Button onClick={() => go("chat")}>Team chat</Button>
                    </div>
                  </>
                )}
              </section>
              {!i.end ? (
                <section className="panel rcard">
                  <h2>Response notes</h2>
                  <p>
                    Updates to the storefront are visible to simulated shoppers. Internal notes go to your
                    incident channel.
                  </p>
                  <select aria-label="Update type" value={scope} onChange={(e) => mode(e.target.value)}>
                    <option value="note">Internal note</option>
                    <option value="status">Storefront update</option>
                    {i.ack && s.players.length > 1 && <option value="handoff">Hand off command</option>}
                  </select>
                  {scope === "handoff" && (
                    <select
                      aria-label="Next incident lead"
                      value={next}
                      onChange={(e) => handoff(e.target.value)}
                    >
                      <option value="">Choose lead</option>
                      {s.players
                        .filter((p: string) => p !== i.owner)
                        .map((p: string) => (
                          <option key={p}>{p}</option>
                        ))}
                    </select>
                  )}
                  <textarea
                    aria-label="Response update"
                    value={text}
                    maxLength={scope === "handoff" ? 300 : 500}
                    onChange={(e) => write(e.target.value)}
                    placeholder="What is affected? What have you tried? When will you check again?"
                  />
                  <Button
                    primary
                    disabled={!text.trim() || (scope === "handoff" && !next)}
                    onClick={() =>
                      act("incident." + scope, { id: i.id, text, note: text, name: next })
                        .then(() => {
                          write("")
                          notify("Update recorded")
                        })
                        .catch(() => {})
                    }
                  >
                    {scope === "status"
                      ? "Publish to storefront"
                      : scope === "handoff"
                        ? "Transfer command"
                        : "Add note"}
                  </Button>
                </section>
              ) : (
                <section className="panel rcard">
                  <h2>Blameless retrospective</h2>
                  {i.report ? (
                    <>
                      <p>{i.report.cause}</p>
                      <b>Follow-up</b>
                      <p>{i.report.action}</p>
                      <Button onClick={() => go("board")}>View sprint board</Button>
                    </>
                  ) : (
                    <>
                      <p>Record the contributing conditions and turn one prevention idea into a ticket.</p>
                      <Field label="What caused the failure?">
                        <textarea maxLength={1000} value={cause} onChange={(e) => describe(e.target.value)} />
                      </Field>
                      <Field label="Preventive action">
                        <input maxLength={250} value={task} onChange={(e) => plan(e.target.value)} />
                      </Field>
                      <Button
                        primary
                        disabled={!cause.trim() || !task.trim()}
                        onClick={() =>
                          act("report", { id: i.id, cause, action: task })
                            .then(() => notify("Retrospective filed and ticket created"))
                            .catch(() => {})
                        }
                      >
                        File report & create ticket
                      </Button>
                    </>
                  )}
                </section>
              )}
            </div>
            <section className="panel rcard">
              <h2>Incident timeline</h2>
              {i.timeline.map((x: any, j: number) => (
                <div className="timeline" key={j}>
                  <small>
                    {formatTime(x.at, true)} · {x.user}
                  </small>
                  <div>{x.text}</div>
                </div>
              ))}
            </section>
          </div>
        </>
      )}
    </div>
  )
}
export function Pager({ state: s, act, notify }: any) {
  const p = s.pager,
    [enabled, enable] = useState(p.enabled),
    [from, start] = useState(p.from),
    [to, end] = useState(p.to),
    [zone, zoneSet] = useState(p.enabled ? p.zone : Intl.DateTimeFormat().resolvedOptions().timeZone),
    [next, change] = useState(s.onCall)
  const times = Array.from({ length: 24 }, (_, i) => (
    <option key={i} value={i}>
      {String(i).padStart(2, "0")}:00
    </option>
  ))
  const doAct = (type: string, b: any, msg: string) =>
    act(type, b)
      .then(() => notify(msg))
      .catch(() => {})
  return (
    <div className="relaypage">
      <div className="rhead">
        <div>
          <h1>On call</h1>
          <p>Manage primary coverage and opt in to real mobile notifications.</p>
        </div>
      </div>
      <div className="twogrid desk">
        <section className="panel rcard">
          <div className="flexline">
            <h2>Phone alerts</h2>
            <span className={"pill " + (!p.enabled ? "amber" : "")}>{p.enabled ? "Enabled" : "Off"}</span>
          </div>
          <p>
            Install{" "}
            <a target="_blank" rel="noreferrer" href="https://ntfy.sh/">
              ntfy
            </a>{" "}
            on your phone, allow notifications, and subscribe on ntfy.sh using this exact topic.
          </p>
          <Field label="Your random topic">
            <div className="tinyline">
              <input readOnly value={p.topic} onFocus={(e) => e.target.select()} />
              <Button
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(p.topic)
                    notify("Topic copied")
                  } catch {
                    notify("Select the topic to copy it manually.")
                  }
                }}
              >
                Copy
              </Button>
            </div>
          </Field>
          <p>
            When enabled, Relay sends simulated incident IDs and symptoms through ntfy.sh. Anyone with the
            topic can read or publish to it. Keep it private.
          </p>
          <label className="choice">
            <span>
              <b>Send pages to my phone</b>
              <small>Primary pages go to the on-call engineer. Escalations go to all opted-in players.</small>
            </span>
            <input type="checkbox" checked={enabled} onChange={(e) => enable(e.target.checked)} />
          </label>
          <div className="tinyline hours">
            <Field label="Quiet from">
              <select value={from} onChange={(e) => start(+e.target.value)}>
                {times}
              </select>
            </Field>
            <Field label="Until">
              <select value={to} onChange={(e) => end(+e.target.value)}>
                {times}
              </select>
            </Field>
            <Field label="Time zone">
              <input value={zone} onChange={(e) => zoneSet(e.target.value)} />
            </Field>
          </div>
          <p>
            Quiet hours follow real time. Equal hours permit overnight pages. A manual test bypasses quiet
            hours.
          </p>
          <div className="actions">
            <Button
              primary
              onClick={() => doAct("pager", { enabled, from, to, zone }, "Alert settings saved")}
            >
              Save settings
            </Button>
            <Button
              disabled={!p.enabled || !enabled}
              onClick={() => doAct("test", {}, "Test accepted by ntfy")}
            >
              <BellRing size={15} />
              Send test page
            </Button>
          </div>
          <p>
            {p.last}
            {p.lastAt ? " · " + new Date(p.lastAt).toLocaleString() : ""}
          </p>
        </section>
        <section className="panel rcard">
          <h2>Daily rotation</h2>
          <p>
            Primary shifts last 24 simulated hours. Unacknowledged alerts escalate after five simulated
            minutes.
          </p>
          {s.players.map((x: string) => (
            <div key={x} className="personrow">
              <Avatar name={x} />
              <b>{x}</b>
              <small>{x === s.onCall ? "Primary" : s.online.includes(x) ? "Online" : "Offline"}</small>
            </div>
          ))}
          <p>Next handoff · {new Date(s.nextShift).toLocaleString()}</p>
          {s.players.length > 1 && (s.host || s.onCall === s.user) && (
            <>
              <Field label="Transfer on-call shift">
                <select value={next} onChange={(e) => change(e.target.value)}>
                  {s.players.map((p: string) => (
                    <option key={p}>{p}</option>
                  ))}
                </select>
              </Field>
              <Button
                disabled={next === s.onCall}
                onClick={() => doAct("shift", { name: next }, "Shift transferred")}
              >
                Hand off shift
              </Button>
            </>
          )}
        </section>
      </div>
    </div>
  )
}
