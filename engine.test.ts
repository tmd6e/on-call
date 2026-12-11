import { test } from "node:test"
import assert from "node:assert/strict"
import { mkdtempSync, rmSync } from "node:fs"
import { join } from "node:path"
import { createEngine } from "./engine.ts"
import { newGame, score } from "./game.ts"
import { gradeQuery } from "./interview.ts"
import { newSettings, quiet, send } from "./pager.ts"
test("Interview grades executed queries on multiple order sets", () => {
  assert.equal(
    gradeQuery(2, "SELECT id FROM orders WHERE status='paid' and amount>=4000 order by id;").ok,
    true,
  )
  assert.equal(gradeQuery(2, "SELECT id FROM orders WHERE id=2 OR id=8 order by id").ok, false)
  assert.throws(() => gradeQuery(2, "SELECT id FROM orders WHERE status='paid'; DELETE FROM orders"))
})
test("Quiet hours, opt-in, rate limit and explicit manual test", async () => {
  const p = newSettings()
  p.zone = "UTC"
  assert(quiet(p, new Date("2026-02-01T23:00Z")))
  assert(!quiet(p, new Date("2026-02-01T09:00Z")))
  await assert.rejects(send(p, "off"))
  p.enabled = true
  let count = 0
  const fake = async (url: any) => {
    assert.equal(url, "https://ntfy.sh/" + p.topic)
    count++
    return new Response("ok")
  }
  await send(p, "hello", true, fake)
  await assert.rejects(send(p, "hello", true, fake))
  assert.equal(count, 1)
  assert.equal(p.last, "Accepted by ntfy")
})
test("Quota score locks on win or incomplete shift", () => {
  const g = newGame("shift", 5000)
  g.done = ["order", "rescue", "ticket", "release"]
  assert.equal(score(g, 6000, 0, 0, true), 1000)
  assert.equal(g.outcome, "")
  assert.equal(score(g, 6000, 0, 0, false), 2799)
  assert.equal(g.outcome, "won")
  assert.equal(score(g, 9999999, 90000, 99, true), 2799)
  const loss = newGame("chaos", 0)
  score(loss, 901000, 0, 0, false)
  assert.equal(loss.outcome, "lost")
})
test("Two people share a game, get the same failure, coordinate and earn objectives across saves", async (t) => {
  const dir = mkdtempSync(join(process.cwd(), ".relay-sim-"))
  let e = createEngine(dir, 183, "shift")
  t.after(() => {
    e.close()
    rmSync(dir, { recursive: true, force: true, maxRetries: 3 })
  })
  const key = e.register("Taylor", "", true),
    p = e.identify(key)!
  const invite = await e.action(p, "invite", {})
  const other = e.register("Casey", invite.code),
    q = e.identify(other)!
  assert.throws(() => e.register("Pat", invite.code))
  await assert.rejects(e.action(q, "clock", { speed: 0 }))
  assert.notEqual(p.pager.topic, q.pager.topic)
  const snap = () => e.snapshot(e.identify(key)!)
  const begin = snap()
  await e.action(p, "business.order", { id: 1, quantity: 1, key: "game-order-0001" })
  assert(snap().game.done.includes("order"))
  await e.action(p, "clock", { speed: 12 })
  e.tick(8)
  const i = snap().incidents[0]
  assert(i)
  assert(e.snapshot(q).business.unhealthy)
  await e.action(q, "incident.ack", { id: i.id })
  await e.action(q, "incident.status", { id: i.id, text: "We're investigating." })
  await e.action(q, "incident.handoff", { id: i.id, name: "Taylor", note: "Check the service chart." })
  assert.equal(snap().incidents[0].owner, "Taylor")
  await assert.rejects(e.action(p, "incident.resolve", { id: i.id }))
  await e.action(p, "business.recover", { id: snap().business.activeFault })
  e.tick(3)
  await e.action(p, "incident.resolve", { id: i.id })
  await e.action(p, "report", { id: i.id, cause: "Capacity", action: "Create a dedicated capacity alarm" })
  assert(snap().team.tickets.some((x) => x.title === "Create a dedicated capacity alarm"))
  const task = snap().team.tickets.find((x) => x.title === "Create a dedicated capacity alarm")!
  await e.action(p, "team.update", { id: task.id, status: "In review" })
  await e.action(p, "team.update", { id: task.id, status: "Done" })
  assert.equal(snap().game.outcome, "won")
  e.close()
  e = createEngine(dir)
  assert.equal(snap().company.name, begin.company.name)
  assert.equal(snap().incidents[0].phase, "resolved")
  assert.equal(snap().game.outcome, "won")
})
test("Coworker change causes an actual incident, freeze blocks deploy, rollback recovers", async (t) => {
  const dir = mkdtempSync(join(process.cwd(), ".relay-ci-"))
  const e = createEngine(dir, 2969)
  t.after(() => {
    e.close()
    rmSync(dir, { recursive: true, force: true, maxRetries: 3 })
  })
  const p = e.identify(e.register("Ellis", "", true))!
  await e.action(p, "coworker")
  const id = e.snapshot(p).repo.prs[0].id
  await e.action(p, "repo.review", { id, decision: "approve", text: "Ship it." })
  const r = await e.action(p, "repo.merge", { id })
  await e.action(p, "freeze", { enabled: true })
  await assert.rejects(e.action(p, "repo.deploy", { sha: r.sha }))
  await e.action(p, "freeze", { enabled: false })
  await e.action(p, "repo.deploy", { sha: r.sha })
  assert(e.snapshot(p).business.unhealthy)
  assert.equal(e.snapshot(p).incidents.length, 1)
  await e.action(p, "clock", { speed: 12 })
  for (let i = 0; i < 3; i++) e.tick(10)
  assert(e.snapshot(p).incidents[0].escalated)
  await e.action(p, "repo.rollback", {})
  assert.equal(e.snapshot(p).business.unhealthy, false)
})
