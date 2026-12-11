import { test, type TestContext } from "node:test"
import { strict as assert } from "node:assert"
import { mkdtempSync, rmSync } from "node:fs"
import { join } from "node:path"
import { createTeam } from "./team.ts"
import { generateCompany } from "./company.ts"

function setup(t: TestContext) {
  // A developer's optional live model settings must never be used by tests.
  const original = process.env.TEAM_MODEL_URL
  delete process.env.TEAM_MODEL_URL
  const dir = mkdtempSync(join(process.cwd(), ".team-test-"))
  const team = createTeam(dir)
  t.after(() => {
    team.close()
    if (original !== undefined) process.env.TEAM_MODEL_URL = original
    rmSync(dir, { recursive: true, force: true, maxRetries: 3 })
  })
  const act = (type: string, b: object, user = "Jo") =>
    team.action("team." + type, b, user, ["Jo", "Lee", "Rob"])
  return { team, dir, act, view: (name = "Jo") => team.snapshot(name) }
}

test("ownership, review, XP and board state persist. Reopening does not farm XP", (t) => {
  const { team, dir, act, view } = setup(t)
  const id = "PAR-107"
  act("update", { id, status: "In progress" })
  assert.equal(view().stats.mine, 1)
  act("comment", { id, text: "Order verified" })
  act("update", { id, status: "In review" })
  assert.equal(view().tickets[0].comments.at(-1)?.author, "Nina Patel")
  act("update", { id, status: "Done" })
  const xp = view().career.xp
  assert.ok(xp > 0)
  assert.equal(view("Lee").career.xp, 0)
  act("update", { id, status: "In progress" })
  act("update", { id, status: "Done" })
  assert.equal(view().career.xp, xp)
  team.close()
  const copy = createTeam(dir)
  assert.equal(copy.snapshot("Jo").career.xp, xp)
  assert.equal(copy.snapshot("Jo").tickets[0].status, "Done")
  copy.close()
})

test("direct chats stay private, coworker replies use only the sender’s history", (t) => {
  const { act, view } = setup(t)
  act("send", { channel: "dm:Lee", text: "Meet after standup?" })
  assert.equal(view("Lee").messages.at(-1)?.channel, "dm:Jo")
  assert.equal(view().messages.at(-1)?.channel, "dm:Lee")
  assert.ok(!view("Rob").messages.some((m) => m.text.includes("Meet after")))
  assert.throws(() => act("send", { channel: "dm:Nobody", text: "Hi" }), /Channel/)
  act("send", { channel: "dm:Nina Patel", text: "I checked order 420" })
  act("send", { channel: "dm:Nina Patel", text: "Please remember my last message" })
  assert.match(view().messages.at(-1)!.text, /order 420/)
  act("send", { channel: "dm:Nina Patel", text: "What did I say earlier?" }, "Lee")
  assert.ok(!view("Lee").messages.some((m) => m.text.includes("order 420")))
  act("send", { channel: "engineering", text: "@Alex can you check this?" })
  assert.equal(view("Rob").messages.at(-1)?.author, "Alex Chen")
})

test("an incident creates a room, handoff and assigned preventive work", (t) => {
  const { team, view } = setup(t)
  const data = { id: "INC-123", user: "Jo", title: "Payment timeout", severity: "SEV-1" }
  team.event("incident", data)
  team.event("incident", data)
  assert.equal(view().channels.filter((c) => c.incident === data.id).length, 1)
  team.event("ack", data)
  team.event("handoff", { ...data, detail: "Lee is checking the slow response." })
  assert.equal(view().messages.filter((m) => m.handoff).length, 2)
  team.event("resolved", data)
  team.event("postmortem", data)
  team.event("followup", { ...data, title: "Cover slow responses", detail: "Test a payment taking 900 ms." })
  assert.equal(view().active, "")
  assert.ok(view().channels.find((c) => c.incident === data.id)?.closed)
  assert.equal(view().tickets[0].assignee, "Jo")
  assert.equal(view().tickets[0].incident, "INC-123")
  assert.equal(view().career.xp, 50)
})

test("reviews, promotions and read receipts are private. Clock drives proactive work", (t) => {
  const { team, view, act } = setup(t)
  const n = view().tickets.length
  team.tick(view().now + 86400000)
  assert.equal(view().tickets.length, n + 1)
  for (let k = 1; k <= 7; k++) team.event("deploy", { user: "Jo", title: "Change " + k })
  assert.equal(view().career.level, 2)
  act("review", {})
  assert.match(view().career.review!, /7 releases/)
  assert.equal(view("Rob").career.review, undefined)
  act("read", { all: true })
  assert.equal(view().unread, 0)
  assert.ok(view("Rob").unread > 0)
  assert.throws(() => act("create", { title: " " }), /Enter some text/)
})

test("seeded jobs generate distinct, evidence-gated onboarding cards with matching store data", (t) => {
  const titles = new Set<string>()
  for (const seed of [0, 1, 2]) {
    const dir = mkdtempSync(join(process.cwd(), ".team-test-"))
    const company = generateCompany(seed)
    const team = createTeam(dir, company)
    t.after(() => {
      team.close()
      rmSync(dir, { recursive: true, force: true, maxRetries: 3 })
    })
    const initial = team.snapshot("Jo")
    const card = initial.tickets[0]
    titles.add(card.title)
    assert.match(initial.inbox[0].subject, new RegExp(company.name))
    assert.ok(initial.inbox[0].text.includes(card.id))
    assert.ok(initial.inbox[0].text.includes(company.repo))
    assert.ok(card.challenge)
    assert.throws(() => team.action("team.update", { id: card.id, status: "Done" }, "Jo"), /verify/)
    assert.throws(() => team.action("team.verify", { id: card.id, answer: -1 }, "Jo"), /match/)
    const answer = [company.discount, company.timeout, company.products[0][2]][seed]
    team.action("team.verify", { id: card.id, answer }, "Jo")
    team.action("team.update", { id: card.id, status: "Done" }, "Jo")
    assert.equal(team.snapshot("Jo").career.xp, 8)
    assert.equal(team.snapshot("Lee").tickets[0].verifiedBy, "Jo")
  }
  assert.equal(titles.size, 3)
})

test("assignments notify their owner and reject unknown names", (t) => {
  const { act, view } = setup(t)
  const id = "PAR-105"
  assert.throws(() => act("update", { id, assignee: "Unknown" }), /current teammate/)
  act("update", { id, assignee: "Lee" })
  assert.match(view("Lee").inbox[0].subject, /PAR-105/)
  assert.doesNotMatch(view("Rob").inbox[0].subject, /PAR-105/)
})

test("model requests use only the selected conversation and fall back on endpoint failures", async (t) => {
  const dir = mkdtempSync(join(process.cwd(), ".team-test-"))
  const url = process.env.TEAM_MODEL_URL,
    name = process.env.TEAM_MODEL
  const restore = (key: string, value?: string) => {
    if (value === undefined) delete process.env[key]
    else process.env[key] = value
  }
  process.env.TEAM_MODEL_URL = "https://example.invalid/chat/completions"
  process.env.TEAM_MODEL = "test"
  const team = createTeam(dir)
  restore("TEAM_MODEL_URL", url)
  restore("TEAM_MODEL", name)
  t.after(() => {
    team.close()
    rmSync(dir, { recursive: true, force: true, maxRetries: 3 })
  })
  const bodies: string[] = []
  t.mock.method(globalThis, "fetch", async (_url: string, options: RequestInit) => {
    bodies.push(String(options.body))
    if (bodies.length === 3) throw new Error("network unavailable")
    return Response.json({ choices: [{ message: { content: "Example reply" } }] })
  })
  const send = async (user: string, text: string) => {
    team.action("team.send", { channel: "dm:Nina Patel", text }, user)
    await new Promise((r) => setImmediate(r))
    return team.snapshot(user).messages.at(-1)?.text
  }
  assert.equal(await send("Jo", "Order 3819?"), "Example reply")
  assert.equal(await send("Lee", "How is the queue?"), "Example reply")
  assert.doesNotMatch(bodies[1], /3819/)
  assert.match((await send("Lee", "How are the logs?"))!, /checkout/)
})
