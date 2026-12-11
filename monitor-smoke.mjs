// All browser actions stay within a fresh test server on a unique loopback port.
import { chromium } from "playwright-core"
import assert from "node:assert/strict"
import { spawn } from "node:child_process"
import { createHmac } from "node:crypto"
import { once } from "node:events"
import { existsSync, mkdtempSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { createServer } from "node:net"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { setTimeout as wait } from "node:timers/promises"

const root = dirname(fileURLToPath(import.meta.url))
const build = process.argv[2] ? resolve(process.argv[2]) : join(root, "portable")
assert(
  existsSync(join(build, "game.mjs")) && existsSync(join(build, "out", "index.html")),
  "Run npm run build and node make-portable.mjs first.",
)
const run = mkdtempSync(join(process.env.MONITOR_TEST_OUTPUT || tmpdir(), "monitor-ui-"))
const data = join(run, "save")
mkdirSync(data)
console.log("Monitor smoke evidence:", run)
const probe = createServer()
probe.listen(0, "127.0.0.1")
await once(probe, "listening")
const port = probe.address().port,
  url = "http://127.0.0.1:" + port
await new Promise((resolve) => probe.close(resolve))
const env = { ...process.env, RELAY_DATA: data, RELAY_OPEN: "0", HOST_BIND: "127.0.0.1", PORT: String(port) }
for (const key of Object.keys(env)) {
  if (
    /^(PUBLIC_URL|REDIS_URL|PAYMENT_PROBE|METRICS_PORT|DATABASE_URL|TEAM_MODEL.*|CODE_MODEL.*|OPENAI_.*|LLM_.*|RELAY_MODEL.*)$/i.test(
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
  page,
  stdout = "",
  stderr = "",
  announced = false
const errors = [],
  metrics = [],
  actions = []
child.stdout.on("data", (s) => (stdout += s))
child.stderr.on("data", (s) => (stderr += s))
const shot = async (name) => {
  await page.waitForTimeout(240)
  await page.screenshot({ path: join(run, name + ".png"), animations: "disabled" })
}
try {
  for (let i = 0; i < 160 && !stdout.includes(data); i++) {
    if (child.exitCode !== null) throw Error("Server stopped before startup. " + stderr)
    await wait(100)
  }
  assert(
    stdout.includes(":" + port) && stdout.includes(data),
    "Test server failed to confirm its isolated save and port. " + stdout + stderr,
  )
  announced = true
  const executablePath =
    process.env.CHROMIUM_PATH ||
    [
      "C:/Program Files/Google/Chrome/Application/chrome.exe",
      "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    ].find(existsSync)
  browser = await chromium.launch({
    executablePath,
    headless: true,
    args: ["--enable-unsafe-swiftshader", "--no-first-run", "--disable-background-networking"],
  })
  page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  page.setDefaultTimeout(10500)
  page.on("pageerror", (e) => errors.push(e.message))
  page.on("response", (r) => {
    if (r.status() >= 400 && !r.url().endsWith("/api/state")) errors.push(r.status() + " " + r.url())
    if (r.url() === url + "/api/action") actions.push(r.request().postDataJSON()?.type)
  })
  await page.route("**/*", (route) =>
    new URL(route.request().url()).origin === url ? route.continue() : route.abort(),
  )
  const button = (name, scope = page) =>
    scope.getByRole("button", { name, exact: typeof name === "string" }).first()
  const glass = page.locator(".crt-on [data-computer-glass]").first()
  const back = page.locator('button[data-return-office][aria-label="Back to office"]:visible').first()
  const use = page.locator('.officewrap button[title="Use computer"]:visible').first()
  const routes = {
    overview: ".relaypage:has(.kpis)",
    code: ".rp:has(.rp-editor)",
    ide: ".st:has(.cm-content)",
    chat: ".rt-root:has(.rt-chat)",
    incidents: ".relaypage:has(.panel.empty),.relaypage:has(.incnav)",
    board: ".rt-root:has(.rt-board)",
    inbox: ".rt-root:has(.rt-mail)",
    deploys: ".rp:has(.rp-history)",
    pager: ".relaypage:has(.hours)",
    sql: ".biz:has(.biz-sql)",
    logs: ".biz:has(.biz-logtable)",
    store: ".biz:has(.biz-catalog)",
    career: ".rt-root:has(.rt-career)",
  }
  const check = (ok, msg) => {
    if (!ok) {
      console.error("FAIL", msg)
      errors.push(msg)
    }
  }
  await page.goto(url)
  await button("New game").click()
  await page.getByPlaceholder("Sam Rivera").fill("Morgan Monitor")
  await button("Accept offer").click()
  await page.waitForURL(url + "/#office")
  const office = page.locator(".officewrap .ofc canvas").first()
  await office.waitFor({ state: "visible" })
  await use.waitFor({ state: "visible" })
  await page.waitForTimeout(650)
  assert(
    await page.locator(".crt-view[data-projecting]").count(),
    "Desktop is missing from the physical monitor.",
  )
  const originalCanvas = await office.elementHandle()
  assert(originalCanvas)
  const initial = await (await page.request.get(url + "/api/state")).json()
  assert.equal(initial.user, "Morgan Monitor")
  const sameCanvas = async (label) => {
    const same = await originalCanvas.evaluate(
      (el) => el.isConnected && document.querySelector(".officewrap .ofc canvas") === el,
    )
    check(same, label + " replaced the 3D office canvas.")
  }
  let resume = "desktop"
  const desktop = async (label) => {
    await use.click()
    await page.waitForURL(url + "/#" + resume)
    await glass.waitFor({ state: "visible" })
    await back.waitFor({ state: "visible" })
    await page.waitForTimeout(380)
    if (resume !== "desktop") {
      await glass.locator(routes[resume]).first().waitFor()
      if (resume === "ide") {
        const source = glass.locator('.oc-editor [aria-label="checkout.ts source"]')
        assert(
          await source.evaluate((e) => e.textContent.includes("// qie-")),
          "Uncommitted editor change was lost on standing up.",
        )
        await shot(label + "-resumed")
        await source.click()
        await page.keyboard.press("Control+z")
      }
      await button("Desktop", glass.locator(".os-dock")).click()
      await page.waitForURL(url + "/#desktop")
    }
    await sameCanvas(label)
    await glass.locator(".os-icons").waitFor()
    const result = await glass.evaluate((node) => ({
      body: node.innerText.slice(0, 560),
      actions: [...node.querySelectorAll(".os-icons button")]
        .filter((b) => b.getBoundingClientRect().width > 0)
        .map((b) => b.getAttribute("aria-label") || b.title || b.innerText)
        .filter(Boolean),
    }))
    check(
      result.actions.length === Object.keys(routes).length,
      label + " did not expose all launcher entries. " + JSON.stringify(result),
    )
    console.log(label, "launcher", result.actions.slice(0, 20))
  }
  const leave = async (mode, label) => {
    resume = new URL(page.url()).hash.slice(1)
    if (mode === "button") await back.click()
    else await page.keyboard.press("Escape")
    await page.waitForURL(url + "/#office")
    await glass.waitFor({ state: "hidden" })
    await use.waitFor({ state: "visible" })
    await sameCanvas(label)
    await page.waitForTimeout(180)
  }
  const inspect = async (label, selector) => {
    const report = await page.evaluate(
      ({ selector }) => {
        const glass = document.querySelector(".crt-on [data-computer-glass]")
        const back = document.querySelector('.crt-on button[data-return-office][aria-label="Back to office"]')
        const app = selector ? document.querySelector(selector) : glass
        const rect = (el) => {
          if (!el) return null
          const b = el.getBoundingClientRect()
          return {
            left: Math.round(b.left),
            top: Math.round(b.top),
            right: Math.round(b.right),
            bottom: Math.round(b.bottom),
            width: Math.round(b.width),
            height: Math.round(b.height),
          }
        }
        const g = rect(glass),
          a = rect(app),
          b = rect(back)
        let clipped = { ...a }
        const ancestry = []
        for (let p = app?.parentElement; p && p !== glass?.parentElement; p = p.parentElement) {
          const c = getComputedStyle(p),
            box = rect(p)
          ancestry.push([String(p.className).slice(0, 50), c.overflowX, c.overflowY, box.width, box.height])
          if (c.overflowX !== "visible") {
            clipped.left = Math.max(clipped.left, box.left)
            clipped.right = Math.min(clipped.right, box.right)
          }
          if (c.overflowY !== "visible") {
            clipped.top = Math.max(clipped.top, box.top)
            clipped.bottom = Math.min(clipped.bottom, box.bottom)
          }
        }
        const hit = b && document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2)
        const inViewport = (r) =>
          !!r && r.left >= -2 && r.top >= -2 && r.right <= innerWidth + 2 && r.bottom <= innerHeight + 2
        const contained = !!(
          g &&
          a &&
          glass.contains(app) &&
          clipped.left >= g.left - 2 &&
          clipped.right <= g.right + 2 &&
          clipped.top >= g.top - 2 &&
          clipped.bottom <= g.bottom + 2 &&
          clipped.right - clipped.left > 180 &&
          clipped.bottom - clipped.top > 75
        )
        const screenWidth = document.documentElement.scrollWidth
        return {
          viewport: [innerWidth, innerHeight],
          screenWidth,
          glass: g,
          app: a,
          visible: clipped,
          back: b,
          contained,
          ancestry,
          glassVisible: inViewport(g),
          backUsable: inViewport(b) && back.contains(hit) && !back.disabled,
          backCount: [...document.querySelectorAll('button[aria-label="Back to office"]')].filter(
            (el) => el.getBoundingClientRect().width > 0,
          ).length,
          hit: hit?.outerHTML.slice(0, 100),
        }
      },
      { selector },
    )
    metrics.push({ label, ...report })
    console.log(
      label,
      report.contained ? "inside" : "OUTSIDE",
      report.backUsable ? "back ok" : "NO BACK",
      "app",
      report.app?.width + "x" + report.app?.height,
    )
    check(report.screenWidth <= report.viewport[0] + 2, label + " overflows the browser horizontally.")
    check(report.glassVisible, label + " glass spills outside the viewport.")
    check(report.contained, label + " app escapes the glass or is too small. " + JSON.stringify(report))
    check(report.backUsable, label + " Back to office button unavailable. " + JSON.stringify(report))
    await sameCanvas(label)
  }
  async function typeWithOfficeBlocked(label) {
    const editor = page.locator('.oc-editor [aria-label="checkout.ts source"]').first()
    await editor.waitFor({ state: "visible" })
    if ((await button("Close Patch").isVisible()) && page.viewportSize().width < 600)
      await button("Close Patch").click()
    if ((await button("Close sidebar").isVisible()) && page.viewportSize().width < 600)
      await button("Close sidebar").click()
    await editor.click()
    await page.keyboard.press("Control+Home")
    const needle = "qie-" + label
    await page.keyboard.type("// " + needle + " ", { delay: 40 })
    await page.waitForTimeout(100)
    check(page.url() === url + "/#ide", label + " editor keystrokes activated an office shortcut.")
    check(
      await editor.evaluate((e, needle) => e.textContent.includes(needle), needle),
      label + " editor did not receive q/i/e.",
    )
    check(
      (await page.locator("dialog[open], [role=dialog]:visible").count()) === 0,
      label + " editor opened a dialog when typing q/i/e.",
    )
    check(
      await editor.evaluate((e) => e === document.activeElement || e.contains(document.activeElement)),
      label + " editor lost focus.",
    )
  }
  for (const [size, width, height] of [
    ["wide", 1440, 900],
    ["phone", 390, 844],
  ]) {
    await page.setViewportSize({ width, height })
    await page.waitForTimeout(380)
    await shot(size + "-00-office")
    await desktop(size + "-desktop")
    await inspect(size + "-desktop", null)
    await shot(size + "-01-desktop")
    await leave("button", size + "-desktop-click")
    await desktop(size + "-desktop-esc")
    await leave("escape", size + "-desktop-esc")
    await desktop(size + "-launcher")
    for (const [id, selector] of Object.entries(routes)) {
      const label = size + "-" + id
      try {
        if (id === "overview") await button("Overview", glass.locator(".os-icons")).click()
        else if (id === "ide") await button("Switch to Studio IDE", glass).click()
        else if (id === "chat" && (await glass.locator(".os-icons").isVisible()))
          await button("Slack", glass.locator(".os-icons")).click()
        else
          await page.evaluate((route) => {
            location.hash = route
          }, id)
        await page.waitForURL(url + "/#" + id)
        await page.locator(selector).first().waitFor({ state: "visible", timeout: 6000 })
        await back.waitFor({ state: "visible", timeout: 3500 })
        await page.waitForTimeout(170)
        await inspect(label, selector)
        if (["overview", "ide", "code", "chat", "board", "store", "career"].includes(id)) await shot(label)
        if (id === "ide") {
          await typeWithOfficeBlocked(size)
          await leave("button", label + "-return")
          await desktop(label + "-launcher")
        }
      } catch (e) {
        check(false, label + " " + e.message.slice(0, 450))
        await shot(label + "-failure").catch(() => {})
      }
    }
    await leave("escape", size + "-career-esc")
    await shot(size + "-returned")
  }
  await page.setViewportSize({ width: 320, height: 568 })
  await desktop("small-phone")
  assert(
    await glass.evaluate(
      (el) =>
        el.querySelector(".os-note").getBoundingClientRect().bottom <=
        el.querySelector(".os-icons").getBoundingClientRect().top,
    ),
    "Task note overlaps the launcher.",
  )
  await shot("small-phone")
  const final = await (await page.request.get(url + "/api/state")).json()
  assert.equal(initial.repo.current, final.repo.current)
  assert.equal(initial.repo.main, final.repo.main)
  assert.equal(metrics.length, 2 * (Object.keys(routes).length + 1))
  assert.deepEqual(errors, [])
  console.log(
    "PASS",
    JSON.stringify({ company: initial.company.name, views: metrics.length, actions, errors }),
  )
} catch (e) {
  if (page && !page.isClosed()) {
    await shot("failure").catch(() => {})
    console.error(
      (
        await page
          .locator("body")
          .innerText()
          .catch(() => "")
      ).slice(0, 2400),
    )
  }
  console.error(stderr.slice(-1800))
  throw e
} finally {
  writeFileSync(join(run, "evidence.json"), JSON.stringify({ metrics, actions, errors }, null, 2))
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
