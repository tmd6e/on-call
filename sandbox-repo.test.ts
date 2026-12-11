import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { mkdirSync, mkdtempSync, rmSync } from "node:fs"
import { join } from "node:path"
import { test, type TestContext } from "node:test"
import { generateCompany } from "./company.ts"
import { createRepo } from "./repo.ts"

const cart = { price: 1300, quantity: 2, stock: 3, attempts: 1, vip: false, latencyMs: 95 }
function fixture(t: TestContext) {
  const dir = mkdtempSync(join(process.cwd(), ".sandbox-repo-"))
  t.after(() => rmSync(dir, { recursive: true, force: true, maxRetries: 3 }))
  const company = generateCompany(49786)
  const repo = createRepo(dir, () => 12345, company)
  const initial = repo.snapshot()
  const git = (...args: string[]) =>
    execFileSync("git", ["--git-dir=" + initial.origin, ...args], { windowsHide: true, encoding: "utf8" })
  const change = (expr: string) => ({
    "checkout.ts": initial.files["checkout.ts"].replace(/const baseMs = \d+/, "const baseMs = " + expr),
  })
  return { dir, company, repo, initial, git, change }
}

test("sandbox deploys failing business checks to Git and live checkout, then restores the launch commit's rules", (t) => {
  const { repo, change, git, company, dir, initial } = fixture(t)
  const pending = repo.coworker()!
  const edit = {
    ...initial.files,
    ...change("40"),
    "pricing.ts": initial.files["pricing.ts"].replace(/return [^\n]+/, "return 1"),
    "inventory.ts": initial.files["inventory.ts"].replace(/return [^\n]+/, "return false"),
  }
  const result = repo.sandbox(edit, initial.main, "Mira")
  assert.equal(result.deployed, true)
  assert.ok(result.checks[0].passed && result.checks.some((c) => !c.passed))
  assert.match(result.message, /checks failed/)
  assert.deepEqual(repo.evaluate(cart), { total: 1, allowed: false, timeoutMs: 40 })
  const deployed = repo.snapshot()
  assert.equal(deployed.current, result.sha)
  assert.equal(deployed.main, result.sha)
  assert.equal(deployed.deployments[0].author, "Mira")
  assert.equal(deployed.deployments[0].at, 12345)
  assert.equal(deployed.prs.length, 1)
  assert.equal(deployed.prs[0].stale, true)
  assert.throws(() => repo.action("repo.merge", { id: pending.pr }, "Mira"), /Main moved/)
  assert.equal(git("rev-parse", "main").slice(0, 10), result.sha)
  assert.equal(git("rev-parse", "main^").slice(0, 10), initial.main)
  assert.equal(git("log", "-1", "--format=%an").trim(), "Mira")
  for (const file of initial.editable) assert.equal(git("show", "main:" + file), edit[file])
  const resumed = createRepo(dir)
  assert.deepEqual(resumed.evaluate(cart), repo.evaluate(cart))
  assert.throws(() => resumed.sandbox(null, initial.main, "Mira"), /Main moved/)
  assert.throws(() => resumed.sandbox(change("900"), initial.main, "Mira"), /Main moved/)
  const reset = resumed.sandbox(null, result.sha, "Ivy")
  assert.ok(reset.checks.every((c) => c.passed))
  assert.notEqual(reset.sha, initial.main)
  assert.deepEqual(resumed.snapshot().production, initial.files)
  assert.equal(resumed.evaluate(cart).timeoutMs, company.timeout)
  assert.equal(git("rev-parse", "main^").slice(0, 10), result.sha)
  assert.equal(git("rev-parse", "main^{tree}"), git("rev-parse", "main~2^{tree}"))
  const restored = createRepo(dir)
  assert.equal(restored.snapshot().deployments.length, 3)
  assert.equal(restored.evaluate(cart).timeoutMs, company.timeout)
  restored.action("repo.rollback", {}, "Ivy")
  assert.equal(restored.evaluate(cart).timeoutMs, 40)
  restored.sandbox(null, reset.sha, "Ivy")
  assert.equal(restored.evaluate(cart).timeoutMs, company.timeout)
})

test("sandbox rejects source outside the interpreter, invalid input and silent no-ops before touching Git", (t) => {
  const { initial, change, repo, git } = fixture(t)
  const noOp = repo.sandbox(null, initial.main, "Guest")
  assert.equal(noOp.deployed, false)
  assert.equal(noOp.sha, initial.main)
  for (const raw of [
    {},
    initial.files,
    change("process.exit()"),
    change("Math.constructor('return process')()"),
    change("order['price']"),
    change("1; while (true) {}"),
    change("("),
    { "checkout.ts": "a".repeat(8193) },
    { "pricing.ts": "\0" },
    { ...change("45"), "order.ts": "" },
    { ...change("45"), "../checkout.ts": "" },
    { ...change("45"), "README.md": "# Injected" },
    { ...change("45"), "checkout.test.mjs": "process.exit()" },
    { "inventory.ts": false },
    [],
    undefined,
  ]) {
    assert.throws(() => repo.sandbox(raw as Record<string, string> | null, initial.main, "Guest"))
  }
  assert.throws(() => repo.sandbox(change("45"), "", "Guest"), /Main moved/)
  assert.deepEqual(repo.snapshot(), initial)
  assert.equal(git("rev-list", "--count", "main").trim(), "1")
  const release = repo.sandbox(change("45"), initial.main, "Guest")
  assert.equal(repo.evaluate(cart).timeoutMs, 45)
  assert.equal(repo.snapshot().current, release.sha)
  assert.equal(repo.snapshot().files["pricing.ts"], initial.files["pricing.ts"])
})

test("a failed sandbox save restores the Git ref, release list and running policy together", (t) => {
  const { dir, repo, initial, git, change, company } = fixture(t)
  mkdirSync(join(dir, "repo.json.tmp"))
  assert.throws(() => repo.sandbox(change("20"), initial.main, "Mira"), /EISDIR|EACCES|EPERM/)
  assert.deepEqual(repo.snapshot(), initial)
  assert.equal(git("rev-parse", "main").slice(0, 10), initial.main)
  assert.equal(createRepo(dir).evaluate(cart).timeoutMs, company.timeout)
})
