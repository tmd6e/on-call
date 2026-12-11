import { test } from "node:test"
import assert from "node:assert/strict"
import { mkdtempSync, rmSync } from "node:fs"
import { join } from "node:path"
import { createRooms } from "./rooms.ts"
import { createEngine } from "./engine.ts"
import { scenarios } from "./business.ts"

const input = { roomName: "Green team", name: "Taylor", mode: "career", seed: 4 }
const fresh = () => mkdtempSync(join(process.cwd(), ".rooms-test-"))
const nothing = () => ""
function options() {
  const enabled = new Set<string>()
  return {
    origin: "http://localhost:3210",
    localOnly: true,
    lanAvailable: true,
    lanOrigin: "http://test",
    async toggle(id: string, value: boolean) {
      if (value) enabled.add(id)
      else enabled.delete(id)
    },
    isShared: (id: string) => enabled.has(id),
  }
}
test("Two simultaneous rooms isolate sessions, clocks, code, business faults and reconnects", async (t) => {
  const dir = fresh(),
    network = options()
  let rooms = createRooms(dir, network)
  t.after(() => {
    rooms.close()
    rmSync(dir, { recursive: true, force: true, maxRetries: 3 })
  })
  const a = rooms.create(input),
    b = rooms.create({ ...input, roomName: "Red team" })
  const alpha = rooms.access(a.id, a.key)!,
    beta = rooms.access(b.id, b.key)!
  assert.equal(rooms.access(b.id, a.key), undefined)
  assert.equal(rooms.access(a.id, a.key, true), undefined)
  assert.equal(rooms.mine(nothing).length, 0)
  assert.equal(rooms.mine(() => a.key).length, 1)
  assert.notEqual(alpha.room.code, beta.room.code)
  const code = alpha.room.code
  const guest = rooms.join({ code: code.toLowerCase(), name: "Robin" }, nothing)
  assert.throws(() => rooms.join({ code, name: "Drew" }, nothing, true), /not found/)
  await assert.rejects(alpha.action(guest.key, "room.lan", { enabled: true }), /host/)
  await alpha.action(a.key, "room.lan", { enabled: true })
  assert.equal(rooms.access(a.id, guest.key, true), alpha)
  assert.equal(rooms.access(b.id, b.key, true), undefined)
  await alpha.action(a.key, "room.lan", { enabled: false })
  assert.equal(rooms.access(a.id, guest.key, true), undefined)
  await assert.rejects(alpha.action(a.key, "clock", { speed: 0 }), /start/)
  await assert.rejects(alpha.action(guest.key, "room.start"), /host/)
  await assert.rejects(alpha.action(guest.key, "room.lock", { locked: true }), /host/)
  await alpha.action(guest.key, "room.ready", { ready: true })
  const snap = () => alpha.channel.snapshot(a.key)! as any
  assert.deepEqual(snap().room.ready, ["Robin"])
  await alpha.action(a.key, "room.lock", { locked: true })
  assert.throws(() => rooms.join({ code, name: "New" }, nothing), /locked/)
  assert.deepEqual(
    rooms.join({ code, name: "New" }, () => guest.key),
    guest,
  )
  await alpha.action(a.key, "room.start")
  await alpha.action(a.key, "drill", { id: "worker" })
  assert.equal(snap().business.unhealthy, true)
  assert.equal(beta.channel.snapshot(b.key)!.business.unhealthy, false)
  assert.equal(beta.channel.snapshot(b.key)!.players.length, 1)
  const time = snap().now
  rooms.tick(2)
  assert.equal(snap().now, time, "Empty room must sleep")
  await alpha.action(a.key, "shift", { name: "Robin" })
  await alpha.action(guest.key, "room.leave")
  assert.equal(rooms.access(a.id, guest.key), undefined)
  assert.equal(snap().onCall, "Taylor")
  assert.equal(snap().departed, undefined)
  assert.throws(() => rooms.join({ code, name: "Robin" }, () => guest.key), /locked/)
  await alpha.action(a.key, "room.lock", { locked: false })
  assert.throws(() => rooms.join({ code, name: "Robin" }, nothing), /different/)
  assert.deepEqual(
    rooms.join({ code, name: "Robin" }, () => guest.key),
    guest,
  )
  for (let i = 0; i < 6; i++) rooms.join({ code, name: "Guest " + i }, nothing)
  assert.throws(() => rooms.join({ code, name: "Overflow" }, nothing), /eight/)
  await alpha.action(a.key, "room.leave")
  rooms.close()
  rooms = createRooms(dir, options())
  const again = rooms.access(a.id, a.key)!
  assert(again.room.started)
  assert.equal(again.room.code, code)
  assert.equal(again.channel.snapshot(guest.key)!.players.length, 8)
  assert(again.channel.snapshot(guest.key)!.business.unhealthy)
  assert(again.engine.isHost(a.key))
  await assert.rejects(again.action(a.key, "sandbox.restore"), /Sandbox/)
})

test("Sandbox allows code faults and five service outages with instant recovery and no quota or external pages", async (t) => {
  const dir = fresh()
  const engine = createEngine(dir, 738, "sandbox")
  t.after(() => {
    engine.close()
    rmSync(dir, { recursive: true, force: true, maxRetries: 3 })
  })
  const key = engine.register("Maya", "", true)
  const host = engine.identify(key)!
  const guest = engine.identify(engine.admit("Finn", ""))!
  const snap = () => engine.snapshot(host)
  const original = snap().repo.files["checkout.ts"]
  assert.equal(snap().random, false)
  await assert.rejects(engine.action(guest, "sandbox.restore"), /host/)
  await assert.rejects(engine.action(host, "test"), /disabled/)
  await assert.rejects(engine.action(host, "pager", { enabled: true }), /disabled/)
  await assert.rejects(engine.action(host, "automation", { random: true }), /disabled/)
  const files = {
    "checkout.ts":
      'import type { Order } from "./order.ts"\nexport function paymentTimeout(order: Order): number { return 1 }',
  }
  await engine.action(guest, "sandbox.deploy", { files, base: snap().repo.main })
  assert(snap().business.unhealthy)
  assert.equal(snap().incidents[0].phase, "triggered")
  await engine.action(host, "sandbox.restore")
  assert.equal(snap().repo.files["checkout.ts"], original)
  assert(!snap().business.unhealthy)
  assert.equal(snap().incidents[0].phase, "resolved")
  for (const { id } of scenarios) {
    await engine.action(host, "drill", { id })
    assert.equal(snap().business.activeFault, id)
    assert(snap().business.unhealthy)
    await engine.action(host, "sandbox.restore")
    assert.equal(snap().business.activeFault, null)
    assert(!snap().business.unhealthy)
  }
  engine.tick(5)
  assert.equal(snap().incidents.length, scenarios.length + 1)
  await assert.rejects(engine.action(guest, "sandbox.configure", { settings: { worker_enabled: 0 } }), /host/)
  await assert.rejects(
    engine.action(host, "sandbox.configure", { settings: { worker_enabled: 0, pool_size: -4 } }),
    /whole number/,
  )
  assert.equal(snap().business.runtime.worker_enabled, 1)
  await engine.action(host, "sandbox.configure", { settings: { held_connections: 30, worker_enabled: 0 } })
  assert.equal(snap().business.activeFault, "pool")
  await engine.action(host, "sandbox.configure", { settings: { held_connections: 2 } })
  assert.equal(snap().business.activeFault, "worker")
  await engine.action(host, "sandbox.restore")
  assert(!snap().business.unhealthy)
  assert.equal(snap().score, 0)
  assert.equal(snap().game.outcome, "")
  assert.deepEqual(snap().game.done, [])
})
