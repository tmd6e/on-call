// Exercises the packaged UI against a disposable, loopback-only simulation.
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
const root = process.env.ON_CALL_TEST_OUTPUT || tmpdir(),
  build = resolve(process.env.ON_CALL_BUILD || "../rooms-test-build")
assert(
  existsSync(join(build, "game.mjs")) && existsSync(join(build, "out", "index.html")),
  "Missing isolated browser bundle.",
)
const run = mkdtempSync(join(root, "tutorial-ui-")),
  data = join(run, "save")
mkdirSync(data)
console.log("Tutorial evidence:", run)
const probe = createServer()
probe.listen(0, "127.0.0.1")
await once(probe, "listening")
const port = probe.address().port,
  url = "http://127.0.0.1:" + port
await new Promise((done) => probe.close(done))
const env = { ...process.env, RELAY_DATA: data, RELAY_OPEN: "0", HOST_BIND: "127.0.0.1", PORT: String(port) }
for (const key of Object.keys(env)) {
  if (
    /^(PUBLIC_URL|LAN.*|RELAY_LAN.*|REDIS_URL|PAYMENT_PROBE|METRICS_PORT|DATABASE_URL|TEAM_MODEL.*|CODE_MODEL.*|OPENAI_.*|LLM_.*|RELAY_MODEL.*|NTFY.*|WEBHOOK.*)$/i.test(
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
  announced = false,
  measuring = false
const report = { tasks: [], cases: [], screens: [], writes: [], errors: [], checked: [] }
child.stdout.on("data", (chunk) => (stdout += chunk))
child.stderr.on("data", (chunk) => (stderr += chunk))
const desktop = { width: 1440, height: 900 },
  mobile = { width: 390, height: 844 }
const button = (name, scope = page) =>
  scope
    .getByRole("button", { name, exact: typeof name === "string" })
    .filter({ visible: true })
    .first()
const click = (name, scope) => button(name, scope).click()
const waitText = (selector, value) => page.locator(selector).filter({ hasText: value }).first().waitFor()
const state = async () => {
  const response = await page.request.get(url + "/api/state")
  assert(response.ok(), "Expected an authenticated solo test server.")
  const s = await response.json()
  assert(s.journal && s.game.mode === "internship" && s.host && !s.room)
  return s
}
const screen = async (label, scrollTop = false) => {
  if (scrollTop) await page.locator('.os-scroll[data-app="internship"]').evaluate((el) => el.scrollTo(0, 0))
  await page.waitForTimeout(180)
  const geometry = await page.evaluate(() => ({
    viewport: [innerWidth, innerHeight],
    contentWidth: document.documentElement.scrollWidth,
    overflow: [
      ...document.querySelectorAll(
        ".crt-on .os-scroll,.tutor,.tutor-index,.tutor-task,.tutor-case,.tutor-stages,.tutor-log",
      ),
    ]
      .filter((el) => el.clientWidth && el.scrollWidth > el.clientWidth + 2)
      .map((el) => [el.className, el.scrollWidth - el.clientWidth]),
  }))
  report.screens.push({ label, ...geometry })
  await page.screenshot({ path: join(run, label + ".png"), animations: "disabled" })
  if (geometry.contentWidth > geometry.viewport[0] + 2 || geometry.overflow.length)
    report.errors.push([label, geometry])
}
const tasks = [
  "Scope a ticket",
  "Reproduce a retry",
  "Find the database row",
  "Ask for help",
  "Trace a function",
  "Test a small change",
  "Request a code review",
  "Demo and hand off",
]
const cases = [
  ["Provider slowdown", "Route to standby", "New payments complete before"],
  ["Connection leak", "Recycle pool", "The pool has free slots"],
  ["Bad stock import", "Restore stock", "Warehouse counts match"],
  ["Campaign surge", "Scale checkout", "New 429 errors stop"],
  ["Stalled fulfillment", "Restart worker", "Older orders move to shipped"],
  ["Bad checkout release", "Roll back to the last healthy deployment", "The healthy version is live"],
  ["Unreachable payment service", "Escalate to the host", "The payment check succeeds"],
]
const openLibrary = async () => {
  await click("Tutorial library")
  await waitText(".tutor-task h2", tasks[0])
}
const openPractice = async () => {
  await click("Incident practice")
  await waitText(".tutor-context", "never page anyone")
  await page.locator(".tutor-case").waitFor()
}
try {
  for (let i = 0; i < 160 && !stdout.includes(data); i++) {
    if (child.exitCode !== null) throw Error("Server exited: " + stderr)
    await wait(125)
  }
  assert(
    stdout.includes(":" + port) && stdout.includes(data),
    "Expected this test's loopback server and save folder. " + stdout + stderr,
  )
  announced = true
  const executablePath =
    process.env.CHROMIUM_PATH ||
    [
      "C:/Program Files/Google/Chrome/Application/chrome.exe",
      "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    ].find(existsSync)
  assert(executablePath, "Chrome or Edge required")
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
  const context = await browser.newContext({ viewport: desktop, serviceWorkers: "block" })
  await context.route("**/*", (route) => {
    const req = route.request(),
      target = new URL(req.url())
    if (target.origin !== url) {
      report.errors.push("Blocked off-server fetch: " + target.origin)
      return route.abort()
    }
    if (measuring && req.method() !== "GET" && req.method() !== "HEAD") {
      report.writes.push([req.method(), target.pathname, req.postDataJSON()?.type])
    }
    return route.continue()
  })
  await context.routeWebSocket(new RegExp("^(?!ws://127[.]0[.]0[.]1:" + port + "/)"), (ws) => {
    report.errors.push("Blocked off-server socket")
    ws.close()
  })
  page = await context.newPage()
  page.setDefaultTimeout(15000)
  page.on("pageerror", (e) => report.errors.push(e.message))
  page.on("response", (r) => {
    if (r.status() >= 400) report.errors.push([r.status(), new URL(r.url()).pathname])
  })
  await page.goto(url)
  await click(/^Internship\b/i, page.locator(".mainmenu"))
  await click("Accept offer")
  await page.waitForURL(url + "/#office")
  await page.locator(".officewrap .quotahud").waitFor()
  await page.keyboard.down("Alt")
  await page.locator(".officewrap .quotahud").click()
  await page.keyboard.up("Alt")
  await waitText(".learn-heading h1", "Your first week")
  // Freeze background sales before the baseline. No game writes are expected from here onward.
  const pause = await page.request.post(url + "/api/action", {
    data: { type: "clock", body: { speed: 0 } },
    headers: { Origin: url },
  })
  assert(pause.ok(), "Failed to freeze disposable test clock")
  const before = await state()
  assert.equal(before.speed, 0)
  assert.equal(before.incidents.length, 0)
  assert.deepEqual(before.journal.done, [])
  measuring = true
  await openLibrary()
  await screen("01-task-library", true)
  assert.equal(await page.locator(".tutor-index button").count(), tasks.length)
  for (const [i, title] of tasks.entries()) {
    await page.locator(".tutor-index button").nth(i).click()
    await waitText(".tutor-task h2", title)
    const steps = await page.locator(".tutor-steps li").allInnerTexts()
    assert.equal(steps.length, 4)
    assert(steps.every((step) => step.length > 25))
    if (i === 0) assert(steps[0].includes(before.journal.ticket))
    if (i === 2) {
      assert(steps.join(" ").includes("SELECT id, status, amount, trace FROM orders"))
      await click("Start with the retry")
      await waitText(".tutor-task h2", tasks[1])
    }
    if (i === 5) {
      assert(
        steps[1].includes(String(before.journal.target)) &&
          steps[1].includes(String(before.journal.target - 100)),
      )
      await screen("02-code-task", true)
    }
    report.tasks.push(title)
  }
  await page.setViewportSize(mobile)
  await page.getByLabel("Choose a task").selectOption("scope")
  await waitText(".tutor-task h2", tasks[0])
  await screen("03-mobile-guide", true)
  await click("Open Trello")
  await page.locator(".rt-board").waitFor()
  await click("Guide", page.locator(".guide-strip"))
  await openLibrary()
  await openPractice()
  await page.getByLabel("Choose a practice case").selectOption("worker")
  await waitText(".tutor-case h2", "Stalled fulfillment")
  await page.getByLabel("Choose a practice case").selectOption("gateway")
  await screen("04-mobile-practice", true)
  await waitText(".tutor-index header", "0 / 7 complete")
  console.log("All eight guides, personalized examples, prerequisite, tool link and mobile picker passed.")
  for (const [i, [title, fix, proof]] of cases.entries()) {
    await waitText(".tutor-case h2", title)
    await click("Acknowledge page")
    await waitText(".tutor-case h3", "Which action would help?")
    const choices = page.locator(".tutor-choices button")
    assert.equal(await choices.count(), 3)
    if (i === 0 || i === 1) {
      await choices.filter({ hasNotText: fix }).first().click()
      await waitText(".tutor-choices .learn-feedback", "Try again")
      assert.equal(await page.locator('.tutor-choices [aria-pressed="true"]').count(), 1)
      assert((await page.locator(".learn-feedback p").innerText()).length > 30)
      await page.locator(".learn-feedback").scrollIntoViewIfNeeded()
      await screen(i === 0 ? "05-mobile-coaching" : "07-desktop-coaching")
    }
    await choices.filter({ hasText: fix }).click()
    await waitText(".tutor-case h3", "What would confirm recovery?")
    await choices.filter({ hasText: "as soon as the first health check passes" }).click()
    await waitText(".learn-feedback", "20 simulated seconds")
    assert.equal(await button("Resolve practice incident").count(), 0)
    await choices.filter({ hasText: proof }).click()
    await waitText(".tutor-healthy", "Stable for 20s")
    await click("Resolve practice incident")
    await waitText(".tutor-dialogue", "Practice complete")
    await waitText(".tutor-index header", i + 1 + " / 7 complete")
    assert((await page.locator(".tutor-case .learn-takeaway p").innerText()).length > 30)
    report.cases.push(title)
    console.log("Passed:", title)
    if (i === 0) {
      await page.setViewportSize(desktop)
      await page.reload()
      await openLibrary()
      await openPractice()
      await waitText(".tutor-index header", "1 / 7 complete")
      await waitText(".tutor-case h2", cases[1][0])
      await screen("06-resumed-practice", true)
    } else if (i === cases.length - 1) {
      await screen("08-completed-practice", true)
      await click("Practice again")
      await button("Acknowledge page").waitFor()
      await waitText(".tutor-index header", "7 / 7 complete")
    } else await click("Next case")
  }
  await page.reload()
  await click("Incident practice", page.locator(".learn-footer"))
  await waitText(".tutor-index header", "7 / 7 complete")
  assert.equal(await page.locator(".tutor-index .learn-mark").count(), 7)
  await click("First-week guide")
  await waitText(".learn-heading h1", "Your first week")
  const after = await state()
  for (const field of [
    "now",
    "speed",
    "business",
    "journal",
    "game",
    "incidents",
    "repo",
    "pager",
    "score",
    "team",
  ]) {
    assert.deepEqual(after[field], before[field], "Library changed paused server state: " + field)
    report.checked.push(field)
  }
  assert.deepEqual(report.writes, [], "Library sent a game write")
  assert.deepEqual(report.errors, [])
  console.log(
    "PASS",
    JSON.stringify({
      tasks: report.tasks.length,
      incidents: report.cases.length,
      screens: report.screens.length,
      writes: report.writes,
      unchanged: report.checked,
      errors: report.errors,
    }),
  )
} catch (e) {
  if (page && !page.isClosed()) {
    await screen("failure").catch(() => {})
    console.error(
      (
        await page
          .locator("body")
          .innerText()
          .catch(() => "")
      ).slice(0, 1600),
    )
  }
  console.error(stderr.slice(-1500))
  throw e
} finally {
  writeFileSync(join(run, "evidence.json"), JSON.stringify(report, null, 2))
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
