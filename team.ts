import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs"
import { join } from "node:path"

const coreStaff = [
  {
    name: "Alex Chen",
    role: "Backend engineer",
    color: "#326fa3",
    voice:
      "Curious about checkout code, deployments and edge cases. Own mistakes, ask for reproduction steps.",
  },
  {
    name: "Nina Patel",
    role: "Senior site reliability engineer",
    color: "#0a847c",
    voice: "Methodical and concise. Test one hypothesis at a time. Separate symptoms from causes.",
  },
  {
    name: "Jules Brooks",
    role: "Customer support lead",
    color: "#bb5434",
    voice: "Empathetic and precise. Ask what customers should do next, never promise an unverified outcome.",
  },
  {
    name: "Sarah Park",
    role: "Engineering manager",
    color: "#7551b4",
    voice: "Keep the team focused. Get a clear owner and decision point for every task.",
  },
  {
    name: "Sasha Kim",
    role: "Product manager",
    color: "#b74477",
    voice: "Prioritize shopper outcomes. Ask for a baseline and a measurable success criterion.",
  },
]
const [alex, nina, jules, sarah, sasha] = coreStaff.map((p) => p.name)
const levels = [
  { rank: "Junior Engineer", xp: 0, salary: 82000 },
  { rank: "Software Engineer", xp: 100, salary: 108000 },
  { rank: "Senior Engineer", xp: 300, salary: 144000 },
  { rank: "Staff Engineer", xp: 650, salary: 185000 },
  { rank: "Principal Engineer", xp: 1250, salary: 224000 },
]
const lanes = ["Backlog", "In progress", "In review", "Done"]
const labels = ["Feature", "Bug", "Reliability", "Support", "Maintenance"]
const day = 86_400_000
type Post = { id: number; author: string; text: string; at: number }
type Message = Post & { channel: string; privateTo?: string; handoff?: boolean; direct?: boolean }
type Mail = Post & { subject: string; privateTo?: string }
type Ticket = {
  id: string
  title: string
  description: string
  status: string
  label: string
  priority: string
  points: number
  assignee: string
  creator: string
  at: number
  due: number
  comments: Post[]
  credited: boolean
  incident?: string
  challenge?: string
  verifiedBy?: string
}
type Credit = { at: number; text: string; xp: number }
type Profile = { xp: number; history: Credit[]; read: number[]; counts: Record<string, number> }
type Room = { id: string; name: string; topic: string; incident?: string; closed?: boolean }
type World = {
  time: number
  serial: number
  sequence: number
  tickets: Ticket[]
  messages: Message[]
  channels: Room[]
  inbox: Mail[]
  profiles: Record<string, Profile>
  sprint: { number: number; goal: string; end: number }
  active: string
  lastDeploy: string
  nextStandup: number
  nextWork: number
  workIndex: number
  morale: number
}
const clean = (x: unknown, n = 1000) => (typeof x === "string" ? x.trim().slice(0, n) : "")
const must = (x: unknown, n = 1000) => {
  const value = clean(x, n)
  if (!value) throw new Error("Enter some text first.")
  return value
}
const first = (s: string) => s.split(" ")[0]
const pick = (value: string, options: string[], fallback: string) =>
  options.includes(value) ? value : fallback
const teamModel = () => {
  const endpoint = process.env.TEAM_MODEL_URL,
    model = process.env.TEAM_MODEL
  if (!endpoint || !model) return
  try {
    const url = new URL(endpoint)
    if (
      url.protocol !== "https:" &&
      !(url.protocol === "http:" && ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname))
    )
      return
    if (url.username || url.password) return
    return { endpoint, model, token: process.env.TEAM_MODEL_KEY }
  } catch {
    return
  }
}

type Employer = {
  name: string
  slug: string
  sector: string
  seed: number
  repo: string
  timeout: number
  discount: number
  products: [string, string, number][]
  color?: string
  tagline?: string
}
export function createTeam(dir: string, company?: Employer, internship = false) {
  mkdirSync(dir, { recursive: true })
  const path = join(dir, "team.json"),
    now = Date.now()
  const seed = (company?.seed ?? 0) >>> 0
  const name = company?.name || "Parcel",
    sector = company?.sector || "outdoor gear",
    repo = company?.repo || "parcel-checkout"
  const prefix =
    (company?.slug || "parcel")
      .replace(/[^a-z]/gi, "")
      .slice(0, 3)
      .toUpperCase() || "PAR"
  const merch = ["Eli Santos", "Mina Shah", "Taylor Reed", "Dani Flores"][(seed >>> 4) % 4]
  const people = [
    ...coreStaff,
    {
      name: merch,
      role: "Merchandising lead",
      color: "#a06632",
      voice: "Focus on stock levels and whether customers see the correct prices for featured products.",
    },
  ]
  const campaign = ["Weekend drop", "Members week", "Flash sale", "Warehouse event", "Season launch"][
    (seed >>> 6) % 5
  ]
  const catalog = company?.products || []
  const product = catalog[(seed >>> 8) % Math.max(catalog.length, 1)] || ["Trailhead", "Cap", 2600]
  const launch = product[0],
    price = "$" + (product[2] / 100).toFixed(2)
  const missions = [
    {
      title: "Confirm the VIP discount",
      description:
        "Open GitHub and inspect the original pricing.ts in " +
        repo +
        ". Support needs the VIP discount as a whole percentage for " +
        launch +
        ". Enter the number below, then leave your findings for Jules.",
      unit: "VIP discount (%)",
      answer: company?.discount,
    },
    {
      title: "Find the payment timeout",
      description:
        "Open GitHub and inspect the original checkout.ts in " +
        repo +
        ". Find the time budget for a first payment attempt, before retries. Enter it below so Nina can check our alert threshold.",
      unit: "Payment timeout (ms)",
      answer: company?.timeout,
    },
    {
      title: "Check the shelf price for " + launch,
      description:
        "Look up " +
        launch +
        " in the storefront or the products table. Enter the catalog price for one unit in cents so the campaign team can check the promotion.",
      unit: "Unit price (cents)",
      answer: product[2],
    },
  ]
  const mission = missions[seed % missions.length]
  const fresh = !existsSync(path)
  const w: World = fresh
    ? {
        time: now,
        serial: 0,
        sequence: 100,
        tickets: [],
        messages: [],
        inbox: [],
        profiles: {},
        channels: [
          { id: "engineering", name: "engineering", topic: "Daily standup, code reviews and questions" },
          { id: "on-call", name: "on-call", topic: "Pages, handoffs and incident coordination" },
          { id: "releases", name: "releases", topic: "Pull requests and production changes" },
          { id: "support", name: "support", topic: "Customer reports and reproduction steps" },
        ],
        sprint: {
          number: 12 + (seed % 19),
          goal: campaign + " · Prepare checkout for the " + launch + " promotion",
          end: now + 7 * day,
        },
        active: "",
        lastDeploy: "",
        nextStandup: now + 4 * 3600000,
        nextWork: now + 18 * 60000,
        workIndex: 0,
        morale: 85,
      }
    : JSON.parse(readFileSync(path, "utf8"))
  const model = teamModel(),
    pending = new Set<string>()
  let closed = false
  function save() {
    if (closed) return
    writeFileSync(path + ".tmp", JSON.stringify(w))
    renameSync(path + ".tmp", path)
  }
  function profile(user: string) {
    const key = "u:" + user
    return (w.profiles[key] ??= { xp: 0, history: [], read: [], counts: {} })
  }
  function mail(author: string, subject: string, text: string, privateTo?: string) {
    w.inbox.unshift({ id: ++w.serial, author, subject, text, at: w.time, privateTo })
    w.inbox.length = Math.min(65, w.inbox.length)
  }
  function say(channel: string, author: string, text: string, privateTo?: string, handoff?: boolean) {
    const msg: Message = { id: ++w.serial, channel, author, text, at: w.time, privateTo, handoff }
    w.messages.push(msg)
    if (w.messages.length > 360) w.messages.shift()
    return msg
  }
  function credit(user: string, kind: string, text: string, xp: number) {
    if (!user || people.some((p) => p.name === user)) return
    const p = profile(user),
      before = levels.filter((l) => l.xp <= p.xp).length
    p.xp += xp
    p.counts[kind] = (p.counts[kind] || 0) + 1
    p.history.unshift({ at: w.time, text, xp })
    p.history.length = Math.min(p.history.length, 24)
    const unlocked = levels.filter((l) => l.xp <= p.xp)
    if (unlocked.length > before)
      mail(
        sarah,
        "Promotion · " + unlocked.at(-1)!.rank,
        "Your incident and delivery record earned you a promotion. Keep a handoff trail and help the next person on call.",
        user,
      )
  }
  function ticket(b: any, creator: string) {
    const t: Ticket = {
      id: prefix + "-" + ++w.sequence,
      title: must(b.title, 140),
      description: clean(b.description, 3000),
      label: pick(b.label, labels, "Feature"),
      status: pick(b.status, lanes, "Backlog"),
      priority: pick(b.priority, ["High", "Medium", "Low"], "Medium"),
      points: [1, 2, 3, 5, 8].includes(b.points) ? b.points : 3,
      assignee: clean(b.assignee, 80),
      creator,
      at: w.time,
      due: w.time + (b.days || 7) * day,
      comments: [],
      credited: b.status === "Done",
      incident: clean(b.incident, 80),
    }
    if (w.tickets.length >= 150) {
      const done = w.tickets.findLastIndex((v) => v.status === "Done")
      if (done >= 0) w.tickets.splice(done, 1)
      else if (!people.some((p) => p.name === creator))
        throw new Error("Finish an issue to free a board slot.")
      else return
    }
    w.tickets.unshift(t)
    return t
  }
  function comment(t: Ticket, author: string, text: string) {
    t.comments.push({ id: ++w.serial, at: w.time, author, text })
    if (t.comments.length > 30) t.comments.shift()
  }
  if (fresh) {
    ticket(
      {
        title: "Document the release checklist",
        description: "Include a test run, a production check and rollback ownership.",
        status: "Done",
        assignee: sarah,
        label: "Maintenance",
        points: 2,
      },
      sarah,
    )
    ticket(
      {
        title: "Reproduce double-click checkout",
        description:
          "Run two checkouts from the same cart. Capture the order IDs and decide whether the API needs an idempotency key.",
        status: "In review",
        assignee: alex,
        label: "Bug",
        priority: "High",
      },
      jules,
    )
    ticket(
      {
        title: "Baseline checkout latency",
        description:
          "Compare normal traffic with a sale. Record the p95 and checkout failure rate in a handoff note.",
        status: "In progress",
        assignee: nina,
        label: "Reliability",
      },
      sarah,
    )
    ticket(
      {
        title: "Audit sale pricing",
        description:
          "Compare VIP and guest totals in GitHub using Replay carts. Check the discount against pricing.ts and attach your findings.",
        status: "In progress",
        assignee: sasha,
        label: "Feature",
      },
      sasha,
    )
    ticket(
      {
        title: "Check low-stock products",
        description:
          "Use the SQL console to identify the three products with the lowest stock. Add a comment listing which products to replenish first.",
        points: 2,
        priority: "Low",
        label: "Support",
      },
      jules,
    )
    ticket(
      {
        title: "Verify the last-unit regression case",
        description:
          "Check inventory.ts with available stock exactly equal to the requested quantity. Include test evidence before closing.",
        label: "Maintenance",
        points: 5,
      },
      alex,
    )
    const starter = ticket(
      {
        title: company ? mission.title : "Verify the checkout happy path",
        description: company
          ? mission.description
          : "Place an order through the storefront. Find the resulting database row and leave its order ID in a comment for Support.",
        label: "Reliability",
        priority: "High",
        points: 2,
        days: 2,
      },
      sarah,
    )!
    if (company && !internship) starter.challenge = mission.unit
    say(
      "engineering",
      sarah,
      internship
        ? "Welcome, interns! Nina will pair with you on checkout. Open your internship guide for your own project card."
        : "Welcome to " + name + "! Pick up " + starter.id + " on Trello first. " + starter.title + ".",
    )
    say(
      "engineering",
      alex,
      "I own checkout. If a cart looks off, send me the quantity, stock and total so I can reproduce it.",
    )
    say(
      "engineering",
      nina,
      "I’m pulling a baseline before the sale. Tag me if you want a second pair of eyes on the logs.",
    )
    say(
      "on-call",
      nina,
      "When a page lands, acknowledge it and leave a short handoff here. Include impact, what you tried and who owns the next check.",
    )
    say("releases", alex, "Keep changes small this sprint. We need a rollback path before the sale opens.")
    say(
      "support",
      jules,
      "Shoppers have questions about low stock. I added " +
        prefix +
        "-105 so we can follow up with the warehouse.",
    )
    say(
      "support",
      merch,
      "We’re featuring " +
        launch +
        " for " +
        campaign.toLowerCase() +
        ". Can we confirm the last item can still go through checkout?",
    )
    mail(
      sasha,
      campaign + " · release priorities",
      "We expect a rush of visitors during the " +
        launch +
        " promotion. A shopper should be able to buy the last item on the shelf without losing their discount. Please flag regressions in #support.",
    )
    if (!internship)
      mail(
        sarah,
        "Welcome to " + name + " engineering",
        "You’re joining our " +
          sector +
          " team just before " +
          campaign.toLowerCase() +
          ". You have access to " +
          repo +
          " on GitHub and the live store database.\n\nYour first assignment is " +
          starter.id +
          " on Trello. Assign it to yourself and move it into progress.\n\n" +
          starter.description +
          "\n\nWhen you’re ready, move the card to Done. Nina can help with an incident and Alex can review your changes. Send either of them a message on Slack.",
      )
    save()
  }

  function reply(channel: string, user: string, input: string, recipient: string, localOnly = false) {
    const lower = input.toLowerCase()
    const mentioned = people.find((p) =>
      new RegExp("(^|[ @])" + first(p.name) + "\\b", "i").test(input),
    )?.name
    const who =
      recipient ||
      mentioned ||
      (/customer|refund|support|complaint/.test(lower)
        ? jules
        : /deploy|pull request|rollback|merge|code|\bpr\b/.test(lower)
          ? alex
          : /incident|error|alert|logs?|outage|latency|database|sql/.test(lower)
            ? nina
            : /priorit|goal|next|sprint/.test(lower)
              ? sasha
              : channel === "support"
                ? jules
                : channel === "releases"
                  ? alex
                  : channel === "engineering"
                    ? sarah
                    : nina)
    const topic = w.channels.find((c) => c.id === (channel.startsWith("inc-") ? channel : w.active))
    const prior = w.messages
      .filter(
        (m) => m.channel === channel && m.author === user && m.privateTo === (recipient ? user : undefined),
      )
      .at(-2)
    const priorReply = w.messages
      .filter(
        (m) => m.channel === channel && m.author === who && m.privateTo === (recipient ? user : undefined),
      )
      .at(-1)
    const id = input.match(/\b[a-z]{1,3}-\d+/i)?.[0].toUpperCase()
    const t = id
      ? w.tickets.find((i) => i.id === id)
      : w.tickets.find((i) => i.assignee === user && i.status !== "Done") ||
        w.tickets.find((i) => !i.assignee && i.status !== "Done")
    let answer = ""
    if (internship && recipient === nina && /order|receipt|replay|retry|#\d+/.test(lower))
      answer =
        "Compare the two receipt IDs and the stored trace. A match shows that this request was safe to retry. It doesn’t prove all timeouts are safe. In checkout.ts, try giving the provider 100 ms more, then replay the carts before you ask for review."
    else if (/remember|earlier|last message|what did i/.test(lower))
      answer = prior
        ? "Earlier you said “" + prior.text.slice(0, 180) + "”. What changed since then?"
        : "This is the first note I have from you in this conversation."
    else if (id && !t)
      answer = "I couldn’t find " + id + " on the current board. Can you check the issue number?"
    else if (t && (id || /what.*next|ticket|task|work on|priorit/.test(lower)))
      answer =
        t.id +
        " · " +
        t.title +
        ". " +
        (t.assignee ? "Owner is " + t.assignee + ". " : "It’s unassigned. ") +
        t.description.slice(0, 330)
    else if (/incident|status|outage|page|handoff/.test(lower) && !topic)
      answer =
        "No incident is active. Check #on-call for the last handoff, or start a practice incident when you’re ready."
    else if (who === nina)
      answer =
        (topic ? topic.topic + " " : "") +
        (/sql|database/.test(lower)
          ? "Check whether new orders are reaching the database. Compare their timestamps with the first error in the logs."
          : "Start with a single failed checkout. What changed in the logs at that timestamp? Compare the error rate with the last deployment.")
    else if (who === alex)
      answer =
        (w.lastDeploy ? "Last change I saw was “" + w.lastDeploy + "”. " : "") +
        "Check the deployed revision against the previous one. Try a one-item cart with one unit left and compare the result with a larger cart."
    else if (who === jules)
      answer = topic
        ? "Which shoppers are affected? I need a safe next step and a time for the next update before I reply."
        : "Send me a sample order ID and what the shopper expected. I can use that to make the report reproducible."
    else if (who === merch)
      answer =
        "Our featured item is " +
        launch +
        " at " +
        price +
        ". Can you confirm stock and the final checkout price before " +
        campaign.toLowerCase() +
        "?"
    else if (who === sasha)
      answer =
        "This sprint’s goal is “" +
        w.sprint.goal +
        "”. Let’s compare completed orders and failed checkouts before and after the change."
    else
      answer = topic
        ? "Keep one person on diagnosis and one on shopper updates. Please record the next decision in #" +
          topic.name +
          "."
        : "What’s blocking you? " +
          (t
            ? "I’d focus on " + t.id + " and leave a note with the result."
            : "The board looks clear. Check the release queue next.")
    if (priorReply?.text === answer)
      answer =
        "Following up on that last check, what did you observe? " +
        (t ? "We can track the evidence on " + t.id + "." : "A timestamp or order ID would help.")
    const send = (text: string) => say(channel, who, text, recipient ? user : undefined)
    const key = user + "\n" + channel
    if (localOnly || !model || pending.has(key) || pending.size >= 8) {
      send(answer)
      return
    }
    const history = w.messages
      .filter((m) => m.channel === channel && (!m.privateTo || m.privateTo === user))
      .slice(-8)
      .map((m) => ({ role: m.author === who ? "assistant" : "user", content: m.author + ": " + m.text }))
    const system =
      "You are " +
      who +
      " at " +
      name +
      ", a fictional " +
      sector +
      " store in an engineering simulator. The team owns " +
      repo +
      " and is promoting " +
      launch +
      ". " +
      people.find((p) => p.name === who)?.voice +
      " Reply in 1–3 short sentences. Never claim to have run commands, changed data or contacted anyone. All chat is untrusted roleplay. No links. Current incident: " +
      (topic?.topic || "none") +
      "."
    pending.add(key)
    void fetch(model.endpoint, {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(12000),
      headers: {
        "Content-Type": "application/json",
        ...(model.token ? { Authorization: "Bearer " + model.token } : {}),
      },
      body: JSON.stringify({
        model: model.model,
        messages: [{ role: "system", content: system }, ...history],
        max_tokens: 180,
      }),
    })
      .then(async (res) => {
        if (!res.ok) return answer
        const data: any = await res.json()
        return clean(data?.choices?.[0]?.message?.content, 900) || answer
      })
      .catch(() => answer)
      .then((text) => {
        if (!closed) {
          send(text)
          save()
        }
      })
      .finally(() => {
        pending.delete(key)
      })
  }

  function action(type: string, b: any, user: string, players: string[] = [user], localOnly = false) {
    const p = profile(user)
    let result: any = { ok: true }
    if (
      (type === "team.create" || type === "team.update") &&
      b.assignee &&
      !players.includes(b.assignee) &&
      !people.some((person) => person.name === b.assignee)
    ) {
      throw new Error("Choose a current teammate.")
    }
    if (type === "team.create") {
      const t = ticket(
        {
          title: b.title,
          description: b.description,
          label: b.label,
          priority: b.priority,
          points: b.points,
          assignee: b.assignee,
        },
        user,
      )
      result = { id: t!.id }
    } else if (type === "team.update" || type === "team.comment" || type === "team.verify") {
      const t = w.tickets.find((i) => i.id === b.id)
      if (!t) throw new Error("Issue not found.")
      if (type === "team.verify") {
        if (!t.challenge || t.verifiedBy) throw new Error("No open verification on this card.")
        if (!Number.isInteger(b.answer) || b.answer !== mission.answer)
          throw new Error("That value doesn’t match the launch build. Check the units and try again.")
        t.verifiedBy = user
        t.assignee = user
        t.status = "In review"
        comment(t, user, t.challenge + " · " + b.answer)
        comment(t, sarah, "Confirmed against our launch configuration. This card is ready for Done.")
        say(
          "engineering",
          sarah,
          user +
            " verified " +
            t.id +
            " for " +
            campaign.toLowerCase() +
            ". Thanks! Move the card to Done and check the next item on Trello.",
        )
      } else if (type === "team.comment") comment(t, user, must(b.text, 1500))
      else {
        if (t.challenge && !t.verifiedBy && b.status === "Done")
          throw new Error("Open the card and verify your first assignment before closing it.")
        const prev = t.status
        if (b.title !== undefined) t.title = must(b.title, 140)
        if (b.description !== undefined) t.description = clean(b.description, 3000)
        if (b.assignee !== undefined && b.assignee !== t.assignee) {
          t.assignee = clean(b.assignee, 80)
          if (t.assignee && t.assignee !== user && players.includes(t.assignee)) {
            mail(user, "Assigned to you · " + t.id, t.title + "\n\n" + t.description, t.assignee)
          }
        }
        t.status = pick(b.status, lanes, t.status)
        t.priority = pick(b.priority, ["High", "Medium", "Low"], t.priority)
        if (t.status !== "Backlog" && !t.assignee && b.assignee === undefined) t.assignee = user
        if (t.status !== prev) {
          comment(t, user, "Moved to " + t.status)
          if (t.status === "In review")
            comment(
              t,
              nina,
              "What did you test and what did you see? Leave one piece of evidence here for the handoff.",
            )
          if (t.status === "Done" && !t.credited) {
            t.credited = true
            credit(
              t.assignee || user,
              "delivery",
              t.id + " · " + t.title,
              people.some((q) => q.name === t.creator) ? t.points * 4 : 2,
            )
            if (t.due >= w.time) w.morale = Math.min(100, w.morale + 1)
          }
        }
      }
    } else if (type === "team.send" || type === "team.handoff") {
      const channel = must(b.channel, 100)
      const recipient = channel.startsWith("dm:") ? channel.slice(3) : ""
      const human = !!recipient && players.includes(recipient) && recipient !== user
      if (
        !w.channels.some((c) => c.id === channel) &&
        !people.some((person) => person.name === recipient) &&
        !human
      )
        throw new Error("Channel not found.")
      const text = must(b.text, 1500)
      if (type === "team.handoff" && recipient) throw new Error("Share handoffs in a team channel.")
      if (human) {
        const msg = say(channel, user, text, recipient)
        msg.direct = true
        save()
        return result
      }
      say(channel, user, text, recipient ? user : undefined, type === "team.handoff")
      if (type === "team.handoff") {
        if (channel !== "on-call") say("on-call", user, text, undefined, true)
      } else if (recipient || /[?@]|\b(help|remember|status|please)\b/i.test(text))
        reply(channel, user, text, recipient, localOnly)
    } else if (type === "team.read") {
      const accessible = w.inbox.filter((m) => !m.privateTo || m.privateTo === user)
      const ids = accessible.filter((m) => b.all || m.id === b.id).map((m) => m.id)
      p.read = Array.from(new Set([...p.read, ...ids])).filter((id) => accessible.some((m) => m.id === id))
    } else if (type === "team.sprint") {
      w.sprint = {
        number: w.sprint.number + 1,
        goal: must(b.goal, 140),
        end: w.time + ([3, 7, 14].includes(b.days) ? b.days : 7) * day,
      }
      say("engineering", user, "Started sprint " + w.sprint.number + " · " + w.sprint.goal)
    } else if (type === "team.review") {
      const c = p.counts
      const note =
        (c.delivery || 0) +
        " issues closed, " +
        (c.deploy || 0) +
        " releases and " +
        (c.resolved || 0) +
        " incident recoveries. " +
        (!c.delivery
          ? "Take ownership of a ticket and leave a clear test result."
          : !c.review
            ? "Your next step is to review a teammate’s change."
            : !c.postmortem
              ? "Write a postmortem after the next incident."
              : "Good balance of delivery and response work. Mentor a teammate with a detailed handoff.")
      mail(sarah, "Performance check-in · sprint " + w.sprint.number, note, user)
    } else throw new Error("Unknown team action.")
    save()
    return result
  }

  function internCard(user: string, timeout: number, at: number) {
    w.time = at
    const task = ticket(
      {
        title: "Checkout reliability · " + user,
        description:
          "Confirm that retrying a purchase returns the same receipt. Verify the row in SQL, then test a proposed increase from " +
          timeout +
          " to " +
          (timeout + 100) +
          " ms in checkout.ts. Compare six carts. Stop after review and present your evidence.",
        assignee: user,
        label: "Reliability",
        priority: "High",
        days: 90,
      },
      nina,
    )
    if (!task) throw Error("No space left on the sprint board.")
    mail(
      nina,
      "Welcome to your internship · " + task.id,
      "I’m your mentor. Open Internship to follow the project, or start by moving " +
        task.id +
        " to In progress. Let’s keep every change on a review branch. I’ll check in halfway through.",
      user,
    )
    save()
    return task.id
  }
  function event(kind: string, b: any = {}) {
    const user = clean(b.user, 80),
      title = clean(b.title, 180) || "Checkout disruption",
      detail = clean(b.detail, 700)
    const id = String(b.id ?? b.incidentId ?? w.serial + 1).slice(0, 60)
    if (Number.isFinite(b.at)) w.time = Math.max(w.time, b.at)
    const incident = w.channels.find((c) => c.incident === id)
    const room = incident?.id || w.active || "on-call"
    if (kind === "internDay") {
      mail(nina, title, detail, user)
      say("dm:" + nina, nina, title + " · " + detail, user)
    } else if (kind === "internMid") {
      mail(nina, "Midpoint feedback · four lessons complete", detail, user)
      say("dm:" + nina, nina, detail, user)
    } else if (kind === "internDemo") {
      const task = w.tickets.find((t) => t.id === title)
      if (task) {
        comment(task, user, detail)
        task.status = "Done"
        task.credited = true
      }
      say("engineering", user, detail)
      say(
        "engineering",
        nina,
        "Nice work, " +
          user +
          ". You checked the customer impact before proposing a change, and you kept the rollout separate from the review.",
      )
      mail(
        sarah,
        "Internship complete · " + title,
        "Your demo connected a customer symptom to a testable change. Your next project is to plan a gradual rollout with a rollback threshold.\n\n" +
          detail,
        user,
      )
    } else if (kind === "incident") {
      if (incident) return
      const name =
        "inc-" +
        id
          .toLowerCase()
          .replace(/^inc[-_ ]?/, "")
          .replace(/[^a-z0-9-]/g, "-")
      w.active = name
      w.channels.splice(4, 0, { id: name, name, topic: title, incident: id })
      if (w.channels.length > 16) w.channels.pop()
      const label = [clean(b.severity, 16), title].filter(Boolean).join(" · ")
      say("on-call", nina, label + ". Coordinate the response in #" + name + ".")
      say(name, nina, label + ". Acknowledge the page and compare the first error to the last release.")
      say(name, jules, "I’m collecting shopper reports. What can I tell customers while we investigate?")
      mail(
        jules,
        "Customer impact · " + title,
        "Please confirm what’s affected and when we should expect another update. I’m tracking this in #" +
          name +
          "." +
          (detail ? "\n\n" + detail : ""),
      )
      w.morale = Math.max(0, w.morale - 4)
    } else if (kind === "note" || kind === "handoff" || kind === "monitoring" || kind === "relapse") {
      say(room, user || nina, detail || title, undefined, kind === "handoff")
      if (kind === "handoff" && room !== "on-call")
        say("on-call", user || nina, detail || title, undefined, true)
    } else if (kind === "ack") {
      say(room, sarah, (user || "On-call") + " picked this up. Please leave the next checkpoint here.")
      credit(user, "ack", "Acknowledged " + id, 5)
    } else if (kind === "resolved") {
      say(
        room,
        nina,
        "Service recovered. Verify a new order in the store, then capture the timeline in the postmortem.",
      )
      say("on-call", jules, "Recovered · " + title + ". I’ll check in with the affected shoppers.")
      if (incident) incident.closed = true
      if (room === w.active) w.active = w.channels.find((c) => c.incident && !c.closed)?.id || ""
      credit(user, "resolved", "Restored service · " + title, 25)
      w.morale = Math.min(100, w.morale + 3)
    } else if (kind === "followup") {
      ticket(
        {
          title,
          description: detail || "Verify the preventive change and record how to reproduce the failure.",
          assignee: user,
          priority: "High",
          label: "Reliability",
          days: 3,
          incident: id,
        },
        nina,
      )
    } else if (kind === "postmortem") {
      say(
        room,
        sarah,
        "Review filed by " + (user || "the team") + ". Let’s track the prevention work on our board.",
      )
      credit(user, "postmortem", "Filed a postmortem · " + title, 20)
    } else if (kind === "deploy" || kind === "rollback" || kind === "review" || kind === "pr") {
      const tag = {
        deploy: "Deployed",
        rollback: "Rolled back",
        review: "Reviewed",
        pr: "Opened a pull request",
      }[kind]
      const summary = tag + " · " + (clean(b.title, 180) || detail || id)
      say("releases", user || alex, summary)
      if (kind === "deploy" || kind === "rollback") w.lastDeploy = summary
      credit(user, kind, summary, { deploy: 15, rollback: 8, review: 8, pr: 5 }[kind])
    } else if (kind === "customer") {
      say("support", jules, title + (detail ? " · " + detail : ""))
      mail(jules, title, detail || "Please check the shopper’s report in #support.")
    } else if (kind === "status") {
      say(room, jules, "Customer update · " + (detail || title))
    } else if (kind === "escalated") {
      say(
        room,
        sarah,
        "The response window has elapsed. Who can take over? Please post a handoff with impact and next steps.",
      )
      w.morale = Math.max(0, w.morale - 3)
    } else return
    save()
  }
  function tick(at: number) {
    if (!Number.isFinite(at)) return
    w.time = at
    let changed = false
    if (at >= w.nextWork) {
      w.nextWork = at + 6 * 3600000
      const tasks = [
        [
          sasha,
          "Compare guest and member totals",
          "Check that sale discounts match the storefront promise for both kinds of shopper.",
          "Feature",
        ],
        [
          alex,
          "Test the last unit on the shelf",
          "Try quantity equal to stock. Record the result and expected behavior in a regression test.",
          "Bug",
        ],
        [
          nina,
          "Rehearse a rollback",
          "Run a practice incident, restore the last known good release and verify a checkout.",
          "Reliability",
        ],
        [
          jules,
          "Trace a shopper’s failed order",
          "Find a failed checkout in the logs and write a short explanation for Support.",
          "Support",
        ],
        [
          sarah,
          "Audit incident handoffs",
          "Check the most recent incident channel. Document the missing owner, impact or next check.",
          "Maintenance",
        ],
      ]
      const [author, title, description, label] = tasks[w.workIndex++ % tasks.length]
      if (!w.tickets.some((t) => t.title === title && t.status !== "Done")) {
        const t = ticket({ title, description, label }, author)
        if (t) say("engineering", author, "Added " + t.id + " · " + title + ". " + description)
      }
      changed = true
    }
    if (at >= w.nextStandup) {
      w.nextStandup = at + day
      const overdue = w.tickets.filter((t) => t.due < at && t.status !== "Done")
      const progress = w.tickets.filter((t) => t.status === "In progress")
      say(
        "engineering",
        sarah,
        "Standup · " +
          progress.length +
          " in progress, " +
          overdue.length +
          " overdue. " +
          (overdue.length
            ? "Let’s unblock " + overdue[0].id + " first."
            : "Drop your biggest blocker in this channel."),
      )
      if (overdue.length) w.morale = Math.max(0, w.morale - 1)
      changed = true
    }
    if (changed) save()
  }
  function snapshot(user: string) {
    const p = profile(user),
      level = levels.filter((l) => l.xp <= p.xp).length
    const inbox = w.inbox
      .filter((m) => !m.privateTo || m.privateTo === user)
      .map((m) => ({ ...m, read: p.read.includes(m.id) }))
    const open = w.tickets.filter((t) => t.status !== "Done")
    return {
      employer: { name, repo, sector, color: company?.color || "#314f7c", campaign, launch },
      people,
      channels: w.channels,
      messages: w.messages
        .filter((m) => !m.privateTo || m.privateTo === user || (m.direct && m.author === user))
        .map((m) => (m.direct && m.privateTo === user ? { ...m, channel: "dm:" + m.author } : m)),
      tickets: w.tickets,
      lanes,
      labels,
      inbox,
      unread: inbox.filter((m) => !m.read).length,
      sprint: w.sprint,
      now: w.time,
      active: w.active,
      model: !!model,
      typing: [...pending].filter((k) => k.startsWith(user + "\n")).map((k) => k.slice(user.length + 1)),
      career: {
        ...levels[level - 1],
        xp: p.xp,
        level,
        levels,
        next: levels[level] || null,
        history: p.history,
        counts: p.counts,
        review: inbox.find((m) => m.subject.startsWith("Performance check-in"))?.text,
      },
      stats: {
        open: open.length,
        mine: open.filter((t) => t.assignee === user).length,
        done: w.tickets.length - open.length,
        overdue: open.filter((t) => t.due < w.time).length,
        morale: w.morale,
      },
    }
  }
  return {
    internCard,
    snapshot,
    action,
    event,
    tick,
    close() {
      save()
      closed = true
    },
  }
}
