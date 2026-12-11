import { execFileSync } from "node:child_process"
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs"
import { join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import ts from "typescript"
import type { Order } from "./seed/order.ts"

const policies = {
  "checkout.ts": "paymentTimeout",
  "pricing.ts": "orderTotal",
  "inventory.ts": "canReserve",
}
const editable = Object.keys(policies) as (keyof typeof policies)[]
const paths = [...editable, "order.ts", "checkout.test.mjs", "README.md"]
type Files = Record<string, string>
type Value = boolean | number
type Expr = (order: Order, locals: Map<string, Value>) => Value
const fail = (message: string): never => {
  throw new Error(message)
}
const operations: Record<string, (a: any, b: any) => Value> = {
  "+": (a, b) => a + b,
  "-": (a, b) => a - b,
  "*": (a, b) => a * b,
  "/": (a, b) => a / b,
  "%": (a, b) => a % b,
  "<": (a, b) => a < b,
  ">": (a, b) => a > b,
  "<=": (a, b) => a <= b,
  ">=": (a, b) => a >= b,
  "===": (a, b) => a === b,
  "!==": (a, b) => a !== b,
  "&&": (a, b) => a && b,
  "||": (a, b) => a || b,
}
const math: Record<string, (...n: number[]) => number> = {
  round: Math.round,
  floor: Math.floor,
  ceil: Math.ceil,
  abs: Math.abs,
  max: Math.max,
  min: Math.min,
}
const cart = { price: 1250, quantity: 2, stock: 4, latencyMs: 70, vip: false, attempts: 1 }

// Parse source as data. No vm, eval, transpilation, modules, file IO, loops,
// callbacks, prototype access, dynamic dispatch or subprocesses in this runtime.
function compile(file: keyof typeof policies, source: string) {
  if (!source || source.length > 8192) fail(file + ": use between 1 and 8192 characters.")
  const ast = ts.createSourceFile(file, source, ts.ScriptTarget.ESNext, true)
  const diagnostic = (ast as any).parseDiagnostics[0]
  if (diagnostic) fail(file + ": " + ts.flattenDiagnosticMessageText(diagnostic.messageText, " "))
  const error = (n: ts.Node | undefined, message: string): never =>
    fail(file + ":" + (n ? ast.getLineAndCharacterOfPosition(n.getStart()).line + 1 : 1) + " · " + message)
  const [typeImport, fn] = ast.statements
  if (
    ast.statements.length !== 2 ||
    !ts.isImportDeclaration(typeImport) ||
    !/^import\s+type\s*\{\s*Order\s*\}\s*from\s*['"]\.\/order\.ts['"];?$/.test(typeImport.getText())
  )
    return error(typeImport, "Keep the Order type import and exactly one exported function.")
  if (
    !ts.isFunctionDeclaration(fn) ||
    !fn.body ||
    fn.name?.text !== policies[file] ||
    !/^export\s+function\s+\w+\s*\(\s*order\s*:\s*Order\s*\)\s*:\s*(number|boolean)\s*\{/.test(
      fn.getText(),
    ) ||
    fn.type?.getText() !== (file === "inventory.ts" ? "boolean" : "number")
  )
    return error(fn, "Keep the exported " + policies[file] + " function signature.")
  const bound = new Set<string>()
  let budget = 500
  function parse(n: ts.Expression, depth = 0): Expr {
    if (--budget < 0 || depth > 32) return error(n, "Policy too complex.")
    const child = (arg: ts.Expression) => parse(arg, depth + 1)
    const k = ts.SyntaxKind
    if (ts.isNumericLiteral(n)) {
      const value = Number(n.text)
      return () => value
    }
    if (n.kind === k.TrueKeyword || n.kind === k.FalseKeyword) return () => n.kind === k.TrueKeyword
    if (ts.isParenthesizedExpression(n)) return child(n.expression)
    if (ts.isIdentifier(n) && bound.has(n.text)) return (_, vars) => vars.get(n.text)!
    if (
      ts.isPropertyAccessExpression(n) &&
      n.expression.getText() === "order" &&
      Object.hasOwn(cart, n.name.text)
    ) {
      const key = n.name.text as keyof Order
      return (order) => order[key]
    }
    if (
      ts.isPrefixUnaryExpression(n) &&
      [k.MinusToken, k.PlusToken, k.ExclamationToken].includes(n.operator)
    ) {
      const arg = child(n.operand)
      return (o, v) =>
        n.operator === k.ExclamationToken
          ? !arg(o, v)
          : Number(arg(o, v)) * (n.operator === k.MinusToken ? -1 : 1)
    }
    if (ts.isConditionalExpression(n)) {
      const cond = child(n.condition),
        yes = child(n.whenTrue),
        no = child(n.whenFalse)
      return (o, v) => (cond(o, v) ? yes(o, v) : no(o, v))
    }
    if (ts.isBinaryExpression(n) && Object.hasOwn(operations, n.operatorToken.getText())) {
      const op = operations[n.operatorToken.getText()],
        left = child(n.left),
        right = child(n.right)
      return (o, v) => op(left(o, v), right(o, v))
    }
    if (
      ts.isCallExpression(n) &&
      ts.isPropertyAccessExpression(n.expression) &&
      n.expression.expression.getText() === "Math" &&
      Object.hasOwn(math, n.expression.name.text)
    ) {
      const method = math[n.expression.name.text],
        args = n.arguments.map(child)
      return (o, v) => method(...args.map((arg) => Number(arg(o, v))))
    }
    return error(n, "Unsupported expression. See README.md for allowed operations.")
  }
  const statements = [...fn.body.statements]
  const ret = statements.pop()
  const assignments: [string, Expr][] = []
  for (const st of statements) {
    if (!ts.isVariableStatement(st) || !(st.declarationList.flags & ts.NodeFlags.Const))
      return error(st, "Use const declarations followed by a return.")
    for (const decl of st.declarationList.declarations) {
      if (
        !decl.initializer ||
        !ts.isIdentifier(decl.name) ||
        bound.has(decl.name.text) ||
        ["order", "Math"].includes(decl.name.text)
      )
        return error(decl, "Expected a new const with a value.")
      assignments.push([decl.name.text, parse(decl.initializer)])
      bound.add(decl.name.text)
    }
  }
  if (!ret || !ts.isReturnStatement(ret) || !ret.expression)
    return error(ret, "End the function with a return value.")
  const result = parse(ret.expression)
  return (order: Order) => {
    const locals = new Map<string, Value>()
    for (const [key, expr] of assignments) locals.set(key, expr(order, locals))
    return result(order, locals)
  }
}

function build(files: Files) {
  const [timeout, price, reserve] = editable.map((file) => compile(file, files[file]))
  return (order: Order) => {
    const allowed = reserve(order),
      total = price(order),
      timeoutMs = timeout(order)
    if (
      typeof allowed !== "boolean" ||
      typeof total !== "number" ||
      !Number.isSafeInteger(total) ||
      total < 1 ||
      total > order.quantity * order.price * 2 ||
      typeof timeoutMs !== "number" ||
      !Number.isSafeInteger(timeoutMs) ||
      timeoutMs < 0 ||
      timeoutMs > 60000
    )
      return { allowed: false, total: 0, timeoutMs: 0 }
    return { allowed, total, timeoutMs }
  }
}
type Check = { name: string; passed: boolean; detail: string }
function checks(files: Files): Check[] {
  try {
    const evaluate = build(files),
      baseline = evaluate(cart),
      vip = evaluate({ ...cart, vip: true })
    return [
      { name: "Policy validation", passed: true, detail: "All 3 TypeScript policies parsed." },
      {
        name: "Two items at full price",
        passed: baseline.total === 2500,
        detail: "Expected 2500¢, got " + baseline.total + "¢.",
      },
      {
        name: "VIPs pay a reduced amount",
        passed: vip.total > 0 && vip.total < 2500,
        detail: "VIP total " + vip.total + "¢.",
      },
      { name: "Stock is available", passed: baseline.allowed, detail: "2 items requested, 4 in stock." },
      {
        name: "Overselling is blocked",
        passed: !evaluate({ ...cart, stock: 1 }).allowed,
        detail: "2 items requested, 1 in stock.",
      },
      {
        name: "Fast payment succeeds",
        passed: baseline.timeoutMs >= 70,
        detail: "70 ms provider, " + baseline.timeoutMs + " ms budget.",
      },
    ]
  } catch (e) {
    return [{ name: "Policy validation", passed: false, detail: (e as Error).message }]
  }
}
type Review = { author: string; at: number; text: string; decision: "approve" | "changes" | "comment" }
type PR = {
  id: number
  title: string
  branch: string
  author: string
  sha: string
  base: string
  status: "open" | "merged" | "closed"
  files: Files
  checks: Check[]
  reviews: Review[]
  at: number
}
type Release = { sha: string; author: string; title: string; at: number; files: Files }
type Deployment = Omit<Release, "files"> & { rollback: boolean }
type Store = { prs: PR[]; releases: Release[]; deployments: Deployment[] }
type Result = {
  message: string
  sha?: string
  pr?: number
  deployed?: true
  checks?: Check[]
  replay?: Replay[]
}
const short = (sha: string) => sha.slice(0, 10)
const field = (value: unknown, length = 100) =>
  String(value ?? "")
    .trim()
    .replace(/[\x00-\x1f<>]/g, " ")
    .slice(0, length)

type Company = {
  name: string
  slug: string
  sector: string
  seed: number
  repo: string
  timeout: number
  discount: number
  products?: [string, string, number][]
}
type Replay = {
  label: string
  item: string
  order: Order
  live: ReturnType<ReturnType<typeof build>>
  draft: ReturnType<ReturnType<typeof build>>
}
function samples(company?: Company) {
  const [item, , price] = company?.products?.[0] || ["Test product", "Sample", 1250]
  return [
    { label: "Guest", item, order: { ...cart, price, latencyMs: 155 } },
    { label: "VIP", item, order: { ...cart, price, latencyMs: 155, vip: true } },
    { label: "Last unit", item, order: { ...cart, price, quantity: 1, stock: 1 } },
    { label: "Large order", item, order: { ...cart, price, quantity: 10, stock: 12 } },
    { label: "Slow provider", item, order: { ...cart, price, latencyMs: 480 } },
    {
      label: "Second attempt",
      item,
      order: { ...cart, price, attempts: 2, latencyMs: (company?.timeout || 1200) + 200 },
    },
  ]
}

// Only create new files on the first day of a save. Each shop has its own
// trade-offs. Reopening a save uses its Git history, including player edits.
function generateCompanyFiles(files: Files, company: Company) {
  let seed = company.seed >>> 0
  const pick = (count: number) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return Math.floor((seed * count) / 4294967296)
  }
  const org = field(company.name, 60).replaceAll("*/", "")
  const sector = field(company.sector, 50).replaceAll("*/", "")
  const item = field(company.products?.[0]?.[0] || "catalog item", 60).replaceAll("*/", "")
  const retry = 250 + pick(9) * 50,
    maxRetries = 2 + pick(3),
    mode = pick(3)
  const limit = 6 + pick(5),
    perk = pick(2)
  const discount = Math.max(1, Math.min(50, Math.round(company.discount)))
  const deadline = Math.max(500, Math.min(5000, Math.round(company.timeout)))
  const checkout = [
    ["// The provider reserves extra capacity after the first decline.", "return baseMs + retryMs"],
    [
      "// A second processor handles repeat attempts for loyalty members.",
      "const priorityMs = order.vip ? " + (50 + pick(4) * 50) + " : 0",
      "return baseMs + (order.attempts > 1 ? retryMs + priorityMs : 0)",
    ],
    [
      "// Bound the budget even if the provider repeatedly asks us to retry.",
      "const retryCount = Math.min(" + maxRetries + ", Math.max(0, order.attempts - 1))",
      "return baseMs + retryMs * retryCount",
    ],
  ][mode]
  const pricing = [
    [
      "const loyaltyRate = " + discount + " / 100",
      "const saved = order.vip ? subtotal * loyaltyRate : 0",
      "return Math.round(subtotal - saved)",
    ],
    [
      "const memberBasisPoints = " + discount * 100,
      "const rate = order.vip ? 10000 - memberBasisPoints : 10000",
      "return Math.round(subtotal * rate / 10000)",
    ],
    [
      "const memberPercent = " + discount,
      "const memberTotal = Math.round(subtotal * (100 - memberPercent) / 100)",
      "return order.vip ? memberTotal : subtotal",
    ],
  ][pick(3)]
  const inventory = perk
    ? [
        "const guestLimit = " + limit,
        "const limit = order.vip ? 10 : guestLimit",
        "const available = Math.min(order.stock, limit)",
        "return order.quantity > 0 && order.quantity <= available",
      ]
    : [
        "const largeCart = order.quantity > " + limit,
        "const withinLimit = largeCart ? order.vip && order.quantity <= 10 : true",
        "const remaining = order.stock - order.quantity",
        "return withinLimit && order.quantity > 0 && remaining >= 0",
      ]
  function policy(file: keyof typeof policies, comment: string, lines: string[]) {
    files[file] = [
      "import type { Order } from './order.ts'",
      "",
      "/** " + comment + " */",
      "export function " +
        policies[file] +
        "(order: Order): " +
        (file === "inventory.ts" ? "boolean" : "number") +
        " {",
      ...lines.map((line) => "  " + line),
      "}",
      "",
    ].join("\n")
  }
  policy("checkout.ts", org + " · " + sector + " payment authorization", [
    "const baseMs = " + deadline,
    "const retryMs = order.attempts > 1 ? " + retry + " : 0",
    ...checkout,
  ])
  policy("pricing.ts", org + " rewards · apply the member rate once per cart.", [
    "const subtotal = order.price * order.quantity",
    ...pricing,
  ])
  policy("inventory.ts", "Per-customer limits apply to every SKU, including " + item + ".", inventory)
  files["order.ts"] = files["order.ts"].replace("Parcel", () => org)
  files["README.md"] = files["README.md"].replace("# Parcel checkout", () =>
    [
      "# " + org + " / " + field(company.repo),
      "",
      "## Checkout handoff",
      "",
      "We sell " + sector.toLowerCase() + ". Use " + item + " as the reference SKU.",
      "Our member discount is " + discount + "% on the cart total. Guests may reserve up",
      "to " + limit + " units per order. VIPs can buy up to 10 if enough stock remains.",
      "The original authorization budget was " + deadline + " ms on the first attempt.",
      "Retries have a separate allowance. Check checkout.ts before tuning it.",
      "",
      "Use Replay carts to compare an edit against live checkout before a release.",
      "Compare the VIP and guest totals, then try the last unit and a slow payment.",
    ].join("\n"),
  )
  const invalid = checks(files).find((c) => !c.passed)
  if (invalid) fail("Generated checkout failed its smoke tests. " + invalid.detail)
}

export function createRepo(directory: string, clock: () => number = Date.now, company?: Company) {
  const dir = resolve(directory),
    origin = join(dir, "origin.git"),
    db = join(dir, "repo.json")
  const org = field(company?.name || "Parcel", 60)
  const email =
    "engineering@" + (company?.slug || "parcel").replace(/[^a-z0-9-]/gi, "").slice(0, 50) + ".test"
  mkdirSync(dir, { recursive: true })
  const git = (args: string[], input?: string, author = org + " Engineering") => {
    const name = field(author) || "Engineer"
    try {
      return execFileSync("git", ["--no-replace-objects", "--git-dir=" + origin, ...args], {
        cwd: dir,
        timeout: 10000,
        maxBuffer: 128 * 1024,
        encoding: "utf8",
        windowsHide: true,
        stdio: ["pipe", "pipe", "pipe"],
        input,
        env: {
          ...process.env,
          GIT_CONFIG_NOSYSTEM: "1",
          GIT_CONFIG_GLOBAL: process.platform === "win32" ? "NUL" : "/dev/null",
          GIT_AUTHOR_NAME: name,
          GIT_AUTHOR_EMAIL: email,
          GIT_COMMITTER_NAME: name,
          GIT_COMMITTER_EMAIL: email,
          GIT_TERMINAL_PROMPT: "0",
        },
      })
    } catch (e: any) {
      if (e.code === "ENOENT") throw new Error("Git is required. Install Git and restart Relay.")
      throw new Error("Git rejected the operation. Check the branch and sync again. " + field(e.stderr, 220))
    }
  }
  const hashes = new Map<string, string>()
  function commit(files: Files, title: string, author: string, parents: string[] = []) {
    const tree = paths
      .map((file) => {
        const content = files[file]
        if (!hashes.has(content)) hashes.set(content, git(["hash-object", "-w", "--stdin"], content).trim())
        return "100644 blob " + hashes.get(content) + "\t" + file + "\n"
      })
      .join("")
    const treeId = git(["mktree"], tree).trim()
    return git(
      ["commit-tree", treeId, ...parents.flatMap((p) => ["-p", p]), "-m", title],
      undefined,
      author,
    ).trim()
  }
  function save() {
    writeFileSync(db + ".tmp", JSON.stringify(state), { mode: 0o600 })
    renameSync(db + ".tmp", db)
  }
  let state: Store
  if (!existsSync(db)) {
    if (existsSync(join(origin, "HEAD")))
      fail("Repository metadata missing. Restore repo.json alongside origin.git.")
    git(["init", "--bare", "--initial-branch=main"])
    git(["config", "receive.maxInputSize", "2097152"])
    git(["config", "receive.fsckObjects", "true"])
    git(["config", "receive.denyNonFastForwards", "true"])
    git(["config", "receive.denyDeletes", "true"])
    const hooks = join(origin, "hooks")
    mkdirSync(hooks, { recursive: true })
    writeFileSync(
      join(hooks, "pre-receive"),
      [
        "#!/bin/sh",
        "while read old new ref; do",
        '  case "$ref" in',
        '    refs/heads/main) echo "Open a pull request; main is protected." >&2; exit 1 ;;',
        "    refs/heads/*) ;;",
        '    *) echo "Only feature branches are supported." >&2; exit 1 ;;',
        "  esac",
        "done",
        "",
      ].join("\n"),
      { mode: 0o755 },
    )
    const files: Files = Object.fromEntries(
      paths.map((file) => [
        file,
        readFileSync(fileURLToPath(new URL("./seed/" + file, import.meta.url)), "utf8").replace(
          /\r\n/g,
          "\n",
        ),
      ]),
    )
    if (company) generateCompanyFiles(files, company)
    const title = "Launch " + org + " checkout",
      author = "Nina Patel",
      at = clock()
    const sha = commit(files, title, author)
    git(["update-ref", "refs/heads/main", sha])
    state = {
      releases: [{ sha, title, author, at, files }],
      deployments: [{ sha, title, author, at, rollback: false }],
      prs: [],
    }
    save()
  } else {
    state = JSON.parse(readFileSync(db, "utf8"))
    if (git(["rev-parse", "refs/heads/main"]).trim() !== state.releases[0].sha)
      fail("The protected main ref differs from the release record. Restore the repository backup.")
  }
  const live = () => state.releases.find((r) => r.sha === state.deployments[0].sha)!
  let evaluateLive = build(live().files)
  function snapshot() {
    const main = state.releases[0]
    return {
      current: short(live().sha),
      main: short(main.sha),
      branch: "main",
      origin,
      files: main.files,
      editable,
      production: live().files,
      deployments: state.deployments.slice(0, 40).map((d) => ({ ...d, sha: short(d.sha) })),
      releases: state.releases.slice(0, 40).map(({ files, ...r }) => ({ ...r, sha: short(r.sha) })),
      prs: state.prs
        .filter((p, i) => i < 24 || p.status === "open")
        .map((p) => ({
          ...p,
          sha: short(p.sha),
          base: short(p.base),
          stale: p.base !== main.sha,
          before: state.releases.find((r) => r.sha === p.base)?.files,
        })),
    }
  }
  function gitFiles(sha: string): Files {
    const entries = git(["ls-tree", "-rz", "-l", sha]).split("\0").filter(Boolean)
    if (entries.length !== paths.length)
      fail("Only the three TypeScript policies can change. Check README.md.")
    const files: Files = {}
    for (const entry of entries) {
      const match = /^100644 blob ([0-9a-f]+)\s+(\d+)\t([^\t\n]+)$/.exec(entry)
      if (!match || !paths.includes(match[3]) || Number(match[2]) > 16384)
        return fail("Unsupported path, permissions or file size in Git branch.")
      const [, oid, , file] = match
      files[file] = git(["cat-file", "blob", oid]).replace(/\r\n/g, "\n")
      if (!Object.hasOwn(policies, file) && files[file] !== state.releases[0].files[file])
        fail(file + " is protected.")
    }
    return files
  }
  function prepare(raw: Files) {
    const files = { ...state.releases[0].files }
    for (const file of editable)
      if (Object.hasOwn(raw, file)) {
        if (typeof raw[file] !== "string" || raw[file].length > 8192 || raw[file].includes("\0"))
          fail(file + ": limit is 8192 characters.")
        files[file] = raw[file].replace(/\r\n/g, "\n")
      }
    return files
  }
  // Only the sandbox game mode can call this path. It bypasses branch review
  // and business assertions, but the same restricted interpreter is mandatory.
  function sandbox(raw: Files | null, base: string, author: string) {
    const main = state.releases[0]
    if (base !== short(main.sha) && base !== main.sha) fail("Main moved. Reload before deploying.")
    if (raw !== null) {
      if (!raw || typeof raw !== "object" || Array.isArray(raw)) fail("Provide policy files to deploy.")
      for (const file of Object.keys(raw))
        if (!Object.hasOwn(policies, file) && (!paths.includes(file) || raw[file] !== main.files[file]))
          fail("Only checkout.ts, pricing.ts and inventory.ts can change.")
      if (!editable.some((file) => Object.hasOwn(raw, file))) fail("Edit a policy first.")
    }
    // Use the launch commit, including the original generated company rules.
    const files = prepare(raw ?? state.releases.at(-1)!.files)
    const changed = editable.filter((file) => files[file] !== main.files[file])
    if (!changed.length && editable.every((file) => files[file] === live().files[file])) {
      if (raw !== null) fail("Edit a policy first.")
      return {
        message: "The original policies are already live.",
        sha: short(live().sha),
        deployed: false as const,
        checks: checks(files),
      }
    }
    const compiled = build(files)
    const result = checks(files)
    const failed = result.filter((c) => !c.passed).length
    const title =
      raw === null
        ? "Restore original checkout policies"
        : changed.length
          ? "Sandbox edit to " + changed.join(", ")
          : "Restore sandbox policies from main"
    const at = clock()
    const sha = commit(files, title, author, [main.sha])
    git(["update-ref", "refs/heads/main", sha, main.sha])
    state.releases.unshift({ sha, title, author, at, files })
    state.deployments.unshift({ sha, title, author, at, rollback: false })
    try {
      save()
    } catch (error) {
      state.releases.shift()
      state.deployments.shift()
      git(["update-ref", "refs/heads/main", main.sha, sha])
      throw error
    }
    evaluateLive = compiled
    return {
      message:
        (raw === null ? "Restored original policies at " : "Deployed sandbox edit ") +
        short(sha) +
        (failed ? " · " + failed + (failed === 1 ? " check failed." : " checks failed.") : "."),
      sha: short(sha),
      deployed: true as const,
      checks: result,
    }
  }
  function action(type: string, body: any = {}, user: string): Result {
    const main = state.releases[0],
      now = clock()
    const previous = state.prs.find((p) => p.id === Number(body.id) && p.status === "open")
    const head = (branch: string) => git(["rev-parse", "refs/heads/" + branch]).trim()
    const finish = (message: string, pr?: PR): Result => {
      save()
      return pr ? { message, pr: pr.id, sha: short(pr.sha) } : { message }
    }
    if (type === "repo.check") {
      const files = prepare(body.files || {})
      const result = checks(files)
      const failed = result.filter((c) => !c.passed)
      if (body.replay && result[0].passed) {
        const candidate = build(files)
        const replay = samples(company).map((sample) => ({
          ...sample,
          live: evaluateLive(sample.order),
          draft: candidate(sample.order),
        }))
        return {
          message: "Replayed " + replay.length + " carts without placing any orders.",
          checks: result,
          replay,
        }
      }
      return {
        message: failed.length
          ? failed.map((c) => c.name + " · " + c.detail).join(" ")
          : "All " + result.length + " checks passed.",
        checks: result,
      }
    }
    if (type === "repo.sync") {
      const refs = git([
        "for-each-ref",
        "--count=100",
        "--format=%(refname:short)%09%(objectname)",
        "refs/heads",
      ])
        .trim()
        .split("\n")
      let updates = 0
      const skipped: string[] = []
      for (const ref of refs) {
        const [branch, sha] = ref.split("\t")
        if (branch === "main" || state.prs.some((p) => p.sha === sha && p.branch === branch)) continue
        if (updates + skipped.length >= 10) break
        try {
          if (!/^[\w][\w./-]{0,79}$/.test(branch)) fail("Unsupported branch name.")
          const files = gitFiles(sha)
          const base = git(["merge-base", main.sha, sha]).trim()
          if (!state.releases.some((r) => r.sha === base))
            fail("Branch must descend from an existing release.")
          const existing = state.prs.find((p) => p.branch === branch && p.status === "open")
          const title = field(git(["log", "-1", "--format=%s", sha])) || branch
          const change = { title, files, base, sha, checks: checks(files), reviews: [], at: now }
          if (existing) Object.assign(existing, change, { author: user })
          else
            state.prs.unshift({ ...change, branch, id: state.prs.length + 1, author: user, status: "open" })
          updates++
        } catch (e) {
          skipped.push(branch + " · " + (e as Error).message)
        }
      }
      return finish("Synced " + updates + " branch" + (updates === 1 ? "" : "es") + ". " + skipped.join(" "))
    }
    if (type === "repo.commit") {
      if (body.id && !previous) fail("This pull request is closed.")
      if (body.base && body.base !== short(previous?.sha || main.sha))
        fail("The branch has changed. Reload it before committing.")
      if (previous && head(previous.branch) !== previous.sha) fail("Sync Git before updating this branch.")
      const id = previous?.id || state.prs.length + 1
      const files = prepare(body.files || {})
      const title = field(body.title)
      if (!title) fail("Enter a commit message.")
      if (
        editable.every((f) => files[f] === (previous?.files || main.files)[f]) &&
        (!previous || previous.base === main.sha)
      )
        fail("Edit a policy first.")
      const branch =
        previous?.branch ||
        "pr/" +
          id +
          "-" +
          (title
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .slice(0, 35)
            .replace(/-+$/, "") || "update")
      if (previous && previous.base !== main.sha) {
        const base = state.releases.find((r) => r.sha === previous.base)!
        for (const file of editable) {
          if (previous.files[file] === base.files[file] && files[file] === previous.files[file])
            files[file] = main.files[file]
          else if (base.files[file] !== main.files[file] && files[file] !== main.files[file] && !body.resolve)
            fail("Main also changed " + file + ". Review main and confirm your resolution.")
        }
      }
      const parents = previous
        ? [previous.sha, ...(previous.base === main.sha ? [] : [main.sha])]
        : [main.sha]
      const sha = commit(files, title, user, parents)
      git(["update-ref", "refs/heads/" + branch, sha, previous?.sha || ""])
      const pr: PR = {
        id,
        title,
        branch,
        author: user,
        status: "open",
        files,
        checks: checks(files),
        sha,
        base: main.sha,
        reviews: [],
        at: now,
      }
      if (previous) Object.assign(previous, pr)
      else state.prs.unshift(pr)
      return finish("Committed " + short(sha) + " to #" + id + " · " + title, pr)
    }
    if (type === "repo.deploy" || type === "repo.rollback") {
      const rollback = type === "repo.rollback"
      const sha = body.sha || (rollback ? state.deployments.find((d) => d.sha !== live().sha)?.sha : main.sha)
      const release = state.releases.find((r) => short(r.sha) === sha || r.sha === sha)
      if (!release || (rollback && !state.deployments.some((d) => d.sha === release.sha)))
        return fail("No matching release available.")
      if (release.sha === live().sha) fail("That release is already live.")
      const compiled = build(release.files)
      state.deployments.unshift({ sha: release.sha, title: release.title, author: user, at: now, rollback })
      evaluateLive = compiled
      save()
      return {
        message: (rollback ? "Rolled back to " : "Deployed ") + short(release.sha) + " · " + release.title,
        deployed: true,
        sha: short(release.sha),
      }
    }
    if (!previous) return fail("Select an open pull request.")
    const pr = previous
    if (type === "repo.close") {
      pr.status = "closed"
      return finish("Closed #" + pr.id, pr)
    }
    if (body.sha && body.sha !== short(pr.sha)) fail("This branch changed after you opened it.")
    if (type === "repo.review") {
      const decision = body.decision,
        text = field(body.text, 550)
      if (!["approve", "comment", "changes"].includes(decision) || !text) fail("Write a review first.")
      if (decision === "approve" && user === pr.author) fail("Ask another engineer to approve your work.")
      pr.reviews.push({ author: user, at: now, decision, text })
      return finish("Review added to #" + pr.id, pr)
    }
    if (type === "repo.request") {
      const healthy = pr.checks.every((c) => c.passed)
      const candidate = healthy ? build(pr.files)({ ...cart, latencyMs: 200 }) : null
      const risky = candidate && candidate.timeoutMs < 200
      const text = !healthy
        ? "CI is failing. Fix the failing checks, then request another review."
        : risky
          ? "A 200 ms payment exceeds the proposed timeout. Keep enough headroom for slow authorizations."
          : "I checked the smoke suite and a 200 ms authorization. Watch conversion after rollout."
      pr.reviews.push({
        author: "Nina Patel",
        at: now,
        decision: healthy && !risky ? "approve" : "changes",
        text,
      })
      return finish("Nina Patel reviewed #" + pr.id, pr)
    }
    if (type === "repo.merge") {
      if (pr.base !== main.sha) fail("Main moved. Update this branch before merging.")
      if (!pr.checks.every((c) => c.passed)) fail("CI must pass before merge.")
      if (
        pr.reviews
          .slice()
          .reverse()
          .find((r) => r.decision !== "comment")?.decision !== "approve"
      )
        fail("An approval is required.")
      if (head(pr.branch) !== pr.sha) fail("The branch changed. Sync Git and request a new review.")
      const title = "Merge #" + pr.id + " · " + pr.title
      const sha = commit(pr.files, title, user, [main.sha, pr.sha])
      git(["update-ref", "refs/heads/main", sha, main.sha])
      pr.status = "merged"
      state.releases.unshift({ sha, title, at: now, author: user, files: pr.files })
      save()
      return { message: "Merged #" + pr.id + " into main. Ready for deployment.", sha: short(sha), pr: pr.id }
    }
    return fail("Unknown repository action.")
  }
  function coworker() {
    if (state.prs.some((p) => p.author === "Alex Chen" && p.status === "open")) return null
    const main = state.releases[0]
    const current = build(main.files)(cart).timeoutMs
    // A coworker can propose the repair even when the team already rolled back.
    // Vary subsequent changes instead of opening a duplicate of a merged PR.
    const recovery = current < 250
    const routine = !recovery && state.prs.filter((p) => p.author === "Alex Chen").length % 3 === 2
    const title = recovery
      ? "Restore authorization headroom for slow payments"
      : routine
        ? "Tune the retry budget for payment authorizations"
        : "Reduce payment wait time for first attempts"
    let source = main.files["checkout.ts"]
    if (routine)
      source = source.replace(
        /(\bconst retryMs\s*=\s*order.attempts\s*>\s*1\s*\?\s*)(\d+)/,
        (_, prefix, n) => prefix + (n === "400" ? "500" : "400"),
      )
    else
      source = source.replace(
        /\bconst baseMs\s*=\s*\d+/,
        "const baseMs = " + (recovery ? String(company?.timeout || 1200) : "110"),
      )
    const files = { ...main.files, "checkout.ts": source }
    if (files["checkout.ts"] === main.files["checkout.ts"] || !checks(files).every((c) => c.passed))
      return null
    return action("repo.commit", { title, files }, "Alex Chen")
  }
  return { snapshot, action, evaluate: (input: Order) => evaluateLive(input), coworker, sandbox }
}
