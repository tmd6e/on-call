// Opt-in live relay test with a throwaway local company.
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
import { pathToFileURL } from "node:url"

const build = resolve(process.env.ON_CALL_BUILD || "../secure-test-build")
assert(
  existsSync(join(build, "game.mjs")) && existsSync(join(build, "out", "index.html")),
  "Set ON_CALL_BUILD to a fresh test bundle containing game.mjs and out/index.html.",
)
const executablePath = process.env.CHROMIUM_PATH || "C:/Program Files/Google/Chrome/Application/chrome.exe"
assert(existsSync(executablePath), "Set CHROMIUM_PATH to a Chromium executable.")
const run = mkdtempSync(resolve(process.env.ON_CALL_TEST_OUTPUT || tmpdir(), "web-rtc-"))
console.log("Internet smoke evidence:", run)
const games = [],
  errors = []
let browser
const button = (scope, name) =>
  scope
    .getByRole("button", { name, exact: typeof name === "string" })
    .filter({ visible: true })
    .first()
const input = (page, label) => page.getByLabel(label, { exact: true }).filter({ visible: true }).first()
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

let hostPage, guestPage
try {
  const game = await reserve("host")
  await launch(game)
  browser = await chromium.launch({
    executablePath,
    headless: true,
    args: [
      "--enable-unsafe-swiftshader",
      "--no-first-run",
      "--disable-background-networking",
      "--disable-component-update",
      "--disable-sync",
    ],
  })
  const [a, b] = await Promise.all([
    browser.newContext({ viewport: { width: 1440, height: 900 } }),
    browser.newContext({ viewport: { width: 1200, height: 780 } }),
  ])
  const [h, g] = await Promise.all([a.newPage(), b.newPage()])
  hostPage = h
  guestPage = g
  for (const p of [h, g]) {
    p.setDefaultTimeout(18000)
    p.on("pageerror", (e) => {
      errors.push(e.message)
      console.log("Client error", e.message.slice(0, 120))
    })
    p.on("websocket", (ws) => {
      const u = new URL(ws.url())
      console.log(p === h ? "host" : "guest", u.host, u.pathname)
      ws.on("socketerror", (e) => console.log("Socket error", String(e).slice(0, 95)))
    })
    p.on("console", (m) => {
      if (m.type() === "error") console.log("Console", m.text().split("?")[0].slice(0, 140))
    })
    await p.addInitScript(() => {
      const PC = window.RTCPeerConnection
      window.pcs = []
      window.RTCPeerConnection = class extends PC {
        constructor(c) {
          super(c)
          window.pcs.push(this)
        }
      }
    })
  }
  await h.goto(game.origin + "/?host=1")
  await input(h, "Room name").fill("After Hours")
  await input(h, "Player name").fill("Jo Host")
  await button(h, "Create room").click()
  await button(h, "Enable internet play").click()
  await button(h, "Go online").click()
  const control = h.locator("[data-internet-code]").first()
  await control.waitFor()
  const code = (await control.innerText()).trim()
  const guestUrl = process.env.GUEST_FILE
    ? pathToFileURL(resolve(process.env.GUEST_FILE)).href
    : "https://join-on-call-tmd6e.silveryshrew.chatgpt.site/"
  await g.goto(guestUrl)
  await g.locator(".title-scene canvas").first().waitFor()
  assert.equal(code.replace(/[^A-Z2-9]/g, "").length, 16)
  await input(g, "Room code").fill(code)
  await input(g, "Player name").fill("Sam Guest")
  await g.screenshot({ path: join(run, "join.png") })
  await button(g, "Join room").click()
  await button(g, "Ready").waitFor()
  await button(g, "Ready").click()
  await h.locator(".rm-roster li").filter({ hasText: "Sam Guest" }).filter({ hasText: "Ready" }).waitFor()
  await h.screenshot({ path: join(run, "host.png") })
  await g.screenshot({ path: join(run, "guest.png") })
  console.log("Guest joined and is ready through internet discovery.")
  h.on("dialog", (d) => d.accept())
  await button(h, "Rotate codes").click()
  await h.waitForFunction((old) => {
    const el = document.querySelector("[data-internet-code]")
    return el && el.innerText.trim() !== old
  }, code)
  const next = (await control.innerText()).trim()
  assert.notEqual(next, code)
  await g.goto(guestUrl)
  await input(g, "Room code").fill(next)
  await input(g, "Player name").fill("Sam Guest")
  await button(g, "Join room").click()
  await g.locator(".rm-roster").waitFor()
  assert.equal(await h.locator(".rm-roster li").count(), 2)
  console.log("Rotated room code and reclaimed signed seat")
  await button(h, "Start shift").click()
  await Promise.all([h, g].map((p) => p.locator(".officewrap canvas").first().waitFor()))
  assert.deepEqual(await Promise.all([h, g].map((p) => p.evaluate(() => window.pcs.length))), [0, 0])
  console.log("No peer connections")
  await g.reload()
  await g.locator(".officewrap canvas").first().waitFor()
  await g.waitForTimeout(900)
  await g.screenshot({ path: join(run, "office.png") })
  await g.keyboard.down("Alt")
  await g.locator('.officewrap [title="Invite players"]').click()
  await g.keyboard.up("Alt")
  await button(g, "Leave room").click()
  await input(g, "Room code").waitFor()
  assert(!g.url().includes("online="))
  assert.deepEqual(errors, [])
  console.log("PASS hosted guest, public rendezvous, ready, start, reload, leave")
} catch (e) {
  for (const p of [hostPage, guestPage])
    if (p) {
      console.log(
        await p
          .evaluate(() =>
            window.pcs?.map((pc) => [pc.connectionState, pc.iceConnectionState, pc.iceGatheringState]),
          )
          .catch(() => null),
      )
    }
  throw e
} finally {
  await browser?.close()
  await Promise.allSettled(games.map(stop))
}
