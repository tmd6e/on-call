// All browser actions stay within a fresh test server on a unique loopback port.
import { chromium } from "playwright-core"
import assert from "node:assert/strict"
import { spawn } from "node:child_process"
import { createHmac } from "node:crypto"
import { once } from "node:events"
import { existsSync, mkdtempSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { createServer } from "node:net"
import { dirname, join } from "node:path"

import { setTimeout as wait } from "node:timers/promises"

import { tmpdir } from "node:os"
import { resolve } from "node:path"
const root = process.env.ON_CALL_TEST_OUTPUT || tmpdir()
const build = resolve(process.env.ON_CALL_BUILD || "../rooms-test-build")
assert(
  existsSync(join(build, "game.mjs")) && existsSync(join(build, "out", "index.html")),
  "Build the test bundle in work/rooms-test-build first.",
)
const run = mkdtempSync(join(root, "rooms-ui-"))
const data = join(run, "save")
mkdirSync(data)
console.log("Room browser evidence:", run)
const probe = createServer()
probe.listen(0, "127.0.0.1")
await once(probe, "listening")
const port = probe.address().port,
  url = "http://127.0.0.1:" + port
await new Promise((resolve) => probe.close(resolve))
const env = { ...process.env, RELAY_DATA: data, RELAY_OPEN: "0", HOST_BIND: "127.0.0.1", PORT: String(port) }
for (const key of Object.keys(env)) {
  if (
    /^(PUBLIC_URL|LAN.*|RELAY_LAN.*|REDIS_URL|PAYMENT_PROBE|METRICS_PORT|DATABASE_URL|TEAM_MODEL.*|CODE_MODEL.*|OPENAI_.*|LLM_.*|RELAY_MODEL.*)$/i.test(
      key,
    )
  )
    delete env[key]
}
const child = spawn(process.execPath, ["game.mjs"], {
  cwd: build,
  env,
  stdio: ["ignore", "pipe", "pipe"],
  windowsHide: true,
})
let browser,
  stdout = "",
  stderr = "",
  announced = false
const clients = [],
  errors = [],
  evidence = [],
  observed = []
child.stdout.on("data", (chunk) => (stdout += chunk))
child.stderr.on("data", (chunk) => (stderr += chunk))
const button = (page, name) =>
  page
    .getByRole("button", { name, exact: typeof name === "string" })
    .filter({ visible: true })
    .first()
const field = (page, name) => page.getByLabel(name, { exact: true }).filter({ visible: true }).first()
const roomName = "Telemetry Club"
const names = ["Jamie Host", "Robin Guest", "Avery Link"]
const activeNames = (a, b) => b.every((name) => a.includes(name))
const route = (room) => url + "/api/state?room=" + encodeURIComponent(room)
const api = (room) => url + "/api/action?room=" + encodeURIComponent(room)
const waitUntil = async (desc, probe, timeout = 14000) => {
  const start = Date.now()
  let last
  while (Date.now() - start < timeout) {
    last = await probe()
    if (last) return last
    await wait(180)
  }
  throw Error("Timed out waiting for " + desc)
}
async function newPlayer(which, width, height) {
  const context = await browser.newContext({ viewport: { width, height }, serviceWorkers: "block" })
  const page = await context.newPage()
  const client = { context, page, which, wrong: false, room: "", name: names[which] }
  clients.push(client)
  page.setDefaultTimeout(12500)
  await context.route("**/*", (route) => {
    const req = new URL(route.request().url())
    if (req.origin === url) return route.continue()
    errors.push("External request blocked: " + req.origin)
    return route.abort()
  })
  const allowedWS = "ws://127.0.0.1:" + port
  await context.routeWebSocket(new RegExp("^(?!ws://127[.]0[.]0[.]1:" + port + "/)"), (ws) => {
    errors.push("External socket blocked")
    ws.close()
  })
  page.on("pageerror", (err) => errors.push(client.name + " · " + err.message))
  page.on("websocket", (ws) => {
    if (new URL(ws.url()).origin !== allowedWS) errors.push("Unexpected socket")
  })
  page.on("response", (r) => {
    const parsed = new URL(r.url())
    if (parsed.origin !== url) return
    if (r.request().method() === "POST") observed.push([which, parsed.pathname, r.status()])
    if (r.status() >= 400 && parsed.pathname !== "/api/state" && !client.wrong)
      errors.push(client.name + " · " + r.status() + " " + parsed.pathname)
  })
  return client
}
async function capture(client, label) {
  const p = client.page
  await p.waitForTimeout(260)
  const geometry = await p.evaluate(() => ({
    viewport: [innerWidth, innerHeight],
    width: document.documentElement.scrollWidth,
    height: document.documentElement.scrollHeight,
  }))
  evidence.push({ label, ...geometry })
  console.log(label, JSON.stringify(geometry))
  await p.screenshot({ path: join(run, label + ".png"), animations: "disabled" })
  if (geometry.width > geometry.viewport[0] + 2) errors.push(label + " overflows the viewport horizontally")
}
async function getState(client) {
  const response = await client.context.request.get(route(client.room))
  assert(
    response.ok(),
    "No authenticated room state for " + client.name + " (HTTP " + response.status() + ")",
  )
  const state = await response.json()
  assert(state.room && state.company && state.repo, "Expected room and company snapshot for " + client.name)
  assert.equal(state.user, client.name)
  assert.equal(state.host, client.which === 0, "Incorrect host role for " + client.name)
  return state
}
async function inLobby(client, room = "") {
  await client.page.waitForURL(
    (u) => u.origin === url && u.pathname === "/" && u.hash === "#office" && !!u.searchParams.get("room"),
  )
  client.room = new URL(client.page.url()).searchParams.get("room")
  if (room) assert.equal(client.room, room, "Guest joined a different room")
  const state = await getState(client)
  assert.equal(state.room.name, roomName)
  assert(!state.room.lanEnabled, "Expected LAN to be disabled")
  assert(!state.room.started, "Room started before the host accepted the team")
  assert(Array.isArray(state.room.ready))
  assert.equal(typeof state.room.locked, "boolean")
  await button(client.page, client.which === 0 ? "Start shift" : "Ready").waitFor()
  return state
}
async function joinSubmit(client, code, fill = true) {
  const p = client.page
  await field(p, "Player name").fill(client.name)
  const input = field(p, "Room code")
  if (fill) await input.fill(code)
  else {
    await input.waitFor()
    assert.equal(
      (await input.inputValue()).replace(/[- ]/g, "").toUpperCase(),
      code.replace(/[- ]/g, "").toUpperCase(),
      "Room link did not prefill the code.",
    )
  }
  await button(p, "Join room").click()
}
async function readiness(client, host) {
  assert.equal(
    (await button(client.page, "Start shift").isVisible()) &&
      (await button(client.page, "Start shift").isEnabled()),
    false,
    "Guest can start the room",
  )
  await button(client.page, "Ready").click()
  await waitUntil(client.name + " readiness in host state", async () =>
    (await getState(host)).room.ready.includes(client.name),
  )
}
async function roomAction(client, type, body = {}) {
  const response = await client.context.request.post(api(client.room), {
    data: { type, body },
    headers: { Origin: url },
  })
  const value = await response.json()
  return { ok: response.ok(), status: response.status(), value }
}
const clock = (client, speed) => roomAction(client, "clock", { speed })
async function synchronized(host, mode) {
  const names = clients.map((c) => c.name)
  const snapshots = await waitUntil(mode + " websocket presence", async () => {
    const all = await Promise.all(clients.map(getState))
    return all.every((s) => activeNames(s.online, names) && activeNames(s.players, names)) ? all : null
  })
  const first = snapshots[0]
  for (const s of snapshots) {
    assert.equal(s.room.name, roomName)
    assert.equal(s.room.locked, first.room.locked)
    assert.equal(s.company.seed, first.company.seed)
    assert.equal(s.company.name, first.company.name)
    assert.equal(s.repo.current, first.repo.current)
    assert.equal(s.repo.main, first.repo.main)
    assert.equal(Boolean(s.room.started), Boolean(first.room.started))
    assert.equal(s.players.length, names.length)
  }
  evidence.push({
    label: mode,
    company: first.company.name,
    participants: first.online,
    ready: first.room.ready,
    locked: first.room.locked,
    started: !!first.room.started,
  })
  return first
}
async function lookControls(host, observer) {
  // Read the avatar position from the other player's authenticated room view.
  // This verifies that look changes are visible to peers as well as to the camera.
  const p = host.page
  await p.bringToFront()
  await p.locator(".officewrap .ofc canvas").first().waitFor()
  const mouse = p.locator('.officewrap .ofc[data-look="mouse"] canvas')
  const cursor = p.locator('.officewrap .ofc[data-look="cursor"] canvas')
  await mouse.waitFor()
  assert.equal(await mouse.evaluate((el) => getComputedStyle(el).cursor), "none")
  await p.waitForTimeout(500)
  const yaw = async () => (await getState(observer)).positions?.[host.name]?.yaw
  const readYaw = async (label) => {
    const position = await waitUntil(
      label,
      async () => {
        const y = await yaw()
        return Number.isFinite(y) ? { y } : null
      },
      6800,
    )
    return position.y
  }
  const delta = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)))
  const moved = async (old, label) => {
    const position = await waitUntil(
      label,
      async () => {
        const y = await yaw()
        return Number.isFinite(y) && delta(y, old) > 0.045 ? { y } : null
      },
      4200,
    )
    return position.y
  }
  const pointer = p.mouse
  await pointer.move(570, 470)
  await p.waitForTimeout(350)
  const start = await readYaw("host office position")
  await pointer.move(830, 445, { steps: 10 })
  const turned = await moved(start, "mouse look without pressing a button")
  await p.waitForTimeout(280)
  await p.keyboard.down("Alt")
  await cursor.waitFor()
  assert.notEqual(await cursor.evaluate((el) => getComputedStyle(el).cursor), "none")
  const held = await readYaw("Alt cursor position")
  await pointer.move(530, 410, { steps: 9 })
  const hud = p.locator('.officewrap button[title="Use computer"]').first()
  await hud.hover()
  await p.waitForTimeout(450)
  const still = await readYaw("held Alt after mouse movement")
  assert(delta(held, still) < 0.01, "Camera rotated while using the HUD with Alt held")
  assert(await hud.evaluate((el) => el.matches(":hover")), "HUD cannot be hovered with Alt held")
  await capture(host, "13-alt-cursor")
  await p.keyboard.up("Alt")
  await mouse.waitFor()
  await p.waitForTimeout(200)
  await pointer.move(840, 430, { steps: 9 })
  await pointer.move(570, 440, { steps: 10 })
  const resumed = await moved(still, "release Alt to resume mouse look")
  await p.keyboard.down("Alt")
  await cursor.waitFor()
  await hud.click()
  await p.keyboard.up("Alt")
  await p.waitForURL((u) => u.hash === "#desktop")
  const desktop = p.locator(".crt-on .os-icons")
  await desktop.waitFor()
  await p.locator('.officewrap .ofc[data-look="off"]').waitFor({ state: "attached" })
  await p.waitForTimeout(520)
  const seated = await readYaw("computer view")
  await pointer.move(1200, 685, { steps: 8 })
  const overview = button(desktop, "Overview")
  await overview.hover()
  assert(await overview.evaluate((el) => el.matches(":hover")), "Work desktop did not receive mouseover")
  assert(await p.evaluate(() => !document.pointerLockElement), "Pointer remained locked on the desktop")
  await overview.click()
  await p.waitForURL((u) => u.hash === "#overview")
  await p.locator(".crt-on .kpis").waitFor()
  await pointer.move(900, 360, { steps: 10 })
  await p.waitForTimeout(310)
  const afterClick = await readYaw("office orientation after using computer")
  assert(delta(seated, afterClick) < 0.01, "Using the computer moved the office camera")
  await capture(host, "14-computer-pointer")
  await p.locator(".crt-on button[data-return-office]").click()
  await p.waitForURL((u) => u.hash === "#office")
  const result = { label: "mouse look", start, turned, held, still, resumed, seated, afterClick }
  evidence.push(result)
  console.log("LOOK PASS", JSON.stringify(result))
}
try {
  for (let i = 0; i < 180 && !stdout.includes(data); i++) {
    if (child.exitCode !== null) throw Error("Scratch server stopped before startup: " + stderr)
    await wait(100)
  }
  assert(
    stdout.includes(":" + port) && stdout.includes(data),
    "Expected an isolated local server. " + stdout + stderr,
  )
  announced = true
  const executablePath = process.env.CHROMIUM_PATH || "C:/Program Files/Google/Chrome/Application/chrome.exe"
  assert(existsSync(executablePath), "Chrome unavailable")
  browser = await chromium.launch({
    executablePath,
    headless: true,
    args: [
      "--enable-unsafe-swiftshader",
      "--no-first-run",
      "--disable-background-networking",
      "--disable-component-update",
      "--disable-sync",
      "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1",
    ],
  })
  const host = await newPlayer(0, 1440, 900)
  await host.page.goto(url)
  await button(host.page, "Host room").waitFor()
  await capture(host, "01-menu-desktop")
  await button(host.page, "Host room").click()
  await field(host.page, "Room name").fill(roomName)
  await field(host.page, "Player name").fill(host.name)
  await capture(host, "02-host-form")
  await button(host.page, "Create room").click()
  const first = await inLobby(host)
  const code = first.room.code
  assert.equal(typeof code, "string")
  assert(code.length >= 4, "Host lobby missing code")
  assert(!first.room.locked)
  assert.equal(first.players.length, 1)
  await capture(host, "03-host-lobby")
  const guest = await newPlayer(1, 390, 844)
  await guest.page.goto(url)
  await button(guest.page, "Join room").waitFor()
  await capture(guest, "04-menu-phone")
  await button(guest.page, "Join room").click()
  const wrong = (code[0] === "A" ? "B" : "A") + code.slice(1)
  guest.wrong = true
  const wrongResponse = guest.page.waitForResponse(
    (r) => r.request().method() === "POST" && new URL(r.url()).pathname.startsWith("/api/"),
  )
  await joinSubmit(guest, wrong)
  const rejected = await wrongResponse
  const rejection = await rejected.json()
  assert(!rejected.ok() && rejection.error, "Wrong room code was not rejected")
  assert.equal(new URL(guest.page.url()).searchParams.has("room"), false)
  assert.equal((await getState(host)).players.length, 1)
  await capture(guest, "05-wrong-code-phone")
  guest.wrong = false
  await joinSubmit(guest, code)
  await inLobby(guest, host.room)
  await synchronized(host, "two-player lobby")
  await capture(guest, "06-guest-lobby-phone")
  assert(!(await button(guest.page, "Lock room").isVisible()), "Guest sees host-only lock control")
  for (const type of ["room.start", "room.lock"]) {
    const denied = await roomAction(guest, type, { locked: true })
    assert(!denied.ok && /host/i.test(denied.value.error || ""), "Guest was not denied " + type)
  }
  const unchanged = await getState(host)
  assert(!unchanged.room.started && !unchanged.room.locked, "Guest was able to change lobby settings")
  await button(host.page, "Lock room").click()
  await waitUntil("guest receives locked lobby", async () => (await getState(guest)).room.locked)
  await guest.page.locator(".rm-status").filter({ hasText: "Locked" }).waitFor()
  await capture(host, "06a-locked-room")
  const link = await newPlayer(2, 1030, 760)
  await link.page.goto(url + "/#room=" + encodeURIComponent(code))
  await field(link.page, "Player name").waitFor()
  await capture(link, "07-invitation-link")
  link.wrong = true
  await joinSubmit(link, code, false)
  await link.page
    .getByRole("alert")
    .filter({ hasText: /locked/i })
    .waitFor()
  assert.equal((await getState(host)).players.length, 2, "A new visitor entered the locked room")
  await capture(link, "07a-locked-invitation")
  link.wrong = false
  await button(host.page, "Unlock room").click()
  await waitUntil("guest receives reopened lobby", async () => !(await getState(guest)).room.locked)
  await readiness(guest, host)
  await joinSubmit(link, code, false)
  await inLobby(link, host.room)
  await synchronized(host, "three-player lobby")
  await readiness(link, host)
  const waiting = await synchronized(host, "all guests ready")
  assert(activeNames(waiting.room.ready, names.slice(1)))
  await waitUntil("host Start shift button enabled", async () => button(host.page, "Start shift").isEnabled())
  await capture(host, "08-host-ready")
  await capture(guest, "09-guest-ready-phone")
  await button(host.page, "Start shift").click()
  await Promise.all(
    clients.map((c) =>
      c.page.locator(".officewrap .ofc canvas").first().waitFor({ state: "visible", timeout: 20000 }),
    ),
  )
  const started = await synchronized(host, "live office")
  assert(started.room.started)
  assert.equal(started.company.seed, first.company.seed)
  const denied = await clock(guest, 0)
  assert(
    !denied.ok && denied.status >= 400 && denied.status < 500 && /host/i.test(denied.value.error || ""),
    "Expected a host-only clock denial. " + JSON.stringify(denied),
  )
  assert.equal((await getState(host)).speed, started.speed)
  const paused = await clock(host, 0)
  assert(paused.ok, "Host could not pause simulation. " + JSON.stringify(paused))
  await Promise.all(
    clients.map((c) => c.page.locator('button[title="Clock speed"]').filter({ hasText: "Paused" }).waitFor()),
  )
  const frozen = await Promise.all(clients.map(getState))
  for (const s of frozen) {
    assert.equal(s.speed, 0)
    assert.equal(s.now, frozen[0].now)
    assert.equal(s.business.orders, frozen[0].business.orders)
    assert.equal(s.business.revenue, frozen[0].business.revenue)
  }
  await capture(host, "10-host-office")
  await capture(guest, "11-guest-office-phone")
  await guest.page.reload()
  await guest.page.locator(".officewrap .ofc canvas").first().waitFor()
  const refreshed = await synchronized(host, "reloaded guest")
  assert(refreshed.room.started && refreshed.speed === 0)
  assert.equal(new URL(guest.page.url()).searchParams.get("room"), host.room)
  await host.page.reload()
  await host.page.locator(".officewrap .ofc canvas").first().waitFor()
  await synchronized(host, "reloaded host")
  assert((await clock(host, 1)).ok)
  await waitUntil("all clocks resumed", async () =>
    (await Promise.all(clients.map(getState))).every((s) => s.speed === 1),
  )
  await capture(host, "12-host-reloaded")
  await lookControls(host, guest)
  // Exercise both kinds of leave and confirm isolated host resume via the menu.
  const menuFor = async (client) => {
    const p = client.page
    await p.bringToFront()
    await p.keyboard.down("Alt")
    await p.locator('.officewrap [title="Invite players"]').click()
    await p.keyboard.up("Alt")
    await p.getByRole("dialog", { name: "Room and players" }).waitFor()
  }
  await menuFor(guest)
  await button(guest.page, "Leave room").click()
  await button(guest.page, "Join room").waitFor()
  await waitUntil("seat released", async () => !(await getState(host)).players.includes(guest.name))
  assert.equal((await (await guest.context.request.get(route(host.room))).json()).login, true)
  await menuFor(host)
  await capture(host, "15-in-game-room")
  await button(host.page, "Leave room").click()
  await button(host.page, "Your rooms").click()
  await host.page.getByRole("button", { name: /Telemetry Club/ }).click()
  await host.page.locator(".officewrap .ofc canvas").first().waitFor()
  assert((await getState(host)).room.started)
  assert.deepEqual(errors, [])
  console.log(
    "PASS",
    JSON.stringify({
      contexts: clients.length,
      room: roomName,
      company: started.company.name,
      participants: started.online,
      wrongCode: rejected.status(),
      guestDenied: denied.status,
      errors,
    }),
  )
} catch (e) {
  for (const c of clients)
    if (!c.page.isClosed()) {
      await capture(c, "failure-" + c.which).catch(() => {})
      console.error(
        c.name,
        (
          await c.page
            .locator("body")
            .innerText()
            .catch(() => "")
        ).slice(0, 1150),
      )
    }
  console.error(stderr.slice(-1400))
  throw e
} finally {
  writeFileSync(join(run, "evidence.json"), JSON.stringify({ evidence, errors, observed }, null, 2))
  await browser?.close()
  if (announced && child.exitCode === null) {
    try {
      const health = await (await fetch(url + "/api/health", { signal: AbortSignal.timeout(1500) })).json()
      const key = readFileSync(join(data, "host-key.txt"), "utf8").trim()
      const signature = createHmac("sha256", key)
        .update("stop:" + health.nonce)
        .digest("hex")
      await fetch(url + "/api/stop", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ signature }),
        signal: AbortSignal.timeout(1500),
      })
      if (child.exitCode === null) await Promise.race([once(child, "exit"), wait(2000)])
    } catch {}
  }
  if (child.exitCode === null) child.kill()
}
