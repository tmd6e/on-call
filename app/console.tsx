"use client"

import React, { useEffect, useMemo, useRef, useState } from "react"
import {
  ArrowUpRight,
  Check,
  ChevronDown,
  ChevronRight,
  CircleCheck,
  CircleX,
  FileCode2,
  GitBranch,
  MessageSquare,
  Play,
  Trash2,
  X,
} from "lucide-react"
import "./console.css"

type Files = Record<string, string>
type Test = { name: string; passed: boolean; detail: string }
type Policy = { total: number; timeoutMs: number; allowed: boolean }
type Sample = {
  label: string
  item: string
  order: { quantity: number; stock: number; latencyMs: number; attempts: number; vip: boolean; price: number }
  live: Policy
  draft: Policy
}
type Row = { kind: "+" | "-" | " " | "…"; before: number; after: number; code: string }
type RecordLine = { text: string; style?: "prompt" | "error" | "pass" | "output" }
const tabs = ["terminal", "checks", "replay", "changes"] as const
const noLines: string[] = []
const noChecks: Test[] = []
const noSamples: Sample[] = []
const guide = [
  "ls   pwd   cat <file>   open <file>[:line]",
  "git status   git diff [file]   git branch   git log",
  "npm test   replay   ask <question>   history   clear",
  "Use ↑ / ↓ for history and Tab to complete a file name.",
]

// A bounded longest common subsequence keeps separated edits in separate hunks.
// Skip quadratic work for pasted files with thousands of short lines.
export function diffLines(left: string, right: string) {
  const a = left ? left.split("\n") : [],
    b = right ? right.split("\n") : []
  const lines: Row[] = []
  let start = 0,
    end = 0
  const len = Math.min(a.length, b.length)
  while (start < len && a[start] === b[start]) start++
  while (end < len - start && a[a.length - end - 1] === b[b.length - end - 1]) end++
  const height = a.length - start - end,
    width = b.length - start - end
  const memo = (height + 1) * (width + 1) <= 240000 ? new Uint16Array((height + 1) * (width + 1)) : null
  if (memo)
    for (let i = height - 1; i >= 0; i--)
      for (let j = width - 1; j >= 0; j--) {
        const p = i * (width + 1) + j
        memo[p] =
          a[start + i] === b[start + j] ? 1 + memo[p + width + 2] : Math.max(memo[p + 1], memo[p + width + 1])
      }
  if (start) lines.push({ kind: " ", before: start, after: start, code: a[start - 1] })
  let i = 0,
    j = 0,
    added = 0,
    removed = 0
  while (i < height || j < width) {
    const before = start + i + 1,
      after = start + j + 1,
      p = i * (width + 1) + j
    if (i < height && j < width && a[before - 1] === b[after - 1]) {
      lines.push({ kind: " ", before, after, code: b[after - 1] })
      i++
      j++
    } else if (i < height && (j === width || !memo || memo[p + width + 1] >= memo[p + 1])) {
      lines.push({ kind: "-", before, after: Math.min(after, Math.max(b.length, 1)), code: a[before - 1] })
      i++
      removed++
    } else {
      lines.push({ kind: "+", before, after, code: b[after - 1] })
      j++
      added++
    }
  }
  if (end)
    lines.push({ kind: " ", before: a.length - end + 1, after: b.length - end + 1, code: b[b.length - end] })
  const visible: Row[] = []
  lines.forEach((line, index) => {
    if (line.kind !== " " || lines[index - 1]?.kind !== " " || lines[index + 1]?.kind !== " ")
      visible.push(line)
    else if (visible.at(-1)?.kind !== "…") visible.push({ ...line, kind: "…", code: "" })
  })
  return { rows: visible, added, removed }
}

function renderPolicy(policy: Policy, latency: number) {
  const result = !policy.total
    ? "Invalid quote"
    : !policy.allowed
      ? "Rejected"
      : latency > policy.timeoutMs
        ? "Timed out"
        : "$" + (policy.total / 100).toFixed(2)
  return result + " · " + policy.timeoutMs + " ms"
}

function locateTest(test: Test, files: Files) {
  const match = test.detail.match(/\b([\w.-]+\.ts)(?::(\d+))?/)
  const file =
    match?.[1] ||
    (/payment/i.test(test.name)
      ? "checkout.ts"
      : /stock|oversell/i.test(test.name)
        ? "inventory.ts"
        : /price|VIP/i.test(test.name)
          ? "pricing.ts"
          : "")
  return file && Object.hasOwn(files, file) ? { file, line: Number(match?.[2] || 1) } : null
}

export function ConsolePanel({
  state,
  files,
  baseFiles,
  branch,
  checks,
  replay,
  output,
  run,
  openFile,
  tab,
  setTab,
  hide,
  ask,
}: any) {
  const repo = state.repo
  const source: Files = files ?? repo.files
  const original: Files = baseFiles ?? repo.files
  const branchName = typeof branch === "string" ? branch : branch?.branch || "main"
  const dir = state.company?.repo || "checkout"
  const tests: Test[] = checks || noChecks
  const samples: Sample[] = replay || noSamples
  const stream: string[] = output || noLines
  const passed = tests.filter((t) => t.passed).length
  const [busy, setBusy] = useState(false)
  const [command, setCommand] = useState("")
  const [transcript, setTranscript] = useState<RecordLine[]>([])
  const [collapsed, setCollapsed] = useState<string[]>([])
  const [error, setError] = useState("")
  const history = useRef<string[]>([])
  const index = useRef(0)
  const draft = useRef("")
  const input = useRef<HTMLInputElement>(null)
  const log = useRef<HTMLDivElement>(null)
  const previous = useRef<string[]>([])
  const names = Object.keys(source).sort()
  const diffs = useMemo(
    () =>
      [...new Set([...Object.keys(original), ...Object.keys(source)])]
        .filter((file) => original[file] !== source[file])
        .map((file) => ({ file, ...diffLines(original[file] ?? "", source[file] ?? "") })),
    [original, source],
  )
  function append(...lines: RecordLine[]) {
    setTranscript((prev) => [...prev, ...lines].slice(-300))
  }
  useEffect(() => {
    // The editor can send either a growing log or a rolling last-N window.
    const old = previous.current
    let overlap = Math.min(old.length, stream.length)
    while (overlap && !old.slice(-overlap).every((s, i) => s === stream[i])) overlap--
    const more = stream.slice(overlap)
    previous.current = [...stream]
    if (more.length) append(...more.map((text) => ({ text, style: "output" as const })))
  }, [stream])
  useEffect(() => {
    if (tab === "terminal" && log.current) log.current.scrollTop = log.current.scrollHeight
  }, [tab, transcript, busy])
  useEffect(() => {
    setError("")
  }, [tab])
  useEffect(() => {
    if ((tab === "checks" && tests.length) || (tab === "replay" && samples.length)) setError("")
  }, [tab, tests, samples])

  async function execute(kind: "check" | "replay", terminal = false) {
    if (busy) return
    setError("")
    setBusy(true)
    try {
      const result = await run(kind)
      if (!result) return
      if (terminal) {
        const lines: RecordLine[] = (result.checks || []).map((test: Test) => ({
          text: (test.passed ? "PASS  " : "FAIL  ") + test.name + (test.passed ? "" : "  " + test.detail),
          style: test.passed ? "pass" : "error",
        }))
        for (const row of (result.replay || []) as Sample[])
          lines.push({
            text:
              row.label.padEnd(16) +
              renderPolicy(row.live, row.order.latencyMs) +
              "  →  " +
              renderPolicy(row.draft, row.order.latencyMs),
          })
        if (lines.length) append(...lines)
      }
      if (kind === "replay" && !result.replay?.length)
        setError(
          result.checks?.find((c: Test) => !c.passed)?.detail ||
            result.message ||
            "Run checks before replaying carts.",
        )
    } catch (e: any) {
      const detail = e?.message || "The run did not complete."
      if (terminal) append({ text: detail, style: "error" })
      else setError(detail)
    } finally {
      setBusy(false)
    }
  }
  function clear() {
    setTranscript([])
    input.current?.focus()
  }
  function submit() {
    const line = command.trim()
    if (!line || busy) return
    if (history.current.at(-1) !== line) history.current = [...history.current, line].slice(-100)
    index.current = history.current.length
    draft.current = ""
    setCommand("")
    if (line === "clear" || line === "cls") {
      clear()
      return
    }
    append({ text: dir + " $ " + line, style: "prompt" })
    const print = (text: string) => append({ text })
    const fail = (text: string) => append({ text, style: "error" })
    const cmd = line.replace(/\s+/g, " ")
    // Commands only inspect props, select editor files, or request the simulator's
    // policy checks. No shell commands, network requests or local paths are used.
    if (cmd === "help" || cmd === "?") print(guide.join("\n"))
    else if (cmd === "history") print(history.current.map((s, i) => i + 1 + "  " + s).join("\n"))
    else if (cmd === "pwd") print("/workspace/" + dir)
    else if (/^(ls( -[al]+)?|dir)$/.test(cmd)) print(names.join("   "))
    else if (/^(cat|open|code) /.test(cmd)) {
      const [op, arg] = cmd.split(/ (.*)/)
      const match = arg.replace(/^\.\//, "").match(/^([\w.-]+)(?::([1-9]\d*))?$/)
      if (!match || !Object.hasOwn(source, match[1]))
        return fail("File not found in this workspace. Use ls to list files.")
      const file = match[1]
      if (op === "cat") print(source[file])
      else openFile(file, Math.min(Number(match[2] || 1), source[file].split("\n").length))
    } else if (/^git status( --short| -s)?$/.test(cmd)) {
      const status = diffs.map((d) => (Object.hasOwn(original, d.file) ? " M " : "?? ") + d.file)
      print(
        (cmd === "git status" ? "On branch " + branchName + "\n" : "") +
          (status.join("\n") || "Working tree clean"),
      )
    } else if (cmd === "git branch") {
      const branches = new Set<string>([
        "main",
        ...(repo.prs || []).filter((p: any) => p.status === "open").map((p: any) => p.branch),
        branchName,
      ])
      print([...branches].map((b) => (b === branchName ? "* " : "  ") + b).join("\n"))
    } else if (/^git log( --oneline)?$/.test(cmd)) {
      const selected = repo.prs?.find((p: any) => p.branch === branchName)
      const releases = (repo.releases || []).map((c: any) => c.sha + "  " + c.title + "  ·  " + c.author)
      if (selected) releases.unshift(selected.sha + "  " + selected.title + "  ·  " + selected.author)
      print(releases.join("\n") || "No commits yet.")
    } else if (/^git diff( |$)/.test(cmd)) {
      const file = cmd.slice(8).trim().replace(/^-- /, "").replace(/^\.\//, "")
      if (file && !Object.hasOwn(source, file) && !Object.hasOwn(original, file))
        return fail("Unknown path. Use ls to list files.")
      const patches = diffs.filter((d) => !file || d.file === file)
      print(
        patches
          .map(
            (d) =>
              "--- a/" +
              d.file +
              "\n+++ b/" +
              d.file +
              "\n" +
              d.rows.map((r) => r.kind + " " + r.code).join("\n"),
          )
          .join("\n") || "No changes.",
      )
    } else if (/^(npm (run )?test|npm t|test|check|node --test( checkout\.test\.mjs)?)$/.test(cmd))
      void execute("check", true)
    else if (/^(replay|npm run replay)$/.test(cmd)) void execute("replay", true)
    else if (cmd.startsWith("ask ")) ask(line.slice(4).trim())
    else fail("Unknown command in the simulator. Type help for available commands.")
  }
  function onKey(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.nativeEvent.isComposing) return
    if (e.key === "ArrowUp" || e.key === "ArrowDown") {
      e.preventDefault()
      if (index.current === history.current.length) draft.current = command
      index.current = Math.max(
        0,
        Math.min(history.current.length, index.current + (e.key === "ArrowUp" ? -1 : 1)),
      )
      setCommand(history.current[index.current] ?? draft.current)
      requestAnimationFrame(() => {
        const node = input.current
        if (node) node.setSelectionRange(node.value.length, node.value.length)
      })
    } else if (e.key === "Tab" && !e.shiftKey && /^(cat|open|code|git diff) /.test(command)) {
      const start = command.lastIndexOf(" ") + 1
      const hits = names.filter((s) => s.startsWith(command.slice(start)))
      if (hits.length === 1) {
        e.preventDefault()
        setCommand(command.slice(0, start) + hits[0])
      }
    } else if (e.ctrlKey && e.key.toLowerCase() === "l") {
      e.preventDefault()
      clear()
    } else if (
      e.ctrlKey &&
      e.key.toLowerCase() === "c" &&
      input.current?.selectionStart === input.current?.selectionEnd
    ) {
      e.preventDefault()
      setCommand("")
      index.current = history.current.length
      draft.current = ""
    }
  }
  const empty = (text: string) => <div className="idecp-empty">{text}</div>
  return (
    <section className="idecp" aria-label="Developer console">
      <div className="idecp-strip">
        <div
          role="tablist"
          aria-label="Console views"
          className="idecp-tabs"
          onKeyDown={(e) => {
            if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) return
            e.preventDefault()
            const next =
              e.key === "Home"
                ? 0
                : e.key === "End"
                  ? tabs.length - 1
                  : (tabs.indexOf(tab) + (e.key === "ArrowLeft" ? -1 : 1) + tabs.length) % tabs.length
            setTab(tabs[next])
            e.currentTarget.querySelectorAll("button")[next].focus()
          }}
        >
          {tabs.map((key) => (
            <button
              type="button"
              role="tab"
              aria-selected={key === tab}
              tabIndex={key === tab ? 0 : -1}
              key={key}
              onClick={() => {
                setTab(key)
                if (key === "terminal") requestAnimationFrame(() => input.current?.focus())
              }}
            >
              {key[0].toUpperCase() + key.slice(1)}
              {key === "checks" && !!tests.length && (
                <span className={passed === tests.length ? "cp-pass" : "cp-error"}>
                  {passed}/{tests.length}
                </span>
              )}
              {key === "changes" && !!diffs.length && <span>{diffs.length}</span>}
            </button>
          ))}
        </div>
        <div className="idecp-controls">
          {tab === "terminal" && (
            <button title="Clear terminal" aria-label="Clear terminal" onClick={clear}>
              <Trash2 />
            </button>
          )}
          {(tab === "checks" || tab === "replay") && (
            <button
              className="cp-run"
              aria-label={tab === "checks" ? "Run checks" : "Replay carts"}
              title={tab === "checks" ? "Run checks" : "Replay carts"}
              disabled={busy}
              onClick={() => execute(tab === "checks" ? "check" : "replay")}
            >
              <Play />
              <span>{busy ? "Running…" : tab === "checks" ? "Run checks" : "Replay carts"}</span>
            </button>
          )}
          <button aria-label="Hide panel" title="Hide panel" onClick={hide}>
            <X />
          </button>
        </div>
      </div>
      {tab === "terminal" ? (
        <div
          className="idecp-tty"
          ref={log}
          role="tabpanel"
          onClick={() => {
            if (!window.getSelection()?.toString()) input.current?.focus()
          }}
        >
          <div className="idecp-intro">
            <span>Simulated terminal</span> · Type <b>help</b> for commands
          </div>
          <div role="log" aria-live="polite" aria-label="Terminal output">
            {transcript.map((line, i) => (
              <div key={i} className={"idecp-line cp-" + (line.style || "plain")}>
                {line.text}
              </div>
            ))}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              submit()
            }}
          >
            <span>{dir}</span>
            <span className="idecp-branch">
              <GitBranch />
              {branchName}
            </span>
            <b>$</b>
            <input
              ref={input}
              aria-label="Terminal command"
              autoCapitalize="off"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              value={command}
              placeholder={busy ? "Running…" : ""}
              maxLength={1000}
              readOnly={busy}
              onKeyDown={onKey}
              onChange={(e) => setCommand(e.target.value)}
            />
          </form>
        </div>
      ) : (
        <div role="tabpanel" className="idecp-results" key={tab}>
          {error && (
            <div role="alert" className="idecp-error">
              {error}
            </div>
          )}
          {tab === "checks" &&
            (tests.length
              ? tests.map((t) => {
                  const target = locateTest(t, source)
                  return (
                    <div className="idecp-check" key={t.name}>
                      {t.passed ? <CircleCheck className="cp-pass" /> : <CircleX className="cp-error" />}
                      <button
                        disabled={!target}
                        onClick={() => target && openFile(target.file, target.line)}
                        title={target ? "Open " + target.file + ":" + target.line : undefined}
                      >
                        <strong>{t.name}</strong>
                        <span>{t.detail}</span>
                        {target && <ArrowUpRight />}
                      </button>
                      <button
                        title="Ask about this check"
                        aria-label={"Ask about " + t.name}
                        onClick={() =>
                          ask(
                            "Explain why this check " +
                              (t.passed ? "passed" : "failed") +
                              " and what to inspect next. " +
                              t.name +
                              " — " +
                              t.detail,
                          )
                        }
                      >
                        <MessageSquare />
                      </button>
                    </div>
                  )
                })
              : !error &&
                empty(busy ? "Checking the draft…" : "Run checks to test the policies in your editor."))}
          {tab === "replay" &&
            (samples.length ? (
              <table className="idecp-carts" aria-label="Cart outcomes and payment deadlines">
                <thead>
                  <tr>
                    <th>Cart</th>
                    <th>Provider</th>
                    <th>Production</th>
                    <th>Draft</th>
                    <th aria-label="Ask" />
                  </tr>
                </thead>
                <tbody>
                  {samples.map((s) => {
                    const left = renderPolicy(s.live, s.order.latencyMs),
                      right = renderPolicy(s.draft, s.order.latencyMs)
                    const worse = left.startsWith("$") && !right.startsWith("$")
                    return (
                      <tr key={s.label}>
                        <td
                          title={
                            s.item + " · " + s.order.quantity + " ordered, " + s.order.stock + " in stock"
                          }
                        >
                          {s.label}
                        </td>
                        <td>{s.order.latencyMs} ms</td>
                        <td>{left}</td>
                        <td className={worse ? "cp-error" : left !== right ? "cp-changed" : ""}>{right}</td>
                        <td>
                          <button
                            aria-label={"Ask about " + s.label}
                            title="Explain replay"
                            onClick={() =>
                              ask(
                                "Explain the " +
                                  s.label +
                                  " cart replay. The provider took " +
                                  s.order.latencyMs +
                                  " ms. Production returned " +
                                  left +
                                  " and my draft returned " +
                                  right +
                                  ".",
                              )
                            }
                          >
                            <MessageSquare />
                          </button>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            ) : (
              !error &&
              empty(
                busy
                  ? "Replaying carts…"
                  : "Replay carts to compare your draft with production. No orders will be placed.",
              )
            ))}
          {tab === "changes" &&
            (diffs.length ? (
              diffs.map((d) => {
                const folded = collapsed.includes(d.file)
                return (
                  <div className="idecp-patch" key={d.file}>
                    <div>
                      <button
                        aria-expanded={!folded}
                        onClick={() =>
                          setCollapsed(
                            folded ? collapsed.filter((f) => f !== d.file) : [...collapsed, d.file],
                          )
                        }
                      >
                        {folded ? <ChevronRight /> : <ChevronDown />}
                        <FileCode2 />
                        {d.file}
                        <span className="cp-pass">+{d.added}</span>
                        <span className="cp-error">−{d.removed}</span>
                      </button>
                      <button
                        title="Review changes in chat"
                        aria-label={"Ask about changes to " + d.file}
                        onClick={() =>
                          ask("Review my changes to " + d.file + ". Look for edge cases and suggest a test.")
                        }
                      >
                        <MessageSquare />
                      </button>
                    </div>
                    {!folded && (
                      <div className="idecp-code">
                        {d.rows.map((r, i) =>
                          r.kind === "…" ? (
                            <div className="idecp-skip" key={i}>
                              ···
                            </div>
                          ) : (
                            <button
                              key={i}
                              className={r.kind === "+" ? "cp-add" : r.kind === "-" ? "cp-remove" : ""}
                              title={"Go to " + d.file + ":" + r.after}
                              onClick={() => openFile(d.file, r.after)}
                            >
                              <span>{r.kind !== "+" && r.before}</span>
                              <span>{r.kind !== "-" && r.after}</span>
                              <b>{r.kind}</b>
                              <code>{r.code}</code>
                            </button>
                          ),
                        )}
                      </div>
                    )}
                  </div>
                )
              })
            ) : (
              <div className="idecp-empty">
                <Check />
                No uncommitted changes.
              </div>
            ))}
        </div>
      )}
    </section>
  )
}
