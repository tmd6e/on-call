// Run against a separate test bundle, e.g. ON_CALL_BUILD=../internet-test-build.
// Each browser can reach only its own fresh game and the local PeerJS fixture.
import assert from "node:assert/strict"
import { spawn } from "node:child_process"
import { createHmac } from "node:crypto"
import { once } from "node:events"
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs"
import { createServer } from "node:net"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { setTimeout as wait } from "node:timers/promises"
import { chromium } from "playwright-core"
import { startSignal } from "./internet-signal.mjs"

const build = resolve(process.env.ON_CALL_BUILD || "../internet-test-build")
assert(
  existsSync(join(build, "game.mjs")) && existsSync(join(build, "out", "index.html")),
  "Set ON_CALL_BUILD to a fresh test bundle containing game.mjs and out/index.html.",
)
const executablePath = process.env.CHROMIUM_PATH || "C:/Program Files/Google/Chrome/Application/chrome.exe"
assert(existsSync(executablePath), "Set CHROMIUM_PATH to a Chromium executable.")
const run = mkdtempSync(resolve(process.env.ON_CALL_TEST_OUTPUT || tmpdir(), "internet-ui-"))
console.log("Internet smoke evidence:", run)
const games = [],
  clients = [],
  events = [],
  errors = [],
  diagnostics = []
let browser, signal
const roomName = "Split Horizon"
const hostName = "Jo Host"
const guestName = "Mika Guest"
const button = (scope, name) =>
  scope
    .getByRole("button", { name, exact: typeof name === "string" })
    .filter({ visible: true })
    .first()
const input = (page, label) => page.getByLabel(label, { exact: true }).filter({ visible: true }).first()
const office = (client) => client.page.locator(".officewrap .ofc canvas").first()
const internetCode = (client) =>
  client.page.locator("[data-internet-code], .rm-internet-code").filter({ visible: true }).first()
const event = (label, info = {}) => {
  events.push({ label, ...info })
  console.log(label, JSON.stringify(info))
}
async function until(label, probe, timeout = 16000) {
  const start = Date.now()
  while (Date.now() - start < timeout) {
    const found = await probe()
    if (found) return found
    await wait(140)
  }
  throw Error("Timed out waiting for " + label)
}
async function reserve(role) {
  const socket = createServer()
  socket.listen(0, "127.0.0.1")
  await once(socket, "listening")
  const port = socket.address().port
  const data = join(run, role + "-save")
  mkdirSync(data)
  const game = { role, data, socket, port, origin: "http://127.0.0.1:" + port, stderr: "", stdout: "" }
  games.push(game)
  return game
}
async function launch(game) {
  const env = { ...process.env }
  for (const key of Object.keys(env)) {
    if (
      /^(PUBLIC_URL|LAN.*|RELAY_.*|ON_CALL_.*|REDIS_URL|PAYMENT_PROBE|METRICS_PORT|DATABASE_URL|TEAM_MODEL.*|CODE_MODEL.*|OPENAI_.*|LLM_.*)$/i.test(
        key,
      )
    )
      delete env[key]
  }
  Object.assign(env, {
    PORT: String(game.port),
    HOST_BIND: "127.0.0.1",
    RELAY_DATA: game.data,
    RELAY_OPEN: "0",
    ON_CALL_SIGNAL: signal.origin,
  })
  await new Promise((done) => game.socket.close(done))
  const child = (game.child = spawn(process.execPath, ["game.mjs"], {
    env,
    cwd: build,
    windowsHide: true,
    stdio: ["ignore", "pipe", "pipe"],
  }))
  child.stdout.on("data", (chunk) => {
    game.stdout += chunk
  })
  child.stderr.on("data", (chunk) => {
    game.stderr += chunk
  })
  await until(
    game.role + " scratch server",
    () => {
      if (child.exitCode !== null)
        throw Error(game.role + " exited before startup. " + game.stderr.slice(-600))
      return game.stdout.includes(game.data) && game.stdout.includes(":" + game.port)
    },
    22000,
  )
  game.announced = true
  const config = await (
    await fetch(game.origin + "/api/online/config", { signal: AbortSignal.timeout(4000) })
  ).json()
  assert(config.localSignal && config.signal === signal.origin + "/", "Test server ignored local signaling")
}
async function stop(game) {
  if (game.socket.listening) game.socket.close()
  const child = game.child
  if (!child || child.exitCode !== null) return
  if (game.announced) {
    try {
      const health = await (
        await fetch(game.origin + "/api/health", { signal: AbortSignal.timeout(1500) })
      ).json()
      const key = readFileSync(join(game.data, "host-key.txt"), "utf8").trim()
      const signature = createHmac("sha256", key)
        .update("stop:" + health.nonce)
        .digest("hex")
      await fetch(game.origin + "/api/stop", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ signature }),
        signal: AbortSignal.timeout(1500),
      })
      if (child.exitCode === null) await Promise.race([once(child, "exit"), wait(2200)])
    } catch {}
  }
  if (child.exitCode === null) child.kill()
}

// Keep PeerJS's capability probe offline, too. It constructs a temporary
// connection with public defaults and closes it without negotiating. Fail if
// an actual negotiated connection was given any nonlocal ICE configuration.
function observeRTC() {
  const connections = []
  window.RTCPeerConnection = new Proxy(window.RTCPeerConnection, {
    construct(target, args) {
      const config = args[0] || {}
      const hadServers = Boolean(config.iceServers?.length)
      const connection = Reflect.construct(target, [{ ...config, iceServers: [] }, ...args.slice(1)])
      connections.push({ connection, hadServers })
      return connection
    },
  })
  window.__testConnections = async () => {
    const result = []
    for (const { connection, hadServers } of connections) {
      if (connection.connectionState !== "connected") continue
      const stats = await connection.getStats()
      const channels = [...stats.values()].filter(
        (item) => item.type === "data-channel" && item.state === "open",
      )
      for (const channel of channels)
        result.push({
          hadServers,
          sent: channel.bytesSent,
          received: channel.bytesReceived,
          sentMessages: channel.messagesSent,
          receivedMessages: channel.messagesReceived,
        })
    }
    return result
  }
}
async function player(game, name, width, height) {
  const context = await browser.newContext({ viewport: { width, height }, serviceWorkers: "block" })
  const allowed = [game.origin, signal.origin]
  const allowedWS = allowed.map((origin) => origin.replace(/^http/, "ws"))
  await context.addInitScript(observeRTC)
  await context.route("**/*", (route) => {
    const url = new URL(route.request().url())
    if (allowed.includes(url.origin)) return route.continue()
    errors.push(game.role + " tried HTTP outside its game or signaling fixture: " + url.origin)
    return route.abort()
  })
  const ports = [game.port, new URL(signal.origin).port].join("|")
  await context.routeWebSocket(new RegExp("^(?!ws://127[.]0[.]0[.]1:(?:" + ports + ")/)"), (socket) => {
    errors.push(game.role + " tried an external or cross-game socket")
    socket.close()
  })
  const page = await context.newPage()
  const client = { ...game, name, context, page }
  clients.push(client)
  page.setDefaultTimeout(18000)
  page.on("pageerror", (e) => errors.push(game.role + " page exception: " + e.message))
  page.on("websocket", (ws) => {
    const url = new URL(ws.url())
    if (!allowedWS.includes(url.origin)) errors.push(game.role + " unexpected socket origin")
    diagnostics.push([game.role, "ws", url.pathname])
  })
  page.on("response", (response) => {
    const url = new URL(response.url())
    if (url.pathname.startsWith("/api/") || url.origin === signal.origin || response.status() >= 400)
      diagnostics.push([game.role, response.request().method(), url.pathname, response.status()])
    if (response.status() >= 400 && url.pathname !== "/api/state")
      errors.push(game.role + " HTTP " + response.status() + " " + url.pathname)
    if (
      game.role === "guest" &&
      ["/api/rooms/join", "/api/rooms/create", "/api/action"].includes(url.pathname)
    )
      errors.push("Internet guest sent a room operation to its own local game: " + url.pathname)
  })
  page.on("console", (message) => {
    if (["error", "warning"].includes(message.type()) && !/WebGL|GPU stall/i.test(message.text()))
      diagnostics.push([
        game.role,
        message.type(),
        message
          .text()
          .replace(/[A-Za-z0-9_-]{32,}/g, "…")
          .slice(0, 280),
      ])
  })
  await page.goto(game.origin)
  await button(page, "Join room").waitFor()
  return client
}
async function capture(client, label) {
  await client.page.waitForTimeout(220)
  const dimensions = await client.page.evaluate(() => ({
    width: innerWidth,
    height: innerHeight,
    content: document.documentElement.scrollWidth,
  }))
  event(label, dimensions)
  await client.page.screenshot({ path: join(run, label + ".png"), animations: "disabled" })
  assert(dimensions.content <= dimensions.width + 2, label + " overflows the viewport")
}
async function state(host) {
  const response = await host.context.request.get(
    host.origin + "/api/state?room=" + encodeURIComponent(host.room),
  )
  assert(response.ok(), "Could not read host state")
  const s = await response.json()
  assert.equal(s.user, hostName)
  assert.equal(s.host, true)
  assert.equal(s.room.name, roomName)
  assert.equal(s.room.lanEnabled, false, "Internet play unexpectedly enabled LAN hosting")
  return s
}
async function present(host) {
  return until("both participants in the host's room", async () => {
    const s = await state(host)
    return (
      s.players.length === 2 &&
      [hostName, guestName].every((n) => s.online.includes(n) && s.players.includes(n)) &&
      s
    )
  })
}
async function rtc(label) {
  const data = await until(label + " bidirectional RTC data", async () => {
    const results = await Promise.all(
      clients.map(({ page }) => page.evaluate(() => window.__testConnections())),
    )
    const connected = results.map((rows) => rows.find((row) => row.sent > 0 && row.received > 0))
    return connected.every(Boolean) && connected
  })
  assert(
    !data.some((connection) => connection.hadServers),
    "Test game unexpectedly configured external ICE servers",
  )
  assert(signal.stats.offer && signal.stats.answer && signal.stats.candidate, "Missing WebRTC negotiation")
  event(label, { connections: data, signaling: signal.stats })
}
async function hud(client, title) {
  const { page } = client
  await page.bringToFront()
  await page.locator('.officewrap .ofc[data-look="mouse"]').waitFor()
  await page.keyboard.down("Alt")
  try {
    await page.locator('.officewrap button[title="' + title + '"]').click()
  } finally {
    await page.keyboard.up("Alt")
  }
}
async function people(client) {
  await hud(client, "Invite players")
  await client.page.getByRole("dialog", { name: "Room and players" }).waitFor()
}
async function moveGuest(host, guest) {
  const p = guest.page
  await p.bringToFront()
  await p.locator('.officewrap .ofc[data-look="mouse"] canvas').waitFor()
  const position = async () => (await state(host)).positions?.[guestName]
  const before = await until("guest position on the host", position)
  await p.mouse.move(140, 370)
  await p.mouse.move(265, 380, { steps: 9 })
  await p.keyboard.down("d")
  try {
    const after = await until(
      "guest mouse and keyboard movement on the host",
      async () => {
        const pos = await position()
        if (!pos) return false
        const yaw = Math.abs(Math.atan2(Math.sin(pos.yaw - before.yaw), Math.cos(pos.yaw - before.yaw)))
        return yaw > 0.04 && Math.hypot(pos.x - before.x, pos.z - before.z) > 0.12 && pos
      },
      4200,
    )
    event("Remote movement", { before, after })
  } finally {
    await p.keyboard.up("d")
  }
}
async function verifyNoLocalSave(guest) {
  const [login, mine] = await Promise.all(
    ["state", "rooms/mine"].map(async (path) =>
      (await guest.context.request.get(guest.origin + "/api/" + path)).json(),
    ),
  )
  assert(login.login && login.first, "Joining an internet game created a local solo save")
  assert.deepEqual(mine.rooms ?? mine, [], "Remote room leaked into the guest's local game")
}

try {
  const [a, b] = await Promise.all([reserve("host"), reserve("guest")])
  signal = await startSignal([a.origin, b.origin])
  await Promise.all([launch(a), launch(b)])
  browser = await chromium.launch({
    executablePath,
    headless: true,
    args: [
      "--enable-unsafe-swiftshader",
      // The offline environment cannot resolve private .local ICE candidates.
      // Only the two isolated test profiles and loopback broker see addresses.
      "--disable-features=WebRtcHideLocalIpsWithMdns",
      "--no-first-run",
      "--disable-background-networking",
      "--disable-component-update",
      "--disable-sync",
      "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1",
    ],
  })
  const [host, guest] = await Promise.all([player(a, hostName, 1440, 900), player(b, guestName, 390, 844)])
  const h = host.page,
    g = guest.page
  await button(h, "Host room").click()
  await input(h, "Room name").fill(roomName)
  await input(h, "Player name").fill(hostName)
  await button(h, "Create room").click()
  await h.waitForURL((u) => u.origin === host.origin && !!u.searchParams.get("room") && u.hash === "#office")
  host.room = new URL(h.url()).searchParams.get("room")
  await button(h, "Enable internet play").click()
  await button(h, "Go online").waitFor()
  assert.equal(signal.stats.open, 0, "Browser registered a peer before internet consent")
  await capture(host, "01-internet-consent")
  await button(h, "Go online").click()
  await internetCode(host).waitFor()
  const code = (await internetCode(host).innerText()).trim()
  assert.match(
    code,
    /^[A-Z0-9]{4}(?:\s+[A-Z0-9]{4}){3}$/,
    "Internet code needs four groups of four characters",
  )
  assert.equal(signal.stats.active, 1, "Host peer did not register")
  const first = await state(host)
  assert.equal(first.players.length, 1)
  assert.equal(first.room.started, false)
  await capture(host, "02-internet-code")
  const [download] = await Promise.all([
    h.waitForEvent("download"),
    h.getByRole("link", { name: "Download guest file" }).click(),
  ])
  assert.equal(download.suggestedFilename(), "Join On Call.html")
  const html = readFileSync(await download.path())
  assert(html.equals(readFileSync(join(build, "out", "Join-On-Call.html"))))
  assert(!html.includes(code.replaceAll(" ", "")), "The guest client contains a room code")
  await button(h, "Lock room").click()
  await button(h, "Unlock room").waitFor()
  await button(g, "Join room").click()
  await input(g, "Room code").fill(code)
  await input(g, "Player name").fill(guestName)
  await capture(guest, "03-join-phone")
  await button(g, "Join room").click()
  await g.waitForURL(
    (u) =>
      u.origin === guest.origin &&
      !!u.searchParams.get("online") &&
      !u.searchParams.has("room") &&
      u.hash === "#office",
  )
  await g.locator(".internet-status").getByText(/room is locked/i).waitFor()
  assert.deepEqual((await state(host)).players, [hostName])
  await button(h, "Unlock room").click()
  await button(h, "Lock room").waitFor()
  await button(g, "Try again").click()
  await button(g, "Ready").waitFor()
  await present(host)
  for (const page of [h, g]) {
    for (const name of [hostName, guestName])
      await page.locator(".rm-roster li").filter({ hasText: name }).locator(".rm-online").waitFor()
  }
  assert(!(await button(g, "Start shift").isVisible()))
  assert(!(await button(g, "Lock room").isVisible()))
  assert(!(await internetCode(guest).isVisible()))
  assert(!(await g.locator(".rm-code").isVisible()), "Guest received host invitation details")
  await verifyNoLocalSave(guest)
  await rtc("Lobby data channels")
  await button(g, "Ready").click()
  await until("guest ready in host state", async () => (await state(host)).room.ready.includes(guestName))
  await h
    .locator(".rm-roster li")
    .filter({ hasText: guestName })
    .locator(".rm-presence")
    .filter({ hasText: "Ready" })
    .waitFor()
  await capture(guest, "04-guest-lobby-phone")
  await capture(host, "05-host-ready")
  await button(h, "Lock room").click()
  await button(h, "Unlock room").waitFor()
  await button(h, "Start shift").click()
  await Promise.all([office(host).waitFor(), office(guest).waitFor()])
  const started = await present(host)
  assert(started.room.started)
  assert.equal(started.company.seed, first.company.seed)
  await hud(host, "Clock speed")
  await button(h, /^Pause\b/).click()
  const paused = g.locator('.officewrap button[title="Clock speed"]').filter({ hasText: "Paused" })
  await paused.waitFor()
  assert.equal((await state(host)).speed, 0)
  await capture(guest, "06-guest-shared-clock")
  const beforeReload = signal.stats.answer
  const guestURL = g.url()
  await g.reload()
  await office(guest).waitFor()
  await paused.waitFor()
  assert.equal(g.url(), guestURL, "Reload lost the remote room URL")
  assert((await present(host)).room.started)
  assert((await state(host)).room.locked, "Guest reconnected only because the lock was lost")
  assert(signal.stats.answer > beforeReload, "Reload did not establish a fresh WebRTC connection")
  await rtc("Guest reconnected")
  await capture(guest, "07-reconnected-phone")
  await moveGuest(host, guest)
  await hud(guest, "Quick message (Q)")
  await button(g, "Works on my machine.").click()
  await until("guest message on the authoritative server", async () => {
    const message = (await state(host)).callout
    return message?.user === guestName && message.text === "Works on my machine."
  })
  await h.locator(".toast").filter({ hasText: "Works on my machine." }).waitFor()
  await capture(host, "08-remote-message")
  await people(guest)
  await g.locator(".rm-roster li").filter({ hasText: guestName }).locator(".rm-online").waitFor()
  await capture(guest, "09-in-game-roster")
  await button(g, "Leave room").click()
  await button(g, "Join room").waitFor()
  await until("guest seat and presence removed", async () => {
    const s = await state(host)
    return !s.players.includes(guestName) && !s.online.includes(guestName)
  })
  assert(!new URL(g.url()).searchParams.has("online"))
  await verifyNoLocalSave(guest)
  await until("just host signaling peer", () => signal.stats.active === 1)
  const opens = signal.stats.open
  await h.reload()
  await office(host).waitFor()
  await people(host)
  await internetCode(host).waitFor()
  assert.equal(
    (await internetCode(host).innerText()).trim(),
    code,
    "Host reload changed the internet invitation",
  )
  assert(signal.stats.open > opens, "Host did not re-register after reload")
  await capture(host, "10-internet-host-reloaded")
  await button(h, "Unlock room").click()
  await button(h, "Lock room").waitFor()
  // An explicit departure released the seat. Reclaim it using the same
  // browser and a fresh join from the menu, then stop a live connection.
  await button(g, "Join room").click()
  await input(g, "Room code").fill(code.replace(/\s+/g, "-").toLowerCase())
  await input(g, "Player name").fill(guestName)
  await button(g, "Join room").click()
  await office(guest).waitFor()
  await paused.waitFor()
  assert((await present(host)).room.started)
  await rtc("Rejoined running shift")
  await capture(host, "10b-rejoined-guest")
  await button(h, "Stop internet play").click()
  await button(h, "Enable internet play").waitFor()
  await g.getByRole("heading", { name: "Room unavailable" }).waitFor({ timeout: 30000 })
  await capture(guest, "11-guest-disconnected")
  await until("signaling shutdown", () => signal.stats.active === 0)
  const final = await state(host)
  assert(final.room.started && final.online.length === 1 && final.online.includes(hostName))
  assert(final.players.includes(guestName), "Disconnect lost the guest's reserved seat")
  await capture(host, "11-play-stopped")
  const expired = signal.stats.expire
  await button(g, "Try again").click()
  await until("offline host lookup refused", () => signal.stats.expire > expired)
  await button(g, "Enter another code").waitFor()
  await capture(guest, "12-offline-retry")
  await button(g, "Enter another code").click()
  await input(g, "Room code").waitFor()
  await until("closed guest retry", () => signal.stats.active === 0)
  await verifyNoLocalSave(guest)
  assert.deepEqual((await state(host)).online, [hostName])
  assert.deepEqual(errors, [])
  event("PASS", { games: games.length, company: first.company.name, signaling: signal.stats, errors })
} catch (error) {
  for (const client of clients)
    if (!client.page.isClosed()) {
      await capture(client, "failure-" + client.role).catch(() => {})
      console.error(
        client.role,
        (
          await client.page
            .locator("body")
            .innerText()
            .catch(() => "")
        ).slice(0, 1200),
      )
    }
  console.error("Signaling", signal?.stats, "Errors", errors, "Diagnostics", diagnostics.slice(-22))
  for (const game of games) if (game.stderr) console.error(game.role, game.stderr.slice(-700))
  throw error
} finally {
  writeFileSync(
    join(run, "evidence.json"),
    JSON.stringify({ events, errors, diagnostics, signal: signal?.stats }, null, 2),
  )
  await browser?.close().catch(() => {})
  await Promise.allSettled([...games.map(stop), signal?.close()])
}
