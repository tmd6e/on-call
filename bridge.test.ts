import assert from "node:assert/strict"
import { EventEmitter } from "node:events"
import { mkdtempSync, readFileSync, rmSync } from "node:fs"
import { join } from "node:path"
import { test, type TestContext } from "node:test"
import { setImmediate } from "node:timers/promises"
import { WebSocket } from "ws"
import { hash, token } from "./engine.ts"
import { createRooms } from "./rooms.ts"

// The socket boundary is in memory. These tests never listen on a port or
// contact the discovery service. The room, engine, SQLite and Git are real.
class Wire extends EventEmitter {
  frames: any[] = []
  readyState: number = WebSocket.OPEN
  bufferedAmount = 0
  sequence = 0
  get socket() {
    return this as unknown as WebSocket
  }
  send(text: string) {
    assert.equal(this.readyState, WebSocket.OPEN, "Sent a message after closing the connection")
    this.frames.push(JSON.parse(text))
  }
  close() {
    if (this.readyState === WebSocket.CLOSED) return
    this.readyState = WebSocket.CLOSED
    this.emit("close")
  }
  terminate() {
    this.close()
  }
  receive(value: any) {
    this.emit("message", Buffer.from(JSON.stringify(value)), false)
  }
  async act(type: string, body: unknown = {}) {
    const id = "req-" + ++this.sequence
    this.receive({ kind: "action", id, type, body })
    await setImmediate()
    const result = this.frames.find((f) => f.kind === "result" && f.id === id)
    assert(result, "Missing reply to " + type)
    return result
  }
  get latest() {
    return this.frames.filter((f) => f.room).at(-1)
  }
}
type Room = NonNullable<ReturnType<ReturnType<typeof createRooms>["access"]>>
function dial(room: Room, name: string, credential?: string) {
  const peer = new Wire()
  room.bridge(peer.socket)
  peer.receive({ kind: "join", name, token: credential })
  return peer
}
function denied(peer: Wire, pattern: RegExp) {
  assert.equal(peer.readyState, WebSocket.CLOSED)
  assert.equal(peer.frames.length, 1)
  assert.equal(peer.frames[0].kind, "error")
  assert.match(peer.frames[0].message, pattern)
}
const config = { name: "Morgan", roomName: "Red pandas", mode: "career", seed: 66 }
function fixture(t: TestContext, mode = "career") {
  const dir = mkdtempSync(join(process.cwd(), ".bridge-test-"))
  const sharing = {
    origin: "http://loopback.test:3019",
    localOnly: true,
    lanAvailable: true,
    lanOrigin: "http://private-server.test:3020",
    isShared: () => true,
    async toggle() {
      assert.fail("A guest changed the network configuration")
    },
  }
  let rooms = createRooms(dir, sharing)
  const owner = rooms.create({ ...config, mode })
  const room = rooms.access(owner.id, owner.key)!
  t.after(() => {
    rooms.close()
    rmSync(dir, { recursive: true, force: true, maxRetries: 3 })
  })
  return {
    dir,
    room,
    rooms,
    owner,
    sharing,
    restart() {
      rooms.close()
      rooms = createRooms(dir, sharing)
      return rooms.access(owner.id, owner.key)!
    },
  }
}

test("bridge requires a scoped guest session and never exposes the host, LAN or another room's data", async (t) => {
  const { room, rooms, owner, dir, sharing } = fixture(t)
  const second = rooms.create({ ...config, roomName: "Private second game", seed: 511 })
  const other = rooms.access(second.id, second.key)!
  const lan = rooms.join({ name: "Casey", code: room.room.code }, () => "", true)
  const observer = new Wire()
  room.channel.connect(observer.socket, owner.key)
  const waiting = new Wire()
  room.bridge(waiting.socket)
  room.channel.push()
  assert.deepEqual(waiting.frames, [])
  waiting.receive({ kind: "action", type: "room.start", id: "spoof", body: {} })
  denied(waiting, /guest|player/i)
  for (const key of [owner.key, lan.key, second.key, token()]) denied(dial(room, "Sam", key), /session/i)
  assert.equal(room.engine.size, 2)
  await room.action(owner.key, "room.start")
  const secret = "private-note-for-casey-only"
  await room.action(owner.key, "team.send", { channel: "dm:Casey", text: secret })
  const peer = dial(room, "Sam")
  const first = peer.frames[0]
  assert.deepEqual(Object.keys(first).sort(), ["kind", "token"])
  assert.equal(first.kind, "joined")
  assert.match(first.token, /^[a-f0-9]{48}$/)
  assert.equal(peer.frames[1].user, "Sam")
  const key = first.token
  assert(!room.engine.isHost(key))
  assert.equal(rooms.access(owner.id, key), undefined)
  assert.equal(rooms.access(owner.id, key, true), undefined)
  assert.deepEqual(
    rooms.mine(() => key),
    [],
  )
  assert.throws(() => rooms.join({ name: "Sam", code: room.room.code }, () => key, true), /internet/i)
  denied(dial(other, "Sam", key), /session/i)
  assert.equal(other.engine.size, 1)
  const state = peer.latest
  assert.equal(state.host, false)
  assert.equal(state.room.remote, true)
  assert.deepEqual(state.pager, { enabled: false })
  assert(!state.repo.origin)
  assert(!state.team.model && !state.ide.modelAvailable)
  assert.equal(state.room.id, owner.id)
  assert.equal(state.room.host, "Morgan")
  for (const field of [
    "code",
    "origin",
    "localOnly",
    "lanAvailable",
    "lanEnabled",
    "members",
    "remoteGuests",
  ])
    assert(!Object.hasOwn(state.room, field))
  assert.equal(observer.latest.room.code, room.room.code)
  assert.equal(observer.latest.room.origin, sharing.lanOrigin)
  assert.equal(observer.latest.host, true)
  assert(observer.latest.team.messages.some((m: any) => m.text === secret))
  assert.deepEqual(observer.latest.online, ["Morgan", "Sam"])
  const data = JSON.stringify(peer.frames.slice(1))
  for (const privateValue of [
    owner.key,
    lan.key,
    key,
    hash(key),
    secret,
    observer.latest.pager.topic,
    room.engine.identify(key)!.pager.topic,
    room.room.code,
    sharing.origin,
    sharing.lanOrigin,
    second.id,
    other.room.name,
    observer.latest.repo.origin,
    dir,
  ])
    assert(!data.includes(privateValue))
  for (const file of [join(dir, "rooms.json"), join(dir, "rooms", owner.id, "relay.json")]) {
    const persisted = readFileSync(file, "utf8")
    assert(!persisted.includes(key))
    assert(persisted.includes(hash(key)))
  }
})

test("bridge shares readiness, movement and reconnects, preserves active seats under lock and acknowledges leave before close", async (t) => {
  const { room, owner, restart } = fixture(t)
  const host = new Wire()
  room.channel.connect(host.socket, owner.key)
  const peer = dial(room, "Remy")
  const key = peer.frames[0].token
  assert.match((await peer.act("team.send", { channel: "engineering", text: "Hi" })).error, /start/i)
  assert.deepEqual((await peer.act("room.ready", { ready: true })).value, {})
  assert.deepEqual(host.latest.room.ready, ["Remy"])
  peer.receive({ kind: "move", x: 1, z: 2, yaw: 1 })
  assert.deepEqual(room.channel.snapshot(owner.key)!.positions, {})
  await room.action(owner.key, "room.lock", { locked: true })
  denied(dial(room, "Late"), /locked/i)
  peer.close()
  assert.deepEqual(host.latest.room.ready, [])
  assert.deepEqual(host.latest.online, ["Morgan"])
  const back = dial(room, "Remy", key)
  assert.equal(back.frames[0].token, key)
  assert.equal(back.latest.room.locked, true)
  await room.action(owner.key, "room.start")
  assert.equal(back.latest.room.started, true)
  back.receive({ kind: "move", x: 94, z: 1, yaw: 0 })
  assert.deepEqual(room.channel.snapshot(owner.key)!.positions, {})
  back.receive({ kind: "move", x: 1, z: 2, yaw: 0.5, name: "Morgan" })
  assert.deepEqual(host.frames.at(-1).movement, { Remy: { x: 1, z: 2, yaw: 0.5 } })
  host.receive({ x: 0, z: 0, yaw: 1.2 })
  assert.deepEqual(back.frames.at(-1).movement.Morgan, { x: 0, z: 0, yaw: 1.2 })
  const reloaded = restart()
  const resumed = dial(reloaded, "Remy", key)
  assert.equal(resumed.latest.room.locked, true)
  assert.equal(resumed.latest.user, "Remy")
  const left = await resumed.act("room.leave")
  assert.deepEqual(left.value, {})
  assert.equal(left, resumed.frames.at(-1))
  assert.equal(resumed.readyState, WebSocket.CLOSED)
  assert.equal(reloaded.engine.size, 1)
  assert.equal(reloaded.channel.size, 0)
  denied(dial(reloaded, "Remy", key), /locked/i)
  await reloaded.action(owner.key, "room.lock", { locked: false })
  const invited = dial(reloaded, "Remy", key)
  assert.equal(invited.latest.user, "Remy")
  assert.equal(invited.frames[0].token, key)
  for (let i = 0; i < 6; i++) assert.equal(dial(reloaded, "Seat " + i).frames[0].kind, "joined")
  denied(dial(reloaded, "Overflow"), /eight/i)
  assert.equal(reloaded.engine.size, 8)
})

test("guest game actions run locally with no access to host controls, real models or notification services", async (t) => {
  const settings = {
    TEAM_MODEL_URL: "https://example.invalid",
    TEAM_MODEL: "dummy",
    CODE_MODEL_URL: "https://example.invalid",
    CODE_MODEL: "dummy",
  }
  for (const [name, value] of Object.entries(settings)) {
    const previous = process.env[name]
    process.env[name] = value
    t.after(() => {
      if (previous === undefined) delete process.env[name]
      else process.env[name] = previous
    })
  }
  const outbound = t.mock.method(globalThis, "fetch", async () => {
    throw Error("No outgoing requests allowed.")
  })
  const { room, owner, rooms } = fixture(t)
  const peer = dial(room, "Sage")
  const local = room.channel.snapshot(owner.key)!
  assert(local.team.model && local.ide.modelAvailable)
  assert(!peer.latest.team.model && !peer.latest.ide.modelAvailable)
  for (const type of [
    "room.start",
    "room.lock",
    "room.lan",
    "room.join",
    "invite",
    "clock",
    "automation",
    "drill",
    "pager",
    "test",
    "repo.sync",
    "sandbox.configure",
    "sandbox.restore",
    "business.inject",
    "game",
    "stop",
    "freeze",
    "unknown",
  ]) {
    const reply = await peer.act(type, { enabled: true, locked: true, name: "Morgan", key: owner.key })
    assert.match(reply.error, /host|unavailable/i)
    assert(!reply.value)
  }
  assert(!room.room.started && !room.room.locked)
  await room.action(owner.key, "room.start")
  const message = await peer.act("team.send", {
    channel: "dm:Nina Patel",
    text: "Please help me debug checkout?",
  })
  assert(message.value.ok)
  assert.deepEqual((await peer.act("ping", { text: "Help?" })).value, {})
  const help = await peer.act("ide.assist", {
    mode: "ask",
    file: "checkout.ts",
    prompt: "Explain checkout",
    useModel: true,
  })
  assert.equal(help.value?.source, "local")
  const order = await peer.act("business.order", {
    id: peer.latest.business.products[0].id,
    quantity: 1,
    key: "test-guest",
  })
  assert.equal(order.value.status, "paid")
  const customer = await peer.act("business.sql", {
    query: "select id from orders where id=" + order.value.id,
  })
  assert.deepEqual(customer.value.rows, [{ id: order.value.id }])
  assert((await peer.act("business.sql", { query: "ATTACH DATABASE 'other' AS secret" })).error)
  await room.action(owner.key, "pager", { enabled: true, from: 0, to: 0, zone: "UTC" })
  const broken = await peer.act("business.sql", {
    query: "UPDATE runtime SET value=30 WHERE key='held_connections'",
    confirm: true,
  })
  assert.equal(broken.value.changes, 1)
  assert(peer.latest.business.unhealthy)
  assert.equal(peer.latest.incidents[0].phase, "triggered")
  await room.action(owner.key, "clock", { speed: 12 })
  for (let i = 0; i < 3; i++) rooms.tick(10)
  assert(peer.latest.incidents[0].escalated)
  assert.equal(outbound.mock.callCount(), 0)
})

test("remote sandbox code follows policy validation and updates the shared checkout", async (t) => {
  const { room, owner } = fixture(t, "sandbox")
  const peer = dial(room, "Kai")
  const initial = peer.latest.repo
  const checkout = (value: string) => ({
    "checkout.ts": initial.files["checkout.ts"].replace(/const baseMs = \d+/, "const baseMs = " + value),
  })
  const deploy = (value: string) => peer.act("sandbox.deploy", { base: initial.main, files: checkout(value) })
  assert.match((await deploy("25")).error, /start/i)
  await room.action(owner.key, "room.start")
  assert.match((await deploy("globalThis.process")).error, /checkout[.]ts|unsupported/i)
  assert.equal(peer.latest.repo.main, initial.main)
  const check = await peer.act("repo.check", { files: checkout("25"), replay: true })
  assert(check.value.replay.length && check.value.checks.some((c: any) => !c.passed))
  const release = await deploy("25")
  assert(release.value.deployed)
  const local = room.channel.snapshot(owner.key)!
  assert.equal(local.repo.current, release.value.sha)
  assert(local.business.unhealthy)
  assert.equal(peer.latest.repo.main, local.repo.main)
  assert(!peer.latest.repo.origin && local.repo.origin)
  assert.match((await deploy("400")).error, /reload|moved/i)
  await room.action(owner.key, "sandbox.restore")
  assert(!peer.latest.business.unhealthy)
  assert.deepEqual(peer.latest.repo.production, initial.files)
})

test("bridge caps unauthenticated connections, closes malformed requests and limits action floods", async (t) => {
  const { room } = fixture(t)
  t.mock.timers.enable({ apis: ["setTimeout"] })
  const pending = Array.from({ length: 13 }, () => {
    const w = new Wire()
    room.bridge(w.socket)
    return w
  })
  denied(pending.pop()!, /busy/i)
  t.mock.timers.tick(8100)
  for (const w of pending) denied(w, /timed out/i)
  assert.equal(room.engine.size, 1)
  for (const [value, binary] of [
    ["{", false],
    ["[]", false],
    ["{}", true],
    [" ".repeat(1025), false],
  ] as const) {
    const w = new Wire()
    room.bridge(w.socket)
    w.emit("message", Buffer.from(value), binary)
    denied(w, /guest|message|large/i)
  }
  const peer = dial(room, "Luca")
  for (const body of [
    null,
    [],
    JSON.parse('{"__proto__":{"host":true}}'),
    { ready: [[[[[[[[[[[[[true]]]]]]]]]]]]] },
  ])
    assert.match((await peer.act("room.ready", body)).error, /body/i)
  assert.deepEqual(peer.latest.room.ready, [])
  for (let i = 0; i < 64; i++) peer.receive({ kind: "action", id: String(i), type: "clock", body: {} })
  assert.match(peer.frames.at(-1).error, /too many/i)
  peer.receive({ kind: "action", id: "big", type: "ping", body: { text: "x".repeat(128000) } })
  assert.equal(peer.readyState, WebSocket.CLOSED)
  assert.match(peer.frames.at(-1).message, /too large/i)
})

test("moderation is host-only, bans persist and local codes expire", async (t) => {
  const { room, rooms, owner, restart } = fixture(t)
  const old = room.room.code
  const guest = dial(room, "Alex"),
    token = guest.frames[0].token
  for (const type of ["room.ban", "room.kick", "room.rotate"])
    assert.match((await guest.act(type, { name: "Morgan" })).error, /host/)
  await assert.rejects(room.action(owner.key, "room.kick", { name: "Morgan" }))
  await room.action(owner.key, "room.rotate")
  assert.notEqual(room.room.code, old)
  assert.throws(() => rooms.join({ name: "Other", code: old }, () => ""), /not found/)
  await room.action(owner.key, "room.kick", { name: "Alex" })
  assert.equal(guest.readyState, WebSocket.CLOSED)
  const again = dial(room, "Alex", token)
  assert.equal(again.frames[0].kind, "joined")
  await room.action(owner.key, "room.ban", { name: "Alex" })
  assert.equal(again.readyState, WebSocket.CLOSED)
  const next = restart()
  denied(dial(next, "Other"), /locked/)
  await next.action(owner.key, "room.lock", { locked: false })
  denied(dial(next, "Other", token), /banned/)
})
