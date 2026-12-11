// Each run serves a compiled test bundle with a new save on an ephemeral loopback port.
import assert from "node:assert/strict"
import { spawn } from "node:child_process"
import { createHmac } from "node:crypto"
import { once } from "node:events"
import { existsSync, mkdtempSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { createServer } from "node:net"
import { dirname, join } from "node:path"

import { setTimeout as wait } from "node:timers/promises"
import { chromium } from "playwright-core"

import { tmpdir } from "node:os"
import { resolve } from "node:path"
const root = process.env.ON_CALL_TEST_OUTPUT || tmpdir()
const build = resolve(process.env.ON_CALL_BUILD || "../rooms-test-build")
assert(
  existsSync(join(build, "game.mjs")) && existsSync(join(build, "out", "index.html")),
  "Missing the isolated rooms-test-build.",
)
const run = mkdtempSync(join(root, "sandbox-ui-"))
const data = join(run, "save")
mkdirSync(data)
console.log("Sandbox evidence:", run)
const probe = createServer()
probe.listen(0, "127.0.0.1")
await once(probe, "listening")
const port = probe.address().port
const url = "http://127.0.0.1:" + port
await new Promise((resolve) => probe.close(resolve))
const env = { ...process.env, RELAY_DATA: data, RELAY_OPEN: "0", HOST_BIND: "127.0.0.1", PORT: String(port) }
for (const key of Object.keys(env))
  if (
    /^(PUBLIC_URL|LAN.*|RELAY_LAN.*|REDIS_URL|PAYMENT_PROBE|METRICS_PORT|DATABASE_URL|TEAM_MODEL.*|CODE_MODEL.*|OPENAI_.*|LLM_.*|RELAY_MODEL.*)$/i.test(
      key,
    )
  )
    delete env[key]
const server = spawn(process.execPath, ["game.mjs"], {
  cwd: build,
  env,
  stdio: ["ignore", "pipe", "pipe"],
  windowsHide: true,
})
let browser,
  page,
  stdout = "",
  stderr = "",
  announced = false
const errors = [],
  evidence = [],
  actions = []
let expectSyntaxError = false
server.stdout.on("data", (chunk) => (stdout += chunk))
server.stderr.on("data", (chunk) => (stderr += chunk))
async function shot(label) {
  await page.waitForTimeout(260)
  if (label.startsWith("08-") || label.startsWith("12-")) await page.waitForTimeout(600)
  if (/^(09|10|11|12|14|15|16|17|18)-/.test(label)) {
    const dismiss = page.locator('.toast button[aria-label="Dismiss"]:visible').first()
    if (await dismiss.isVisible()) await dismiss.click({ timeout: 900 }).catch(() => {})
  }
  const layout = await page.evaluate(() => {
    const dialog = document.querySelector('[role="dialog"]')
    const rect = dialog?.getBoundingClientRect()
    return {
      screen: [innerWidth, innerHeight],
      pageWidth: document.documentElement.scrollWidth,
      ...(dialog
        ? {
            dialogWidth: rect.width,
            dialogLeft: rect.left,
            overflow: dialog.scrollWidth - dialog.clientWidth,
          }
        : {}),
    }
  })
  console.log(label, JSON.stringify(layout))
  evidence.push({ label, ...layout })
  if (
    layout.pageWidth > layout.screen[0] + 2 ||
    layout.dialogLeft < -1 ||
    layout.dialogWidth > layout.screen[0] + 1 ||
    layout.overflow > 2
  )
    errors.push(label + " overflows the viewport or dialog")
  await page.screenshot({ path: join(run, label + ".png"), animations: "disabled" })
}
async function state() {
  const response = await page.request.get(url + "/api/state")
  assert(response.ok(), "Could not read test server")
  const s = await response.json()
  assert.equal(s.user, "Rory Sandbox")
  assert.equal(s.host, true)
  assert.equal(s.game.mode, "sandbox")
  assert(!s.game.outcome && !s.game.deadline && !s.score && !s.random && !s.autopilot)
  return s
}
async function until(desc, predicate) {
  const start = Date.now()
  while (Date.now() - start < 12000) {
    const s = await state()
    if (predicate(s)) return s
    await wait(190)
  }
  throw Error("Timed out waiting for " + desc)
}
async function action(type, body = {}) {
  const r = await page.request.post(url + "/api/action", { data: { type, body }, headers: { Origin: url } })
  return { ok: r.ok(), status: r.status(), data: await r.json() }
}
async function expectDenied(type, body, pattern) {
  const result = await action(type, body)
  assert(
    !result.ok && pattern.test(result.data.error),
    "Unexpected " + type + " result " + JSON.stringify(result),
  )
  evidence.push({ label: "guard " + type, status: result.status, error: result.data.error })
}
const button = (name, scope = page) =>
  scope
    .getByRole("button", { name, exact: typeof name === "string" })
    .filter({ visible: true })
    .first()
async function perform(type, callback) {
  const result = page.waitForResponse(
    (r) => r.url() === url + "/api/action" && r.request().postDataJSON().type === type,
  )
  await callback()
  const r = await result
  const data = await r.json()
  assert(r.ok(), type + " failed " + JSON.stringify(data))
  return data
}
async function openSandbox() {
  const dialog = page.getByRole("dialog", { name: "Sandbox", exact: true })
  if (!(await dialog.isVisible())) {
    const hud = page.locator('.officewrap button[title="Sandbox controls"]')
    await hud.waitFor()
    await page.bringToFront()
    await page.keyboard.down("Alt")
    try {
      await hud.click()
    } finally {
      await page.keyboard.up("Alt")
    }
    await dialog.waitFor()
  }
  return dialog
}
try {
  for (let i = 0; i < 180 && !stdout.includes(data); i++) {
    if (server.exitCode !== null) throw Error("Server stopped before startup. " + stderr)
    await wait(100)
  }
  assert(
    stdout.includes(":" + port) && stdout.includes(data),
    "Server failed test save and port check. " + stdout + stderr,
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
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    serviceWorkers: "block",
    acceptDownloads: true,
  })
  await context.route("**/*", (route) => {
    if (new URL(route.request().url()).origin === url) return route.continue()
    errors.push("Blocked outgoing browser request")
    return route.abort()
  })
  await context.routeWebSocket(new RegExp("^(?!ws://127[.]0[.]0[.]1:" + port + "/)"), (ws) => {
    errors.push("Blocked outgoing socket")
    ws.close()
  })
  page = await context.newPage()
  page.setDefaultTimeout(13500)
  page.on("pageerror", (e) => errors.push(e.message))
  page.on("response", (r) => {
    const path = new URL(r.url()).pathname
    if (path === "/api/action") actions.push([r.request().postDataJSON()?.type, r.status()])
    if (
      expectSyntaxError &&
      path === "/api/action" &&
      r.request().postDataJSON()?.type === "sandbox.deploy" &&
      r.status() === 400
    )
      return
    if (r.status() >= 400) errors.push(r.status() + " " + path)
  })
  await page.goto(url)
  await button("Sandbox").click()
  await page.getByLabel("Player name").fill("Rory Sandbox")
  await shot("01-sandbox-offer")
  await button("Open Sandbox").click()
  await page.waitForURL(url + "/#office")
  await page.locator(".officewrap .ofc canvas").first().waitFor()
  await page.locator('.officewrap button[title="Sandbox controls"]').waitFor()
  const original = await state()
  assert(!original.business.unhealthy)
  assert.equal(original.repo.current, original.repo.main)
  assert.equal(original.repo.deployments.length, 1)
  await shot("02-sandbox-office")
  const dialog = await openSandbox()
  await shot("03-sandbox-controls")
  const checkout = original.repo.files["checkout.ts"]
  const slow = checkout.replace(/const baseMs = \d+/, "const baseMs = 40")
  assert.notEqual(slow, checkout)
  const edit = { files: { "checkout.ts": slow }, base: original.repo.main }
  await expectDenied(
    "sandbox.deploy",
    {
      ...edit,
      files: { "checkout.ts": checkout.replace(/const baseMs = \d+/, "const baseMs = globalThis.badValue") },
    },
    /unsupported|checkout[.]ts/i,
  )
  assert((await action("freeze", { enabled: true })).ok)
  await expectDenied("sandbox.deploy", edit, /freeze/i)
  assert((await action("freeze", { enabled: false })).ok)
  assert.equal((await state()).repo.main, original.repo.main)
  const file = dialog.locator('input[aria-label="Import policy files"]')
  const controls = (name) => button(name, dialog)
  const status = dialog.locator(".sbx-done")
  const preview = dialog.locator(".sbx-files details").first().locator("pre")
  const confirm = async (name, type, pattern) => {
    let confirmed = false
    page.once("dialog", async (d) => {
      if (d.type() !== "confirm" || !pattern.test(d.message())) {
        errors.push("Unexpected prompt: " + d.message())
        return d.dismiss()
      }
      confirmed = true
      await d.accept()
    })
    const response = await perform(type, () => controls(name).click())
    assert(confirmed, "Expected confirmation for " + name)
    await status.waitFor()
    return response
  }
  const returnToOffice = async () => {
    await page.locator('.crt-on [data-return-office][aria-label="Back to office"]').click()
    await page.waitForURL(url + "/#office")
    await page.locator(".officewrap .ofc:not([data-approaching]) canvas").waitFor()
  }
  const downloadPromise = page.waitForEvent("download")
  await controls("Export pack").click()
  const download = await downloadPromise
  const pack = join(run, "exported.json")
  await download.saveAs(pack)
  const exported = JSON.parse(readFileSync(pack, "utf8"))
  assert.equal(exported.format, "on-call-policies")
  assert.equal(exported.version, 1)
  assert.deepEqual(Object.keys(exported.files).sort(), ["checkout.ts", "inventory.ts", "pricing.ts"])
  for (const key of Object.keys(exported.files)) assert.equal(exported.files[key], original.repo.files[key])
  await file.setInputFiles(pack)
  await dialog.getByText("These policies are already live.").waitFor()
  assert(!(await controls("Deploy to sandbox").isVisible()))
  await controls("Discard staged files").click()
  await file.setInputFiles({
    name: "checkout.ts",
    mimeType: "text/plain",
    buffer: Buffer.from("export function broken( {"),
  })
  await controls("Deploy to sandbox").waitFor()
  expectSyntaxError = true
  await controls("Deploy to sandbox").click()
  await dialog
    .locator('.sbx [role="alert"]')
    .filter({ hasText: /checkout[.]ts/i })
    .waitFor()
  assert.equal((await state()).repo.main, original.repo.main)
  expectSyntaxError = false
  await shot("04-invalid-source")
  await controls("Discard staged files").click()
  await file.setInputFiles({ name: "checkout.ts", mimeType: "text/plain", buffer: Buffer.from(slow) })
  await controls("Deploy to sandbox").waitFor()
  assert.equal(await preview.textContent(), slow)
  const deployed = await perform("sandbox.deploy", () => controls("Deploy to sandbox").click())
  assert(
    deployed.deployed && deployed.checks.some((c) => !c.passed),
    "Sandbox rejected an intentionally failing policy",
  )
  assert(deployed.checks[0].passed)
  const outage = await until(
    "simulated payment failures",
    (s) =>
      s.repo.main === deployed.sha &&
      s.business.unhealthy &&
      s.business.failed > original.business.failed &&
      s.incidents.some((i) => !i.end),
  )
  assert.equal(outage.repo.current, deployed.sha)
  assert.equal(outage.repo.production["checkout.ts"], slow)
  assert.equal(outage.repo.prs.length, 0)
  await expectDenied("sandbox.deploy", edit, /moved|reload|stale/i)
  await status.filter({ hasText: /failed/i }).waitFor()
  await shot("05-failing-deployment")
  await page.reload()
  await page.locator(".officewrap .ofc canvas").waitFor()
  assert.equal((await state()).repo.current, deployed.sha)
  await openSandbox()
  await controls(/^Outages/).click()
  await controls("Investigate and repair").waitFor()
  await shot("06-live-incident")
  await confirm("Restore sandbox", "sandbox.restore", /clear|restore/i)
  const recovered = await until(
    "restored code and closed incident",
    (s) => !s.business.unhealthy && s.incidents[0]?.phase === "resolved",
  )
  assert.deepEqual(recovered.repo.production, original.repo.files)
  assert.equal(recovered.repo.deployments.length, 3)
  assert.equal(recovered.repo.deployments[1].sha, deployed.sha)
  assert(recovered.business.failed >= outage.business.failed)
  await dialog.getByLabel("Choose an outage").selectOption("inventory")
  await shot("07-select-outage")
  await perform("drill", () => controls("Start outage").click())
  await page.waitForURL(url + "/#incidents")
  await page.locator(".crt-on .incnav").waitFor()
  const stockout = await until(
    "empty stock",
    (s) => s.business.inventory === 0 && s.business.activeFault === "inventory" && s.business.unhealthy,
  )
  assert.equal(stockout.incidents.length, 2)
  await shot("08-incident-workstation")
  await returnToOffice()
  await openSandbox()
  await confirm("Restore sandbox", "sandbox.restore", /clear|restore/i)
  const fixed = await until(
    "inventory recovery",
    (s) => s.business.inventory > 0 && !s.business.unhealthy && s.incidents.every((i) => !!i.end),
  )
  assert.equal(fixed.repo.current, recovered.repo.current, "Resetting stock made an empty Git commit")
  assert.equal(fixed.incidents.length, 2)
  await page.setViewportSize({ width: 390, height: 844 })
  await shot("09-controls-phone")
  await dialog.getByLabel("Try an experiment").selectOption({ label: "VIP weekend sale" })
  await controls("Edit in Studio").waitFor()
  await controls("Deploy to sandbox").evaluate((e) =>
    e.scrollIntoView({ block: "center", behavior: "instant" }),
  )
  await shot("10-preset-phone")
  const preset = await perform("sandbox.deploy", () => controls("Deploy to sandbox").click())
  const sale = await until("preset promotion", (s) => s.repo.current === preset.sha)
  assert.match(sale.repo.production["pricing.ts"], /25/)
  assert.equal(sale.repo.production["checkout.ts"], checkout)
  assert(!sale.business.unhealthy)
  await confirm("Reset code", "sandbox.deploy", /original|reset/i)
  const clean = await until("code reset", (s) => s.repo.current !== preset.sha)
  assert.deepEqual(clean.repo.production, original.repo.files)
  assert.equal(clean.incidents.length, 2)
  await shot("11-reset-phone")
  await page.setViewportSize({ width: 1440, height: 900 })
  await dialog.getByLabel("Try an experiment").selectOption({ label: "Two per customer" })
  await controls("Edit in Studio").click()
  await page.waitForURL(url + "/#ide")
  const studio = page.locator(".crt-on .st")
  if (process.argv.includes("--studio")) {
    await studio.locator(".cm-content").filter({ hasText: "Math.min(order.stock, 2)" }).waitFor()
    const release = studio.locator('button[aria-label="Deploy to sandbox"]')
    await release.waitFor()
    await shot("12-studio-preview")
    const promoted = await perform("sandbox.deploy", () => release.click())
    const live = await until("Studio direct deployment", (s) => s.repo.current === promoted.sha)
    assert.match(live.repo.production["inventory.ts"], /Math[.]min\(order[.]stock, 2\)/)
    assert.equal(live.repo.prs.length, 0)
    await shot("13-studio-live")
    assert(await release.isDisabled(), "Successful deployment left a dirty Studio draft")
    await page.locator('.crt-on .os-goal[title="Sandbox controls"]').click()
    await controls("Storefront").click()
    await page.waitForURL(url + "/#store")
    const shop = page.locator(".crt-on .biz")
    const product = shop.locator(".biz-item").first()
    const buy = async (quantity) => {
      await product.click()
      await shop.getByLabel("Quantity").selectOption(String(quantity))
      return perform("business.order", () => button("Place order", shop).click())
    }
    const refused = await buy(3)
    assert.equal(refused.status, "failed")
    assert.match(refused.reason, /policy/i)
    await shop.locator(".biz-checkout").filter({ hasText: refused.trace }).waitFor()
    await shot("14-checkout-refused")
    const accepted = await buy(2)
    assert.equal(accepted.status, "paid")
    assert.equal(accepted.amount, Math.round(live.business.products[0].price * 200) / 100)
    const replayed = await perform("business.order", () => button("Replay request", shop).click())
    assert(replayed.replayed && replayed.trace === accepted.trace && replayed.id === accepted.id)
    await shop
      .locator(".biz-checkout")
      .filter({ hasText: /no additional charge/i })
      .waitFor()
    await shot("15-checkout-replay")
    evidence.push({
      label: "Two per customer",
      threeItems: refused.status,
      twoItems: accepted.status,
      replayed: replayed.replayed,
    })
    await page.locator('.crt-on .os-goal[title="Sandbox controls"]').click()
    await controls(/^Outages/).click()
    const custom = dialog.locator("details.sbx-custom")
    const expand = async () => {
      if (!(await custom.evaluate((e) => e.open))) await custom.locator("summary").click()
    }
    await expand()
    const held = custom.getByLabel("Connections held")
    const worker = custom.getByLabel("Fulfillment worker")
    const apply = controls("Apply to sandbox")
    await held.fill("30")
    await worker.selectOption({ label: "Stopped" })
    await shot("16-custom-outage")
    await perform("sandbox.configure", () => apply.click())
    const combined = await until(
      "two active service faults",
      (s) =>
        s.business.runtime.held_connections === 30 &&
        s.business.runtime.worker_enabled === 0 &&
        s.business.unhealthy,
    )
    assert.equal(combined.business.activeFault, "pool")
    assert.equal(combined.incidents.length, 3)
    await expand()
    await custom
      .getByRole("status")
      .filter({ hasText: /Probe failing/ })
      .waitFor()
    await shot("17-combined-fault")
    await held.fill("2")
    await perform("sandbox.configure", () => apply.click())
    const partial = await until(
      "database repaired separately",
      (s) => s.business.runtime.held_connections === 2 && s.business.activeFault === "worker",
    )
    assert(partial.business.unhealthy && !partial.incidents[0].end)
    assert.equal(partial.incidents[0].id, combined.incidents[0].id)
    await custom
      .getByRole("status")
      .filter({ hasText: /dispatch/ })
      .waitFor()
    await shot("18-partial-repair")
    await confirm("Restore sandbox", "sandbox.restore", /clear|restore/i)
    const restored = await until(
      "combined outage recovery",
      (s) => !s.business.unhealthy && s.incidents.every((i) => !!i.end),
    )
    assert.deepEqual(restored.business.runtime, original.business.runtime)
    assert.deepEqual(restored.repo.production, original.repo.files)
    evidence.push({
      label: "Custom outage",
      database: combined.business.runtime.held_connections,
      worker: combined.business.runtime.worker_enabled,
      partial: partial.business.activeFault,
      remaining: restored.business.activeFault,
    })
    evidence.push({
      label: "changes",
      sha: live.repo.current,
      releases: live.repo.releases.length,
      failedCheckoutCount: outage.business.failed,
      incidents: live.incidents.map((i) => i.phase),
    })
  } else {
    await studio.locator(".cm-content").first().waitFor()
    await shot("12-studio-open")
  }
  assert.deepEqual(errors, [])
  console.log("PASS", JSON.stringify({ company: original.company.name, actions, errors }))
} catch (error) {
  if (page && !page.isClosed()) {
    await shot("failure").catch(() => {})
    console.error(
      (
        await page
          .locator("body")
          .innerText()
          .catch(() => "")
      ).slice(-3250),
    )
  }
  console.error(stderr.slice(-1200))
  throw error
} finally {
  writeFileSync(join(run, "evidence.json"), JSON.stringify({ actions, evidence, errors }, null, 2))
  await browser?.close()
  if (announced && server.exitCode === null) {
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
      if (server.exitCode === null) await Promise.race([once(server, "exit"), wait(2000)])
    } catch {}
  }
  if (server.exitCode === null) server.kill()
}
