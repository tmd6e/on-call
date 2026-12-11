import { generateCompany } from "./company.ts"
import { enroll, internAction, observe, type Journal } from "./internship.ts"
import { newGame, score, type Mode } from "./game.ts"
import { mkdirSync, existsSync, readFileSync, writeFileSync, renameSync } from "node:fs"
import { join } from "node:path"
import { randomBytes, createHash } from "node:crypto"
import { createBusiness } from "./business.ts"
import { createRepo } from "./repo.ts"
import { assist, modelAvailable } from "./copilot.ts"
import { createTeam } from "./team.ts"
import { newSettings, changeSettings, send, type Settings } from "./pager.ts"
export const token = () => randomBytes(24).toString("hex")
export const hash = (s: string) => createHash("sha256").update(s).digest("hex")
type Player = { name: string; key: string; pager: Settings; journal?: Journal }
type Note = { at: number; user: string; text: string }
type Incident = {
  id: string
  title: string
  severity: string
  start: number
  phase: string
  owner: string
  ack: number
  end: number
  escalated: boolean
  healthyAt: number
  updates: Note[]
  timeline: Note[]
  baseline: number
  loss: number
  report?: { cause: string; action: string; user: string }
  source: string
  silent?: boolean
}
type World = {
  seed: number
  game: ReturnType<typeof newGame>
  players: Player[]
  departed?: Player[]
  invites: { key: string; expires: number }[]
  onCall: string
  nextShift: number
  now: number
  speed: number
  incidents: Incident[]
  count: number
  feed: (Note & { kind: string })[]
  nextDrill: number
  random: boolean
  autopilot: boolean
  freeze: boolean
  nextPr: number
}
function required(v: any, n = 300) {
  if (typeof v !== "string" || !v.trim() || v.length > n)
    throw Error("Enter between 1 and " + n + " characters.")
  return v.trim()
}
export function createEngine(dir: string, seed = 1, mode: Mode = "career") {
  mkdirSync(dir, { recursive: true })
  const path = join(dir, "relay.json"),
    start = Date.now()
  const w: World = existsSync(path)
    ? JSON.parse(readFileSync(path, "utf8"))
    : {
        seed,
        game: newGame(mode, start),
        players: [],
        invites: [],
        onCall: "",
        nextShift: start + 86400000,
        now: start,
        speed: 1,
        incidents: [],
        count: 0,
        feed: [],
        nextDrill: start + 10800000,
        random: mode !== "internship" && mode !== "sandbox",
        autopilot: false,
        freeze: false,
        nextPr: start + 1200000,
      }
  const company = generateCompany(w.seed),
    internship = w.game.mode === "internship",
    sandbox = w.game.mode === "sandbox"
  const repo = createRepo(dir, () => w.now, company),
    biz = createBusiness(dir, (input) => repo.evaluate(input), company),
    team = createTeam(dir, company, internship)
  const unlock = (id: string) => {
    if (!internship && !sandbox && !w.game.outcome && !w.game.done.includes(id)) {
      w.game.done.push(id)
      add("goal", "Objective complete · " + id, "Shift lead")
    }
  }
  const grade = () =>
    internship
      ? 0
      : score(
          w.game,
          w.now,
          biz.snapshot().lostRevenue,
          w.incidents.filter((i) => i.escalated).length,
          !!active(),
        )
  let callout: { id: string; user: string; text: string } | undefined
  const save = () => {
    writeFileSync(path + ".new", JSON.stringify(w), { mode: 0o600 })
    renameSync(path + ".new", path)
  }
  function add(kind: string, text: string, user = "Relay") {
    w.feed.unshift({ kind, text, user, at: w.now })
    w.feed.length = Math.min(w.feed.length, 80)
  }
  if (!w.feed.length) {
    add("deploy", "Production running " + repo.snapshot().current, company.name + " CI")
    add("info", "Storefront traffic is live", "Load generator")
  }
  function identify(key: string) {
    return w.players.find((p) => p.key === hash(key))
  }
  function register(name: string, invite: string, bootstrap = false) {
    return addPlayer(name, { invite, bootstrap })
  }
  // Only the room directory admits players after checking the reusable code and lock.
  function admit(name: string, key: string) {
    const returning = key && w.departed?.find((p) => p.key === hash(key))
    if (!returning) return addPlayer(name)
    if (w.players.length >= 8) throw Error("All eight engineer seats are taken.")
    w.departed = w.departed!.filter((p) => p !== returning)
    w.players.push(returning)
    add("person", "Rejoined the engineering team", returning.name)
    save()
    return key
  }
  function releaseGuest(key: string, byName = false) {
    const p = byName ? w.players.find((p) => p.name === key) : identify(key)
    if (!p || w.players[0] === p) throw Error("Only a guest can release a seat.")
    w.players.splice(w.players.indexOf(p), 1)
    const departed = (w.departed ??= [])
    p.pager.enabled = false
    departed.push(p)
    if (w.onCall === p.name) w.onCall = w.players[0].name
    const incident = active()
    if (incident?.owner === p.name) incident.owner = w.onCall
    add("person", "Left the room", p.name)
    save()
    return p.key
  }
  function addPlayer(name: string, invitation?: { invite: string; bootstrap: boolean }) {
    const clean = required(name, 28).replace(/\s+/g, " ")
    if (
      !/^[\p{L}\p{N} ._-]+$/u.test(clean) ||
      [
        "constructor",
        "__proto__",
        "prototype",
        "relay",
        "alex chen",
        "nina patel",
        "sarah park",
        "jules brooks",
        "sasha kim",
        "eli santos",
        "mina shah",
        "taylor reed",
        "dani flores",
        ...w.players.map((p) => p.name.toLowerCase()),
        ...(w.departed || []).map((p) => p.name.toLowerCase()),
      ].includes(clean.toLowerCase())
    )
      throw Error("Choose a different name.")
    if (w.players.length >= 8) throw Error("All eight engineer seats are taken.")
    const key = token()
    if (invitation && (w.players.length || !invitation.bootstrap)) {
      const i = w.invites.findIndex((x) => x.key === hash(invitation.invite) && x.expires > Date.now())
      if (i < 0) throw Error("Ask the host for a fresh invitation.")
      w.invites.splice(i, 1)
    }
    w.players.push({
      name: clean,
      key: hash(key),
      pager: newSettings(),
      journal: internship ? enroll(team, clean, company.timeout, w.now) : undefined,
    })
    if (!w.onCall) w.onCall = clean
    add("person", "Joined the engineering team", clean)
    save()
    return key
  }
  function recover() {
    if (!w.players.length) throw Error("Create the first engineer first.")
    const key = token()
    w.players[0].key = hash(key)
    save()
    return key
  }
  const active = () => (w.incidents[0]?.phase === "resolved" ? undefined : w.incidents[0])
  function emit(kind: string, inc: Incident, user: string, detail: string) {
    inc.timeline.unshift({ at: w.now, user, text: detail })
    add(kind, detail, user)
    team.event(kind, { id: inc.id, title: inc.title, severity: inc.severity, user, detail, at: w.now })
  }
  function page(msg: string, all = false) {
    if (sandbox) return
    for (const p of w.players)
      if ((all || w.onCall === p.name) && p.pager.enabled)
        void send(p.pager, msg)
          .catch(() => {})
          .finally(save)
  }
  function check(source = "Production monitor", remote = false) {
    const b = biz.snapshot()
    let i = active()
    if (!i && b.unhealthy) {
      i = {
        id: "INC-" + String(++w.count).padStart(3, "0"),
        title: b.symptom || "Checkout probe failed",
        severity: b.services.some((s) => s.status === "down") || b.errorRate > 40 ? "SEV-1" : "SEV-2",
        start: w.now,
        phase: "triggered",
        owner: w.onCall,
        ack: 0,
        end: 0,
        escalated: false,
        healthyAt: 0,
        updates: [],
        timeline: [],
        baseline: b.lostRevenue,
        loss: 0,
        source,
        silent: remote,
      }
      w.incidents.unshift(i)
      w.incidents.length = Math.min(100, w.incidents.length)
      emit("incident", i, "Monitor", i.id + " · " + i.title)
      if (!i.silent)
        page(i.severity + " " + i.id + " | " + i.title + ". Acknowledge within 5 simulated minutes.")
    }
    if (!i) return
    i.loss = Math.max(0, b.lostRevenue - i.baseline)
    if (!sandbox && !i.ack && !i.escalated && w.now - i.start >= 300000) {
      i.escalated = true
      emit("escalated", i, "Pager", "No acknowledgement in 5 minutes. Paged the team.")
      if (!i.silent) page("Escalated " + i.id + " | " + i.title, true)
    }
    if (!b.unhealthy && !i.healthyAt) {
      i.healthyAt = w.now
      i.phase = "monitoring"
      emit("monitoring", i, "Monitor", "Probe recovered. Verifying stability for 20 seconds.")
    }
    if (b.unhealthy && i.healthyAt) {
      i.healthyAt = 0
      i.phase = i.ack ? "investigating" : "triggered"
      emit("relapse", i, "Monitor", "Probe failed again. Stability timer reset.")
    }
  }
  function pr(auto: boolean) {
    const change = repo.coworker()
    if (!change) return
    const author = "Alex Chen"
    add("pr", change.message, author)
    team.event("pr", { user: author, title: change.message, at: w.now, detail: change.message })
    if (auto && !w.freeze && !active()) {
      repo.action(
        "repo.review",
        { id: change.pr, decision: "approve", text: "CI passed. Approved for release." },
        "Nina Patel",
      )
      const m = repo.action("repo.merge", { id: change.pr }, author)
      const d = repo.action("repo.deploy", { sha: m.sha }, author)
      add("deploy", d.message, author)
      team.event("deploy", { user: author, title: d.message, at: w.now, detail: d.message })
    }
  }
  function shift(name: string, remote = false) {
    if (!w.players.some((p) => p.name === name)) throw Error("Choose a teammate.")
    w.onCall = name
    w.nextShift = w.now + 86400000
    add("person", name + " is on call", "Rotation")
    const i = active()
    if (i && !i.ack) {
      i.owner = name
      if (!remote && !i.silent) page("On-call handoff | " + i.id + " " + i.title)
    }
  }
  function tick(seconds = 2) {
    if (!w.speed || !w.players.length) return
    const elapsed = Math.min(10, Math.max(0, seconds)) * w.speed
    w.now += elapsed * 1000
    if (w.now >= w.nextShift)
      shift(w.players[(w.players.findIndex((p) => p.name === w.onCall) + 1) % w.players.length].name)
    if (w.random && !active() && ((w.now >= w.game.next && !w.game.outcome) || w.now >= w.nextDrill)) {
      w.game.next = w.game.mode === "chaos" ? w.now + 240000 : Number.MAX_SAFE_INTEGER
      const scenarios = biz.snapshot().scenarios
      w.nextDrill = w.now + (2 + Math.random() * 4) * 3600000
      biz.action(
        "business.inject",
        { id: scenarios[Math.floor(Math.random() * scenarios.length)].id },
        "Simulation",
      )
    }
    if (!internship && !sandbox && w.now >= w.nextPr && !active() && !w.freeze) {
      w.nextPr = w.now + 7200000
      try {
        pr(w.autopilot)
      } catch (e) {
        add("pr", "Release held for human review", company.name + " CI")
      }
    }
    biz.tick(w.now, elapsed)
    if (!internship) team.tick(w.now)
    check()
    grade()
    save()
  }
  function snapshot(p: Player) {
    const { invites, players, departed, nextDrill, nextPr, ...rest } = w
    const journal = p.journal
    const personal = team.snapshot(p.name)
    if (journal) personal.career.rank = journal.finished ? "Internship graduate" : "Engineering intern"
    return {
      ...rest,
      game: journal
        ? {
            ...w.game,
            done: journal.done,
            outcome: journal.finished ? "won" : "",
            finished: journal.finished || 0,
            finalScore: journal.finished ? 800 : 0,
          }
        : w.game,
      journal,
      company,
      callout,
      score: journal ? journal.done.length * 100 : grade(),
      user: p.name,
      host: players[0]?.name === p.name,
      players: players.map((x) => x.name),
      pager: p.pager,
      incidents: w.incidents.map(({ source, ...i }) => ({ ...i, source: i.end ? source : undefined })),
      repo: repo.snapshot(),
      ide: {
        modelAvailable: modelAvailable(),
        workspace: hash(JSON.stringify([dir, w.seed, p.name])).slice(0, 22),
      },
      business: biz.snapshot(),
      team: personal,
    }
  }
  async function action(p: Player, type: string, b: any = {}, remote = false): Promise<any> {
    const u = p.name,
      host = w.players[0] === p,
      i = active()
    if (!b || Array.isArray(b) || typeof b !== "object") throw Error("Invalid request.")
    if (type === "ide.assist")
      return assist(
        {
          repo: repo.snapshot(),
          company,
          journal: p.journal,
          user: u,
          incident: i ? { title: i.title } : undefined,
          check: (files: Record<string, string>) => repo.action("repo.check", { files, replay: true }, u),
        },
        remote ? { ...b, useModel: false } : b,
      )
    let result: any = {}
    if (sandbox && ["test", "pager", "automation"].includes(type))
      throw Error("Phone alerts and automated failures are disabled in Sandbox.")
    if (["invite", "clock", "drill", "automation", "coworker", "business.inject"].includes(type) && !host)
      throw Error("Only the host can do that.")
    if (
      internship &&
      [
        "repo.merge",
        "repo.deploy",
        "repo.rollback",
        "automation",
        "coworker",
        "drill",
        "business.inject",
        "freeze",
      ].includes(type)
    )
      throw Error(
        "Nina owns production during the internship. Work on your review branch and finish the demo instead.",
      )
    if (type === "sandbox.configure") {
      if (!sandbox || !host) throw Error("Only a Sandbox host can change these settings.")
      result = biz.configureSandbox(b.settings, u)
      add("info", "Changed sandbox services · " + result.changes, u)
    } else if (type === "sandbox.deploy" || type === "sandbox.restore") {
      if (!sandbox) throw Error("Start a Sandbox game to use direct deployment.")
      if (type === "sandbox.restore") {
        if (!host) throw Error("Only the host can restore the sandbox.")
        repo.sandbox(null, repo.snapshot().main, u)
        biz.restoreSandbox(u)
        if (i && !biz.snapshot().unhealthy) {
          i.end = w.now
          i.phase = "resolved"
          emit("resolved", i, u, "Reset the sandbox and closed " + i.id)
        }
        result = { message: "Restored the original code, stock and services. History is preserved." }
      } else {
        if (w.freeze) throw Error("Turn off the release freeze before deploying.")
        result = repo.sandbox(b.files, b.base, u)
      }
      add("deploy", result.message, u)
      team.event("deploy", { user: u, title: result.message, detail: result.message, at: w.now })
    } else if (type.startsWith("intern.")) {
      if (!p.journal) throw Error("Start an internship first.")
      result = internAction(p.journal, type, b, u, team, repo, w.now)
    } else if (type === "ping") {
      const text = required(b.text, 100)
      await team.action(
        "team.send",
        { channel: i ? team.snapshot(u).active || "engineering" : "engineering", text },
        u,
        w.players.map((x) => x.name),
        remote,
      )
      callout = { id: token(), text, user: u }
    } else if (type === "invite") {
      const code = token()
      w.invites = w.invites.filter((x) => x.expires > Date.now()).slice(-12)
      w.invites.push({ key: hash(code), expires: Date.now() + 1800000 })
      result = { code }
    } else if (type === "clock") {
      if (![0, 1, 4, 12].includes(b.speed)) throw Error("Invalid clock.")
      w.speed = b.speed
      add("clock", w.speed ? "Clock set to " + w.speed + "×" : "Simulation paused", u)
    } else if (type === "automation") {
      w.random = !!b.random
      w.autopilot = !!b.autopilot
    } else if (type === "freeze") {
      w.freeze = !!b.enabled
      add("deploy", w.freeze ? "Production releases frozen" : "Release freeze lifted", u)
    } else if (type === "shift") {
      if (!host && u !== w.onCall) throw Error("Only the primary or host can hand off.")
      shift(b.name, remote)
    } else if (type === "pager") {
      changeSettings(p.pager, b)
    } else if (type === "test") {
      await send(p.pager, "Test page from " + company.name + ". Your phone is connected to Relay.", true)
    } else if (type === "coworker") {
      pr(false)
    } else if (type === "drill" || type === "business.inject") {
      if (i) throw Error("Resolve the current incident first.")
      if (!w.speed) throw Error("Resume the clock before starting a drill.")
      const scenarios = biz.snapshot().scenarios
      w.game.next = w.game.mode === "chaos" ? w.now + 240000 : Number.MAX_SAFE_INTEGER
      const id = b.id === "surprise" ? scenarios[Math.floor(Math.random() * scenarios.length)].id : b.id
      if (!scenarios.some((s) => s.id === id)) throw Error("Choose a scenario.")
      biz.action("business.inject", { id }, u)
      check("Practice drill")
    } else if (type === "report") {
      const item = w.incidents.find((x) => x.id === b.id && x.end)
      if (!item || item.report) throw Error("Choose a resolved incident without a report.")
      const cause = required(b.cause, 1000),
        action = required(b.action, 250)
      item.report = { cause, action, user: u }
      emit("postmortem", item, u, "Published retrospective for " + item.id)
      team.event("followup", { id: item.id, title: action, user: u, detail: cause, at: w.now })
    } else if (type.startsWith("incident.")) {
      if (!i || i.id !== b.id) throw Error("This incident is no longer active.")
      if (type === "incident.ack") {
        if (i.ack) throw Error("Already acknowledged.")
        i.ack = w.now
        i.owner = u
        if (!i.healthyAt) i.phase = "investigating"
        emit("ack", i, u, "Acknowledged and took command of " + i.id)
      } else if (type === "incident.handoff") {
        if (!w.players.some((x) => x.name === b.name) || !i.ack || (!host && u !== i.owner))
          throw Error("Only the incident lead or host can hand off an acknowledged incident.")
        const note = required(b.note)
        i.owner = b.name
        emit("handoff", i, u, "Handed off to " + i.owner + " · " + note)
      } else if (type === "incident.status") {
        const text = required(b.text, 500)
        i.updates.unshift({ text, user: u, at: w.now })
        emit("status", i, u, text)
      } else if (type === "incident.note") {
        emit("note", i, u, required(b.text, 500))
      } else if (type === "incident.resolve") {
        if (!i.ack || !i.healthyAt || w.now - i.healthyAt < 20000 || biz.snapshot().unhealthy)
          throw Error("Acknowledge and verify 20 seconds of healthy probes first.")
        i.end = w.now
        i.phase = "resolved"
        emit("resolved", i, u, "Resolved " + i.id + " after stable probes")
      } else throw Error("Unknown incident action.")
    } else if (type.startsWith("business.")) {
      result = biz.action(type, b, u)
      if (type === "business.recover") add("repair", "Applied a production mitigation", u)
    } else if (type.startsWith("team.")) {
      result = await team.action(
        type,
        b,
        u,
        w.players.map((x) => x.name),
        remote,
      )
    } else if (type.startsWith("repo.")) {
      if (w.freeze && type === "repo.deploy")
        throw Error("Release freeze in effect. Rollbacks remain available.")
      result = repo.action(type, b, u)
      const kind =
        type === "repo.rollback"
          ? "rollback"
          : result?.deployed
            ? "deploy"
            : type === "repo.review"
              ? "review"
              : "pr"
      if (result?.message && type !== "repo.check") {
        add(kind, result.message, u)
        if (kind !== "pr" || type === "repo.commit")
          team.event(kind, { user: u, title: result.message, detail: result.message, at: w.now })
      }
    } else throw Error("Unknown action.")
    if (p.journal && !type.startsWith("intern.")) observe(p.journal, u, type, b, result, team, repo)
    if (type === "business.order" && result?.status === "paid" && !result.replayed) unlock("order")
    if (type === "repo.deploy" && result.deployed) unlock("release")
    if (type === "incident.resolve") unlock("rescue")
    if (type === "report") unlock("report")
    if (type.startsWith("team.") && w.players.some((x) => team.snapshot(x.name).career.counts.delivery))
      unlock("ticket")
    check("Production monitor", remote)
    grade()
    save()
    return result ?? {}
  }
  return {
    shiftId: dir.split(/[\\/]/).at(-1),
    register,
    admit,
    releaseGuest,
    recover,
    identify,
    snapshot,
    action,
    tick,
    save,
    telemetry: () => biz.snapshot(),
    provider: (ok: boolean) => biz.setProviderOnline(ok),
    get company() {
      return company
    },
    get mode() {
      return w.game.mode
    },
    isHost: (key: string) => !!key && w.players[0]?.key === hash(key),
    get size() {
      return w.players.length
    },
    close() {
      save()
      biz.close()
      team.close()
    },
  }
}
