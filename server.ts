import { createHmac } from "node:crypto"
import { gradeQuery } from "./interview.ts"
import { rules, type Mode } from "./game.ts"
import { createServer, type RequestListener, type IncomingMessage } from "node:http"
import type { Duplex } from "node:stream"
import { createRooms } from "./rooms.ts"
import { createChannel } from "./channel.ts"
import { createSharing } from "./lan.ts"
import { readFileSync, existsSync, statSync, mkdirSync, writeFileSync } from "node:fs"
import { resolve, extname, join, sep } from "node:path"
import { WebSocketServer } from "ws"
import { createEngine, token } from "./engine.ts"
import { startInfra } from "./stack.ts"
const host = process.env.HOST_BIND || "127.0.0.1",
  port = Number(process.env.PORT || 3210)
const local = ["127.0.0.1", "localhost", "::1"].includes(host)
const root = resolve("out"),
  dir = resolve(process.env.RELAY_DATA || "data")
const publicUrl = process.env.PUBLIC_URL ? new URL(process.env.PUBLIC_URL) : null
if (!existsSync(join(root, "index.html"))) throw Error("Run npm run build first.")
mkdirSync(dir, { recursive: true })
const recoveryFile = join(dir, "host-key.txt")
if (!existsSync(recoveryFile)) writeFileSync(recoveryFile, token(), { mode: 0o600 })
const ownerKey = readFileSync(recoveryFile, "utf8").trim()
const nonce = token()
const signature = createHmac("sha256", ownerKey)
  .update("stop:" + nonce)
  .digest("hex")
const manifest = join(dir, "saves.json")
type Slot = { id: string; company: string; mode: Mode; at: number; seed: number }
const slots: Slot[] = existsSync(manifest) ? JSON.parse(readFileSync(manifest, "utf8")) : []
let engine: ReturnType<typeof createEngine>
let infra: ReturnType<typeof startInfra> | undefined
function load(slot: Slot) {
  const next = createEngine(join(dir, slot.id), slot.seed, slot.mode)
  infra?.close()
  engine?.close()
  engine = next
  infra = startInfra(engine)
}
if (slots.length) load(slots[0])
function switchGame(b: any) {
  const known = slots.find((x) => x.id === b.save)
  if (b.save && !known) throw Error("Unknown save.")
  if (known && known === slots[0]) throw Error("Already playing this shift.")
  if (
    !known &&
    (!Object.hasOwn(rules, b.mode) ||
      !Number.isInteger(b.seed) ||
      b.seed < 0 ||
      b.seed > 4294967295 ||
      typeof b.name !== "string" ||
      !/^[\p{L}\p{N} ._-]{1,28}$/u.test(b.name.trim()))
  )
    throw Error("Choose a valid player name and game mode.")
  const slot = known || { id: token().slice(0, 16), company: "", mode: b.mode, seed: b.seed, at: Date.now() }
  const next = createEngine(join(dir, slot.id), slot.seed, slot.mode)
  let key: string
  try {
    key = known ? next.recover() : next.register(b.name, "", true)
  } catch (e) {
    next.close()
    throw e
  }
  solo.close()
  infra?.close()
  engine?.close()
  engine = next
  infra = startInfra(engine)
  if (known) slots.splice(slots.indexOf(known), 1)
  slot.company = engine.company.name
  slots.unshift(slot)
  writeFileSync(manifest, JSON.stringify(slots))
  return key
}
const allowed = new Set(["127.0.0.1:" + port, "localhost:" + port, publicUrl?.host].filter(Boolean))
const accept = (req: IncomingMessage) =>
  sharing.isLan(req)
    ? sharing.accept(req)
    : allowed.has(req.headers.host) &&
      (!req.headers.origin ||
        req.headers.origin ===
          (publicUrl && req.headers.host === publicUrl.host
            ? publicUrl.origin
            : "http://" + req.headers.host))
const session = (req: any) => req.headers.cookie?.match(/(?:^|;\s*)relay=([a-f0-9]{48})/)?.[1] || ""
const mime: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css",
  ".js": "text/javascript",
  ".woff2": "font/woff2",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".json": "application/json",
}
const ws = new WebSocketServer({ noServer: true, perMessageDeflate: true, maxPayload: 512 })
const bridgeWS = new WebSocketServer({ noServer: true, maxPayload: 128000 })
// The signaling endpoint is selected by the installation, never by a room invitation.
function onlineConfig(canRelay: boolean) {
  const config: {
    signal?: string
    localSignal?: boolean
    turn?: { urls: string[]; username: string; credential: string }
  } = {}
  if (canRelay && process.env.ON_CALL_TURN_URLS) {
    const urls = process.env.ON_CALL_TURN_URLS.split(",").map((s) => s.trim())
    const username = process.env.ON_CALL_TURN_USERNAME,
      credential = process.env.ON_CALL_TURN_CREDENTIAL
    if (
      !username ||
      !credential ||
      urls.some(
        (url) => !/^turns?:(?:[a-z\d.-]+|\[[a-f\d:]+\])(?::\d{1,5})?(?:\?transport=(?:tcp|udp))?$/i.test(url),
      )
    )
      throw Error("Check the TURN addresses and credentials in your game server settings.")
    config.turn = { urls, username, credential }
  }
  const override = process.env.ON_CALL_SIGNAL
  if (!override) return config
  const url = new URL(override)
  const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)
  if (
    (url.protocol !== "https:" && !(url.protocol === "http:" && loopback)) ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  )
    throw Error("Use a secure signaling URL or loopback.")
  return { ...config, signal: url.href, localSignal: loopback }
}
const solo = createChannel(() => engine)
const roomCookie = (req: IncomingMessage) => (id: string) => {
  if (!/^[a-f0-9]{24}$/.test(id)) return ""
  return (
    req.headers.cookie?.match(new RegExp("(?:^|;\\s*)relay_room_" + id + "=([a-f0-9]{48})(?:;|$)"))?.[1] || ""
  )
}
const buckets = new Map<string, number[]>()
function rate(ip: string, limit: number) {
  const now = Date.now(),
    hits = (buckets.get(ip) || []).filter((t) => t > now - 10000)
  if (hits.length >= limit) throw Error("Too many requests. Try again in a few seconds.")
  hits.push(now)
  buckets.set(ip, hits)
}
const handle: RequestListener = async (req, res) => {
  const json = (code: number, value: any) => {
    res.writeHead(code, { "Content-Type": "application/json", "Cache-Control": "no-store" })
    res.end(JSON.stringify(value))
  }
  try {
    res.setHeader("X-Content-Type-Options", "nosniff")
    res.setHeader("X-Frame-Options", "DENY")
    res.setHeader("Referrer-Policy", "no-referrer")
    if (!accept(req))
      return json(403, { error: "Unrecognized host or origin. Set PUBLIC_URL for multiplayer." })
    const url = new URL(req.url || "/", "http://localhost")
    if (url.pathname.startsWith("/api/")) {
      const lan = sharing.isLan(req)
      const id = url.searchParams.get("room")
      const cookie = roomCookie(req)
      const key = id !== null ? cookie(id) : lan ? "" : session(req)
      const room = id !== null ? rooms.access(id, key, lan) : undefined
      const p = id !== null ? room?.engine.identify(key) : lan ? undefined : engine?.identify(key)
      if (!lan && req.method === "GET" && url.pathname === "/api/online/config")
        return json(200, onlineConfig(local && !!room?.engine.isHost(key)))
      if (req.method === "GET" && url.pathname === "/api/rooms/mine")
        return json(200, rooms.mine(cookie, lan))
      if (req.method === "GET" && url.pathname === "/api/state" && (id !== null || lan))
        return json(
          200,
          room?.channel.snapshot(key) || {
            login: true,
            first: false,
            guestOnly: lan,
            roomMissing: id !== null,
          },
        )
      if (lan && url.pathname !== "/api/rooms/join" && !(id && url.pathname === "/api/action"))
        return json(403, { error: "Join a shared room to play." })
      if (id !== null && url.pathname !== "/api/action") return json(404, { error: "Unknown room route." })
      if (req.method === "GET" && url.pathname === "/api/health")
        return json(200, { game: "on-call", ready: true, nonce })
      if (req.method === "GET" && url.pathname === "/api/state") {
        if (!p)
          return json(200, {
            login: true,
            first: !engine,
            auto: local && !publicUrl && !engine,
            company: engine?.company.name,
          })
        return json(200, solo.snapshot(key))
      }
      if (req.method !== "POST" || !req.headers["content-type"]?.startsWith("application/json"))
        return json(405, { error: "JSON POST required." })
      rate(req.socket.remoteAddress + ":" + (!p ? "auth" : key), p ? 70 : 15)
      const chunks = []
      let size = 0
      for await (const chunk of req) {
        size += chunk.length
        if (size > 128000) throw Error("Request too large.")
        chunks.push(chunk)
      }
      const b = JSON.parse(Buffer.concat(chunks).toString())
      if (url.pathname === "/api/rooms/create" || url.pathname === "/api/rooms/join") {
        const creating = url.pathname === "/api/rooms/create"
        if (creating) {
          if (lan || ((!local || publicUrl) && !engine?.isHost(key)))
            throw Error("Sign in as the server host to create rooms here.")
          rate(req.socket.remoteAddress + ":create", 4)
        }
        const result = creating ? rooms.create(b) : rooms.join(b, cookie, lan)
        res.setHeader(
          "Set-Cookie",
          "relay_room_" +
            result.id +
            "=" +
            result.key +
            "; HttpOnly; SameSite=Strict; Path=/; Max-Age=31536000" +
            (publicUrl?.protocol === "https:" ? "; Secure" : ""),
        )
        return json(200, { id: result.id })
      }
      if (id !== null) {
        if (!room || !p || !rooms.access(id, key, lan)) return json(401, { error: "Join this room first." })
        if (typeof b.type !== "string") throw Error("Unknown action.")
        return json(200, await room.action(key, b.type, b.body))
      }
      if (url.pathname === "/api/stop" && local && !publicUrl && b.signature === signature) {
        json(200, { saved: true })
        setTimeout(shutdown, 100)
        return
      }
      if (url.pathname === "/api/interview") return json(200, gradeQuery(b.seed >>> 0, b.query))
      if (url.pathname === "/api/saves" && engine?.isHost(key)) return json(200, slots)
      if (url.pathname === "/api/session" || url.pathname === "/api/game") {
        const owner = typeof b.code === "string" && b.code === ownerKey
        let k: string
        if (!engine) {
          if (!(local && !publicUrl) && !owner) throw Error("Use the host key to create the first game.")
          k = switchGame(b)
        } else if (url.pathname === "/api/game") {
          if (!engine.isHost(key)) throw Error("Only the host can switch games.")
          k = switchGame(b)
        } else {
          k = owner ? engine.recover() : engine.register(b.name, String(b.code || ""), false)
        }
        res.setHeader(
          "Set-Cookie",
          "relay=" +
            k +
            "; HttpOnly; SameSite=Strict; Path=/; Max-Age=31536000" +
            (publicUrl?.protocol === "https:" ? "; Secure" : ""),
        )
        json(200, { ok: true })
        solo.push()
        return
      }
      if (!p) return json(401, { error: "Invite required." })
      if (url.pathname !== "/api/action" || typeof b.type !== "string") throw Error("Unknown route.")
      const result = await engine.action(p, b.type, b.body)
      json(200, result)
      solo.push()
      return
    }
    if (req.method !== "GET" && req.method !== "HEAD") return json(405, { error: "Read only." })
    const path = resolve(
      root,
      "." + (url.pathname === "/" ? "/index.html" : decodeURIComponent(url.pathname)),
    )
    if (!path.startsWith(root + sep) || !existsSync(path) || !statSync(path).isFile())
      return json(404, { error: "Not found" })
    if (url.pathname === "/Join-On-Call.html")
      res.setHeader("Content-Disposition", 'attachment; filename="Join On Call.html"')
    res.setHeader("Content-Type", mime[extname(path)] || "application/octet-stream")
    res.setHeader(
      "Cache-Control",
      url.pathname.startsWith("/_next/static/") ? "public, max-age=31536000, immutable" : "no-cache",
    )
    res.end(req.method === "HEAD" ? undefined : readFileSync(path))
  } catch (e: any) {
    if (!res.headersSent) json(400, { error: String(e.message || "Invalid input").slice(0, 400) })
  }
}
function upgrade(req: IncomingMessage, socket: Duplex, head: Buffer) {
  try {
    if (!accept(req)) return void socket.destroy()
    const url = new URL(req.url || "/", "http://localhost")
    if (url.pathname === "/bridge") {
      const target = url.searchParams.get("room")
      if (!target || sharing.isLan(req) || !req.headers.origin || bridgeWS.clients.size >= 100)
        return void socket.destroy()
      const credential = roomCookie(req)(target)
      const room = rooms.access(target, credential)
      if (!room?.engine.isHost(credential)) return void socket.destroy()
      bridgeWS.handleUpgrade(req, socket, head, (s) => room.bridge(s))
      return
    }
    if (url.pathname !== "/live") return void socket.destroy()
    const id = url.searchParams.get("room"),
      lan = sharing.isLan(req)
    const key = id !== null ? roomCookie(req)(id) : session(req)
    const channel =
      id !== null ? rooms.access(id, key, lan)?.channel : !lan && engine?.identify(key) ? solo : undefined
    if (!channel || channel.size >= 40) return void socket.destroy()
    ws.handleUpgrade(req, socket, head, (s) => channel.connect(s, key, lan))
  } catch {
    socket.destroy()
  }
}
const server = createServer(handle)
server.on("upgrade", upgrade)
const sharing = createSharing(local, port, publicUrl, handle, upgrade)
const rooms = createRooms(dir, sharing)
const timer = setInterval(() => {
  try {
    engine?.tick(2)
    solo.push()
    infra?.sample()
    rooms.tick(2)
  } catch (e) {
    console.error("Tick failed", e)
  }
}, 2000)
server.listen(port, host, () => {
  if (process.env.RELAY_OPEN === "1" && process.platform === "win32" && local)
    void import("node:child_process").then(({ execFile }) =>
      execFile("rundll32.exe", ["url.dll,FileProtocolHandler", "http://localhost:" + port], {
        windowsHide: true,
      }),
    )
  console.log("On Call · " + (publicUrl?.origin || "http://localhost:" + port) + " · data " + dir)
  if (!local || publicUrl) console.log("First sign-in requires the key stored in " + recoveryFile)
})
function shutdown() {
  clearInterval(timer)
  solo.close()
  for (const client of bridgeWS.clients) client.terminate()
  rooms.close()
  sharing.close()
  server.close()
  infra?.close()
  engine?.close()
  process.exit(0)
}
process.once("SIGINT", shutdown)
process.once("SIGTERM", shutdown)
