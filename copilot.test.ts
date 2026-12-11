import { test, type TestContext } from "node:test"
import assert from "node:assert/strict"
import { join } from "node:path"
import { mkdtempSync, rmSync } from "node:fs"
import { generateCompany } from "./company.ts"
import { createRepo } from "./repo.ts"
import { assist, modelAvailable } from "./copilot.ts"

function fixture(t: TestContext, seed = 817622) {
  const dir = mkdtempSync(join(process.cwd(), ".copilot-test-"))
  t.after(() => rmSync(dir, { recursive: true, force: true, maxRetries: 3 }))
  const company = generateCompany(seed)
  const repo = createRepo(dir, Date.now, company)
  const initial = repo.snapshot()
  const files = { ...initial.files }
  const ctx = {
    repo: initial,
    company,
    user: "Private Name",
    check: (draft: Record<string, string>) =>
      repo.action("repo.check", { files: draft, replay: true }, "Sam"),
  }
  const ask = (mode: string, prompt: string, extra: any = {}) =>
    assist(ctx, { mode, prompt, file: "checkout.ts", files, ...extra })
  return { repo, files, ask, ctx, company }
}

test("The assistant reviews real cart failures missed by CI, repairs its preview, and leaves Git unchanged", async (t) => {
  const { repo, ctx, ask, company, files } = fixture(t)
  const pr = repo.coworker()!
  ctx.repo = repo.snapshot()
  const draft = ctx.repo.prs[0].files
  const before = JSON.stringify(ctx.repo)
  const review = await ask("review", "Review PR #" + pr.pr)
  assert.match(review.text, /6\/6 checks passed/)
  assert.match(review.text, /480 ms/)
  assert.match(review.text, /110 ms/)
  assert.equal(review.edits.length, 0)
  const fixed = await ask("edit", "Fix the failing checks and replay all carts", { files: draft })
  assert.equal(fixed.edits.length, 1)
  assert.equal(fixed.edits[0].before, draft["checkout.ts"])
  assert.equal(fixed.edits[0].after, files["checkout.ts"])
  assert.equal(fixed.replay?.[0].draft.timeoutMs, company.timeout)
  assert.equal(JSON.stringify(repo.snapshot()), before)
  const reset = await ask("edit", "Restore this file from production", { files: draft })
  assert.equal(reset.edits[0].after, files["checkout.ts"])
  const diff = await ask("ask", "What changed vs main?", { files: draft })
  assert.match(diff.text, /checkout\.ts:\d+/)
  assert.match(diff.text, /baseMs = 110/)
})

test("Edit mode understands units, discounts, follow-ups and purchase limits across generated policies", async (t) => {
  for (const seed of [0, 104, 91444]) {
    const { files, ask, company } = fixture(t, seed)
    const result = await ask("edit", "Set the timeout to 1.5 seconds and set the VIP discount to 15%")
    assert.equal(result.edits.length, 2)
    assert.equal(result.replay?.[0].draft.timeoutMs, 1500)
    assert.equal(result.replay?.[1].draft.total, Math.round(company.products[0][2] * 2 * 0.85))
    assert.ok(result.checks?.every((c) => c.passed))
    const history = [
      { role: "user", content: "Set the VIP discount to 15%" },
      { role: "assistant", content: "Preview ready." },
    ]
    const follow = await ask("edit", "Actually make it 19 instead", { history })
    assert.equal(follow.edits[0].file, "pricing.ts")
    assert.equal(follow.replay?.[1].draft.total, Math.round(company.products[0][2] * 2 * 0.81))
    const stock = await ask("edit", "Set the guest limit to 5 units")
    assert.equal(stock.edits[0].file, "inventory.ts")
    assert.ok(stock.checks?.every((c) => c.passed))
    const increased = await ask("edit", "Increase baseMs by 100 ms")
    assert.equal(
      increased.edits[0].after,
      files["checkout.ts"].replace("baseMs = " + company.timeout, "baseMs = " + (company.timeout + 100)),
    )
    assert.ok(increased.replay?.every((r) => r.draft.timeoutMs === r.live.timeoutMs + 100))
    const repeat = await ask("edit", "Do that", {
      history: [{ role: "user", content: "Set the timeout to 1,500 ms" }],
    })
    assert.equal(repeat.replay?.[0].draft.timeoutMs, 1500)
  }
})

test("Syntax diagnostics and precise intern coaching use the current draft and private journal", async (t) => {
  const { ask, ctx, company, files } = fixture(t)
  const bad = { ...files, "inventory.ts": files["inventory.ts"].replace("return ", "return invalid( ") }
  const diagnostic = await ask("review", "Why did checks fail?", { files: bad })
  assert.match(diagnostic.text, /inventory\.ts/)
  const fixed = await ask("edit", "Fix it", {
    files: bad,
    history: [{ role: "user", content: "Which policies fail?" }],
  })
  assert.equal(fixed.edits[0].file, "inventory.ts")
  assert.equal(fixed.edits[0].after, files["inventory.ts"])
  const exp = await ask("ask", "Explain this selection in plain English", { selection: "order.attempts > 1" })
  assert.match(exp.text, /checkout\.ts:\d+/)
  assert.match(exp.text, /retry allowance/)
  const journal = {
    ticket: "DEV-7",
    focus: "sql",
    day: 2,
    receipt: { id: 124 },
    target: company.timeout + 100,
  }
  const plan = await assist(
    { ...ctx, journal },
    { mode: "plan", prompt: "Help with my internship ticket", files },
  )
  assert.match(plan.text, /WHERE id = 124/)
  assert.equal(plan.edits.length, 0)
  const patch = await assist(
    { ...ctx, journal },
    { mode: "edit", prompt: "Implement my internship ticket", files },
  )
  assert.equal(patch.replay?.length, 6)
  assert.ok(patch.replay!.every((r) => r.draft.timeoutMs === r.live.timeoutMs + 100))
  const unsafe = await ask("edit", "Set the VIP discount to 100%")
  assert.equal(unsafe.edits.length, 0)
  await assert.rejects(ask("edit", "bad", { files: { "checkout.ts": "x".repeat(8193) } }), /8,192/)
})

test("Model requests require explicit opt-in, minimize data and reject executable or out-of-scope patches", async (t) => {
  const { files, ctx } = fixture(t)
  for (const key of ["CODE_MODEL", "CODE_MODEL_URL", "CODE_MODEL_KEY"]) {
    const old = process.env[key]
    t.after(() => {
      if (old === undefined) delete process.env[key]
      else process.env[key] = old
    })
  }
  process.env.CODE_MODEL = "unit-test"
  process.env.CODE_MODEL_KEY = "model-secret"
  process.env.CODE_MODEL_URL = "http://untrusted.example/chat/completions"
  assert.equal(modelAvailable(), false)
  process.env.CODE_MODEL_URL = "https://models.example.invalid/v1/chat/completions"
  assert.equal(modelAvailable(), true)
  const next = files["checkout.ts"].replace(/baseMs = \d+/, "baseMs = 1730")
  let edits: any[] = [{ file: "checkout.ts", after: next }]
  const sent: string[] = []
  t.mock.method(globalThis, "fetch", async (_url: string, options: RequestInit) => {
    assert.equal((options.headers as Record<string, string>).Authorization, "Bearer model-secret")
    assert.equal(options.redirect, "error")
    sent.push(String(options.body))
    return Response.json({
      choices: [{ message: { content: JSON.stringify({ text: "Change the timeout.", edits }) } }],
    })
  })
  const confidential = { ...ctx, journal: { ticket: "SECRET-123" }, incident: { title: "SECRET INCIDENT" } }
  const body = {
    mode: "edit",
    prompt: "Propose a change",
    files,
    history: [{ role: "user", content: "PRIVATE HISTORY" }],
  }
  const local = await assist(confidential, { ...body, useModel: "true" })
  assert.equal(local.source, "local")
  assert.equal(sent.length, 0)
  const chat = await assist(confidential, { ...body, mode: "ask", useModel: true })
  assert.equal(chat.edits.length, 0)
  const result = await assist(confidential, { ...body, useModel: true })
  assert.equal(result.source, "model")
  assert.equal(result.edits[0].before, files["checkout.ts"])
  assert.equal(result.replay?.[0].draft.timeoutMs, 1730)
  assert.ok(
    sent.every((s) => !/PRIVATE HISTORY|Private Name|SECRET|model-secret|origin\.git|README\.md/.test(s)),
  )
  edits = [{ file: "checkout.ts", after: next.replace("return ", "return process.exit() + ") }]
  const rejected = await assist(ctx, { ...body, useModel: true })
  assert.equal(rejected.edits.length, 0)
  assert.match(rejected.text, /withheld/)
  edits = [{ file: "../outside.ts", after: next }]
  const fallback = await assist(ctx, { ...body, useModel: true })
  assert.equal(fallback.source, "local")
  assert.equal(fallback.edits.length, 0)
  assert.equal(ctx.repo.files["checkout.ts"], files["checkout.ts"])
})
