import { WebSocket } from "ws"
import type { createChannel } from "./channel.ts"

// Explicitly opt game actions in. An internet guest must never inherit a new
// host capability just because it has been added to the HTTP API.
const guestActions = new Set([
  "room.ready",
  "room.leave",
  "ping",
  "shift",
  "report",
  "incident.ack",
  "incident.handoff",
  "incident.status",
  "incident.note",
  "incident.resolve",
  "team.create",
  "team.update",
  "team.verify",
  "team.comment",
  "team.send",
  "team.handoff",
  "team.read",
  "team.sprint",
  "team.review",
  "intern.focus",
  "intern.answer",
  "business.order",
  "business.refund",
  "business.sql",
  "business.recover",
  "repo.check",
  "repo.commit",
  "repo.close",
  "repo.review",
  "repo.request",
  "repo.merge",
  "repo.deploy",
  "repo.rollback",
  "sandbox.deploy",
  "ide.assist",
])

const object = (v: unknown): v is Record<string, any> => !!v && typeof v === "object" && !Array.isArray(v)

function validBody(body: unknown) {
  let budget = 512
  function visit(value: unknown, depth: number): boolean {
    if (--budget < 0 || depth > 10) return false
    if (typeof value === "number") return Number.isFinite(value)
    if (!value || typeof value !== "object") return true
    return Object.entries(value).every(
      ([name, v]) =>
        name.length < 128 && !["__proto__", "prototype", "constructor"].includes(name) && visit(v, depth + 1),
    )
  }
  return object(body) && visit(body, 0)
}

function reason(e: unknown) {
  const message = e instanceof Error ? e.message : ""
  // Never forward OS paths, subprocess diagnostics, or local connection details.
  if (
    !message ||
    (e instanceof Error && "code" in e) ||
    /Git rejected|[a-z]:[\\/]|(?:^|[\s'"])\/\w|https?:|file:|[\r\n]/i.test(message)
  )
    return "The game server could not complete this request."
  return message.slice(0, 350)
}

function limit(maximum: number) {
  let start = Date.now(),
    count = 0
  return (amount = 1) => {
    if (Date.now() - start >= 10000) {
      start = Date.now()
      count = 0
    }
    count += amount
    return count <= maximum
  }
}

// One host-authenticated local socket represents exactly one remote player.
// Never use the host's cookie as a fallback for a missing guest identity.
export function createBridge(
  channel: ReturnType<typeof createChannel>,
  admit: (name: string, credential: string) => string,
  action: (key: string, type: string, body: object, beforeLeave: () => void) => Promise<unknown>,
) {
  const sockets = new Set<WebSocket>()
  const canOpen = limit(32)
  const canWrite = limit(240)
  // These three commands launch Git synchronously. Bound their combined cost
  // across the whole room, even if one player opens several connections.
  const canCommit = limit(16)
  let closed = false
  function open(socket: WebSocket) {
    let key = "",
      stopped = false,
      pending = 0
    const messages = limit(360),
      actions = limit(60),
      bytes = limit(1024 * 1024)
    let queue = Promise.resolve()
    function send(packet: object) {
      if (stopped || socket.readyState !== WebSocket.OPEN) return
      if (socket.bufferedAmount > 2 * 1024 * 1024) {
        socket.terminate()
        return
      }
      socket.send(JSON.stringify(packet))
    }
    function stop(message: string) {
      if (stopped) return
      send({ kind: "error", message })
      stopped = true
      socket.close(4001)
    }
    socket.on("error", () => socket.terminate())
    if (closed || sockets.size >= 12 || !canOpen())
      return stop("Room connections are busy. Try again shortly.")
    sockets.add(socket)
    const timer = setTimeout(() => stop("The guest connection timed out."), 8000)
    timer.unref()
    socket.once("close", () => {
      stopped = true
      clearTimeout(timer)
      sockets.delete(socket)
    })
    socket.on("message", (raw, binary) => {
      if (closed || stopped || socket.readyState !== WebSocket.OPEN) return
      if (binary || !messages()) return stop("Invalid message or too many requests.")
      const text = raw.toString()
      const size = Buffer.byteLength(text)
      if (size > (key ? 128000 : 1024) || !bytes(size)) return stop("The guest request is too large.")
      let packet
      try {
        packet = JSON.parse(text)
      } catch {
        return stop("Invalid guest message.")
      }
      if (!object(packet)) return stop("Expected a guest message.")
      if (!key) {
        const { kind, name, token = "" } = packet
        if (
          kind !== "join" ||
          typeof name !== "string" ||
          !/^[\p{L}\p{N} ._-]{1,28}$/u.test(name.trim()) ||
          typeof token !== "string" ||
          (token !== "" && !/^[a-f0-9]{48}$/.test(token))
        )
          return stop("Enter a valid player name and guest session.")
        if (channel.size >= 40) return stop("The room has too many connections.")
        try {
          key = admit(name, token)
        } catch (e) {
          return stop(reason(e))
        }
        clearTimeout(timer)
        // connect() immediately broadcasts a snapshot, so this must be first.
        send({ kind: "joined", token: key })
        channel.connect(socket, key, false, true)
        return
      }
      if (packet.kind === "move") {
        const { x, z, yaw } = packet
        if ([x, z, yaw].every(Number.isFinite) && Math.abs(yaw) < 1e4) channel.move(socket, { x, z, yaw })
        return
      }
      const { kind, id, type, body } = packet
      if (kind !== "action" || typeof id !== "string" || !/^[\w.:/-]{1,96}$/.test(id))
        return stop("Expected a move or an action with a request ID.")
      const fail = (error: string) => send({ kind: "result", id, error })
      if (!actions() || !canWrite() || pending >= 8) return fail("Too many requests. Try again shortly.")
      if (typeof type !== "string" || !guestActions.has(type))
        return fail("This action is reserved for the host or unavailable to internet guests.")
      if (!validBody(body)) return fail("Invalid action body.")
      if (["repo.commit", "repo.merge", "sandbox.deploy"].includes(type) && !canCommit())
        return fail("The repository is busy. Try again in a few seconds.")
      pending++
      queue = queue
        .then(async () => {
          if (closed || stopped || socket.readyState !== WebSocket.OPEN) return
          const done = (value: unknown) => send({ kind: "result", id, value: value ?? {} })
          const result = await action(key, type, body, () => done({}))
          if (type !== "room.leave") done(result)
        })
        .catch((e) => fail(reason(e)))
        .finally(() => pending--)
    })
  }
  function close() {
    closed = true
    for (const socket of sockets) socket.close(4001)
    sockets.clear()
  }
  return { open, close }
}
