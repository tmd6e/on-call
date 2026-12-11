import { test } from "node:test"
import assert from "node:assert/strict"
import { mkdtempSync, rmSync } from "node:fs"
import { join } from "node:path"
import { createEngine } from "./engine.ts"

test("First week is personal, practice-gated and untimed, including a save reload", async (t) => {
  const dir = mkdtempSync(join(process.cwd(), ".intern-week-"))
  let e = createEngine(dir, 7, "internship")
  t.after(() => {
    e.close()
    rmSync(dir, { force: true, recursive: true, maxRetries: 3 })
  })
  const a = e.register("Max", "", true)
  const run = (type: string, body: any = {}) => e.action(e.identify(a)!, type, body)
  const snap = (key = a) => e.snapshot(e.identify(key)!)
  const guest = e.register("Robin", (await run("invite")).code)
  const ticket = snap().journal!.ticket
  assert.notEqual(ticket, snap(guest).journal!.ticket)
  assert.equal(snap().team.career.rank, "Engineering intern")
  assert.equal(snap().random, false)
  await assert.rejects(run("intern.answer", { topic: "scope", answer: 1 }))
  await assert.rejects(run("intern.answer", { topic: "demo", note: "I did not complete anything yet." }))
  await assert.rejects(run("repo.deploy"))
  await assert.rejects(run("repo.merge"))
  await assert.rejects(run("drill", { id: "pool" }))
  await run("team.update", { id: ticket, status: "In progress" })
  assert.equal((await run("intern.answer", { topic: "scope", answer: 2 })).passed, false)
  assert.equal(snap().journal!.day, 1)
  await run("intern.answer", { topic: "scope", answer: 1 })
  assert.equal(snap().journal!.day, 2)
  assert.equal(snap(guest).journal!.day, 1)
  assert(!snap(guest).team.inbox.some((x) => x.subject.includes("Day 2")))
  const order = { id: 1, quantity: 1, key: "receipt-101" }
  const receipt = await run("business.order", order)
  assert(!snap().journal!.evidence.retry)
  await run("clock", { speed: 12 })
  e.tick(10)
  assert((await run("business.order", order)).replayed)
  await run("intern.answer", { topic: "retry", answer: 2 })
  await run("business.sql", { query: "SELECT id FROM orders ORDER BY id DESC LIMIT 1" })
  assert(!snap().journal!.evidence.sql)
  await run("business.sql", { query: "SELECT id,status,amount,trace FROM orders WHERE id=" + receipt.id })
  await run("intern.answer", { topic: "sql", answer: 0 })
  assert.equal(snap().journal!.day, 3)
  await run("team.send", {
    channel: "dm:Nina Patel",
    text: "The replay kept the same receipt for order #" + receipt.id + ". How do we test a timeout?",
  })
  await run("intern.answer", { topic: "mentor", answer: 1 })
  assert(snap().team.inbox.some((x) => x.subject.includes("Midpoint feedback")))
  await run("intern.answer", { topic: "read", answer: snap().company.timeout })
  const original = snap().repo.files
  const files = {
    ...original,
    "checkout.ts": original["checkout.ts"].replace(
      /const baseMs = \d+/,
      "const baseMs = " + snap().journal!.target,
    ),
  }
  await run("repo.check", { files: original, replay: true })
  assert(!snap().journal!.evidence.test)
  await run("repo.check", { files, replay: true })
  await run("intern.answer", { topic: "test", answer: 2 })
  const pr = await run("repo.commit", { files, title: "Give checkout 100 ms more" })
  await run("repo.request", { id: pr.pr })
  await run("intern.answer", { topic: "review", answer: 0 })
  assert.equal(snap().journal!.day, 5)
  await run("intern.answer", {
    topic: "demo",
    note: "Track p95 and failed payments on a small pilot before making the release general.",
  })
  assert.equal(snap().team.tickets.find((t) => t.id === ticket)!.status, "Done")
  assert.equal(snap().game.outcome, "won")
  assert.equal(snap(guest).game.outcome, "")
  assert.equal(snap(guest).score, 0)
  e.close()
  e = createEngine(dir)
  assert.equal(snap().journal!.done.length, 8)
  assert.equal(snap().score, 800)
  assert.equal(snap().repo.current, snap().repo.main)
  assert.equal(snap().repo.production["checkout.ts"], original["checkout.ts"])
  assert.equal(snap(guest).journal!.done.length, 0)
})
test("Internship actions cannot change a regular career save", async (t) => {
  const dir = mkdtempSync(join(process.cwd(), ".intern-other-"))
  const e = createEngine(dir, 5, "career")
  t.after(() => {
    e.close()
    rmSync(dir, { force: true, recursive: true, maxRetries: 3 })
  })
  const p = e.identify(e.register("Morgan", "", true))!
  await assert.rejects(e.action(p, "intern.answer", { topic: "scope", answer: 1 }))
  assert(!e.snapshot(p).journal)
  assert.equal(e.snapshot(p).team.career.rank, "Junior Engineer")
})
