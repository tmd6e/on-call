import assert from "node:assert/strict"
import { test } from "node:test"
import { execFileSync } from "node:child_process"
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from "node:fs"
import { join } from "node:path"
import { createRepo } from "./repo.ts"

function fixture(t: import("node:test").TestContext, company?: Parameters<typeof createRepo>[2]) {
  const dir = mkdtempSync(join(process.cwd(), ".parcel-test-"))
  t.after(() => rmSync(dir, { force: true, recursive: true, maxRetries: 3 }))
  const repo = createRepo(dir, Date.now, company)
  return {
    dir,
    repo,
    act: (op: string, body: any = {}, name = "Jo") => repo.action("repo." + op, body, name),
  }
}
const order = { stock: 4, price: 1250, quantity: 1, latencyMs: 155, vip: false, attempts: 1 }

test("each company inherits reproducible policies, specific rewards and playable cart replays", (t) => {
  const company = {
    name: "Arc Studio",
    repo: "arc-billing",
    sector: "stationery",
    slug: "arc",
    seed: 1234,
    discount: 14,
    timeout: 760,
    products: [["Brush pens", "Pens", 1035] as [string, string, number]],
  }
  const { repo, act, dir } = fixture(t, company)
  const original = repo.snapshot().files
  assert.match(original["README.md"], /Arc Studio \/ arc-billing/)
  assert.match(original["inventory.ts"], /Brush pens/)
  assert.equal(repo.evaluate({ ...order, vip: true }).total, 1075)
  assert.equal(repo.evaluate(order).timeoutMs, 760)
  assert.deepEqual(createRepo(dir, Date.now, company).snapshot().files, original)
  assert.deepEqual(fixture(t, company).repo.snapshot().files, original)
  const other = fixture(t, { ...company, seed: 817622, discount: 9, timeout: 1320 }).repo
  for (const file of repo.snapshot().editable) assert.notEqual(original[file], other.snapshot().files[file])
  assert.equal(other.evaluate(order).timeoutMs, 1320)
  const first = repo.coworker()!
  const proposed = repo.snapshot().prs[0]
  assert.ok(proposed.checks.every((c) => c.passed))
  const replay = act("check", { files: proposed.files, replay: true }).replay!
  assert.equal(replay.length, 6)
  assert.equal(replay[0].item, "Brush pens")
  assert.ok(replay[0].live.timeoutMs >= replay[0].order.latencyMs)
  assert.ok(replay[0].draft.timeoutMs < replay[0].order.latencyMs)
  assert.equal(repo.evaluate(order).timeoutMs, 760)
  act("review", { id: first.pr, decision: "approve", text: "Push to staging" })
  act("merge", { id: first.pr })
  act("deploy")
  assert.equal(repo.evaluate(order).timeoutMs, 110)
  const repair = repo.coworker()!
  act("request", { id: repair.pr })
  act("merge", { id: repair.pr })
  act("deploy")
  assert.equal(repo.evaluate(order).timeoutMs, 760)
})

test("CI can miss a real payment regression; merges are inert until deployment and rollback survives reboot", (t) => {
  const { dir, repo, act } = fixture(t)
  const initial = repo.snapshot().current
  const id = repo.coworker()!.pr
  assert.ok(repo.snapshot().prs[0].checks.every((c) => c.passed))
  assert.equal(repo.coworker(), null)
  assert.throws(() => act("merge", { id }), /approval/)
  act("request", { id })
  assert.equal(repo.snapshot().prs[0].reviews[0].decision, "changes")
  act("review", { id, decision: "approve", text: "Approved after manual checks." })
  const { sha } = act("merge", { id })
  assert.equal(repo.evaluate(order).timeoutMs, 1200)
  act("deploy", { sha })
  assert.equal(repo.evaluate(order).timeoutMs, 110)
  assert.equal(createRepo(dir).evaluate(order).timeoutMs, 110)
  act("rollback")
  assert.equal(repo.snapshot().current, initial)
  assert.equal(createRepo(dir).evaluate(order).timeoutMs, 1200)
  const repair = repo.coworker()!
  assert.match(repair.message, /Restore authorization/)
  act("request", { id: repair.pr })
  act("merge", { id: repair.pr })
  act("deploy")
  assert.equal(repo.evaluate(order).timeoutMs, 1200)
  assert.match(repo.coworker()!.message, /Tune the retry/)
})

test("concurrent PRs retain independent changes and require explicit resolution when edits overlap", (t) => {
  const { act, repo } = fixture(t)
  const initial = repo.snapshot().files
  const checkout = (ms: number) => ({ "checkout.ts": initial["checkout.ts"].replace("1200", String(ms)) })
  const first = act("commit", { title: "Raise deadline", files: checkout(1400) }).pr
  const second = act("commit", { title: "Lower deadline", files: checkout(900) }, "Andy").pr
  const third = act(
    "commit",
    { title: "Change VIP discount", files: { "pricing.ts": initial["pricing.ts"].replace("0.10", "0.20") } },
    "Eli",
  ).pr
  for (const id of [first, second, third]) act("request", { id })
  act("merge", { id: first })
  assert.throws(() => act("merge", { id: second }), /Main moved/)
  const overlapping = { id: second, title: "Resolve deadline", files: checkout(900) }
  assert.throws(() => act("commit", overlapping), /Main also changed/)
  act("commit", { ...overlapping, resolve: true })
  assert.throws(() => act("merge", { id: second }), /approval/)
  act("request", { id: second })
  act("merge", { id: second })
  act("commit", {
    id: third,
    title: "Update pricing branch",
    files: repo.snapshot().prs.find((p) => p.id === third)!.files,
  })
  act("request", { id: third })
  act("merge", { id: third })
  act("deploy")
  assert.equal(repo.evaluate(order).timeoutMs, 900)
  assert.equal(repo.evaluate({ ...order, vip: true }).total, 1000)
})

test("policy interpreter denies arbitrary code and faulty CI cannot merge", (t) => {
  const { repo, act } = fixture(t)
  const source = repo.snapshot().files["checkout.ts"]
  for (const expr of [
    "process.exit()",
    'Math.constructor("return process")()',
    'order["price"]',
    'globalThis.fetch("https://example.test")',
    "40",
  ]) {
    const checks = act("check", { files: { "checkout.ts": source.replace("1200", expr) } }).checks!
    assert.ok(checks.some((c) => !c.passed))
  }
  const id = act("commit", {
    files: { "checkout.ts": source.replace("1200", "40") },
    title: "Timeout test",
  }).pr
  assert.throws(() => act("review", { id, decision: "approve", text: "LGTM" }), /another engineer/)
  act("review", { id, decision: "approve", text: "LGTM" }, "Kim")
  assert.throws(() => act("merge", { id }), /CI/)
  act("commit", { id, title: "Increase timeout", files: { "checkout.ts": source.replace("1200", "1300") } })
  assert.equal(repo.snapshot().prs[0].reviews.length, 0)
  act("request", { id })
  act("merge", { id })
  act("deploy")
  assert.equal(repo.evaluate(order).timeoutMs, 1300)
})

test("clone and push from an external editor; main remains protected; only explicit sync imports changes", (t) => {
  const { dir, repo, act } = fixture(t)
  const cwd = join(dir, "clone")
  const git = (...args: string[]) =>
    execFileSync("git", ["-c", "user.name=Sam", "-c", "user.email=sam@parcel.test", ...args], {
      cwd: args[0] === "clone" ? dir : cwd,
      encoding: "utf8",
      windowsHide: true,
      stdio: "pipe",
    })
  git("clone", repo.snapshot().origin, cwd)
  git("switch", "-c", "extend-deadline")
  const file = join(cwd, "checkout.ts")
  writeFileSync(file, readFileSync(file, "utf8").replace("1200", "2200"))
  git("commit", "-am", "Extend deadline")
  assert.throws(() => git("push", "origin", "HEAD:main"), /protected|declined/)
  git("push", "origin", "HEAD")
  assert.equal(repo.snapshot().prs.length, 0)
  assert.match(act("sync").message, /Synced 1 branch/)
  const pr = repo.snapshot().prs[0]
  assert.equal(pr.title, "Extend deadline")
  assert.equal(pr.branch, "extend-deadline")
  assert.equal(repo.evaluate(order).timeoutMs, 1200)
  act("request", { id: pr.id })
  act("merge", { id: pr.id })
  act("deploy")
  assert.equal(repo.evaluate(order).timeoutMs, 2200)
})
