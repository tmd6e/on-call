"use client"
import React, { useEffect, useRef, useState } from "react"
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  CircleX,
  Code2,
  Copy,
  FileCode2,
  FileText,
  GitBranch,
  GitCommitHorizontal,
  GitMerge,
  GitPullRequest,
  History,
  Lock,
  Play,
  Rocket,
  RotateCcw,
  RefreshCw,
  Server,
  Terminal,
} from "lucide-react"
import type { createRepo } from "./repo.ts"
import "./repo.css"

type Snapshot = ReturnType<ReturnType<typeof createRepo>["snapshot"]>
type Pull = Snapshot["prs"][number]
type Checks = Pull["checks"]
type Files = Record<string, string>
type Replay = NonNullable<ReturnType<ReturnType<typeof createRepo>["action"]>["replay"]>
type Props = {
  state: any
  act: (type: string, body?: any) => Promise<any>
  tab: string
  go: (id: string) => void
  handoff: React.RefObject<any>
}
const date = (at: number) =>
  new Date(at).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  })
const changed = (a: Files, b: Files) => Object.keys(a).filter((key) => a[key] !== b[key])

// Show just the edited span and one context line on each side.
function Diff({ before, after }: { before: Files; after: Files }) {
  const files = changed(before, after)
  if (!files.length) return <p className="rp-muted">These revisions have identical source.</p>
  return (
    <div>
      {files.map((file) => {
        const a = before[file].split("\n"),
          b = after[file].split("\n")
        let start = 0,
          end = 0
        while (start < Math.min(a.length, b.length) && a[start] === b[start]) start++
        while (end < Math.min(a.length, b.length) - start && a[a.length - end - 1] === b[b.length - end - 1])
          end++
        return (
          <div key={file} className="rp-box rp-diff">
            <div className="rp-bar">
              <FileCode2 size={15} />
              <strong>{file}</strong>
            </div>
            <pre>
              {start > 0 && <span> {a[start - 1]}</span>}
              {a.slice(start, a.length - end).map((s, i) => (
                <span key={"a" + i} className="rp-del">
                  − {s}
                </span>
              ))}
              {b.slice(start, b.length - end).map((s, i) => (
                <span key={"b" + i} className="rp-add">
                  + {s}
                </span>
              ))}
              {end > 0 && <span> {a[a.length - end]}</span>}
            </pre>
          </div>
        )
      })}
    </div>
  )
}
function Report({ checks }: { checks: Checks }) {
  const count = checks.filter((c) => c.passed).length
  return (
    <details className="rp-report" open={count !== checks.length}>
      <summary>
        {count === checks.length ? "All checks passed" : "Checks failed"} · {count}/{checks.length}
      </summary>
      {checks.map((c) => (
        <div key={c.name} className="rp-row">
          {c.passed ? <CheckCircle2 size={16} color="#098764" /> : <CircleX size={16} color="#b73838" />}
          <div>
            <b>{c.name}</b>
            <div className="rp-muted">{c.detail}</div>
          </div>
        </div>
      ))}
    </details>
  )
}
function ReplayReport({ rows }: { rows: Replay }) {
  const output = (policy: Replay[number]["draft"], latency: number) => {
    const reason = !policy.total
      ? "Invalid total"
      : !policy.allowed
        ? "Rejected"
        : latency > policy.timeoutMs
          ? "Timed out"
          : ""
    return (
      <span className={reason ? "rp-bad" : "rp-pass"}>
        {reason || "$" + (policy.total / 100).toFixed(2)} <small>{policy.timeoutMs} ms</small>
      </span>
    )
  }
  return (
    <section className="rp-box rp-replay">
      <div className="rp-bar">
        <Play size={15} />
        <strong>Cart replay</strong>
        <span className="rp-muted">
          {rows[0].item} · {"$" + (rows[0].order.price / 100).toFixed(2)} each
        </span>
      </div>
      <div className="rp-sample">
        <b>Scenario</b>
        <b>Production</b>
        <b>Proposed</b>
      </div>
      {rows.map(({ label, order, live, draft }) => (
        <div className="rp-sample" key={label}>
          <div>
            <strong>{label}</strong>
            <small>
              {order.quantity} of {order.stock} · {order.latencyMs} ms
            </small>
          </div>
          {output(live, order.latencyMs)}
          {output(draft, order.latencyMs)}
        </div>
      ))}
      <p>Each result shows the order total and payment deadline. No orders were placed.</p>
    </section>
  )
}
function Source({
  file,
  code,
  readOnly,
  onChange,
}: {
  file: string
  code: string
  readOnly: boolean
  onChange: (v: string) => void
}) {
  const pre = useRef<HTMLPreElement>(null)
  const gutter = useRef<HTMLDivElement>(null)
  const lines = code.split("\n")
  const tokens =
    file === "README.md"
      ? [code]
      : code.split(
          /(\/\*\*.*?\*\/|\/\/[^\n]*|'[^'\n]*'|"[^"\n]*"|\b(?:import|export|type|from|const|function|return|interface|true|false|number|boolean|Math|Order)\b|\b\d+(?:\.\d+)?\b)/g,
        )
  const height = Math.min(540, Math.max(290, lines.length * 22 + 42))
  return (
    <div className="rp-source" style={{ height }}>
      <div className="rp-lines" ref={gutter} aria-hidden>
        {lines.map((_, i) => (
          <div key={i}>{i + 1}</div>
        ))}
      </div>
      <pre ref={pre} aria-hidden>
        {tokens.map((t, i) =>
          i % 2 ? (
            <span
              key={i}
              style={{
                color: t.startsWith("/")
                  ? "#688579"
                  : /['"]/.test(t)
                    ? "#087860"
                    : /^\d/.test(t)
                      ? "#aa5a16"
                      : "#6244c9",
              }}
            >
              {t}
            </span>
          ) : (
            t
          ),
        )}
        {"\n"}
      </pre>
      <textarea
        aria-label={file + " source"}
        readOnly={readOnly}
        spellCheck={false}
        autoCorrect="off"
        autoCapitalize="off"
        value={code}
        wrap="off"
        maxLength={8192}
        onScroll={(e) => {
          if (pre.current) {
            pre.current.scrollLeft = e.currentTarget.scrollLeft
            pre.current.scrollTop = e.currentTarget.scrollTop
          }
          if (gutter.current) gutter.current.scrollTop = e.currentTarget.scrollTop
        }}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  )
}
export function RepoView({ state, act, tab, go, handoff }: Props) {
  const repo: Snapshot = state.repo
  const org = state.company?.name || "Parcel"
  const project = state.company?.repo || "checkout"
  const [page, setPage] = useState<"files" | "pulls" | "review">("files")
  const [file, setFile] = useState("checkout.ts")
  const [draft, setDraft] = useState<Files | null>(null)
  const [base, setBase] = useState("")
  const [id, setId] = useState(0)
  const [title, setTitle] = useState("")
  const [review, setReview] = useState("")
  const [clone, setClone] = useState(false)
  const [copied, setCopied] = useState(false)
  const [checks, setChecks] = useState<Checks | undefined>()
  const [replay, setReplay] = useState<Replay | undefined>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [resolve, setResolve] = useState(false)
  const [feedback, setFeedback] = useState("")
  const pr = repo.prs.find((p) => p.id === id)
  const open = repo.prs.filter((p) => p.status === "open")
  const original = pr?.files || repo.files,
    files = draft || original
  const diffs = changed(original, files)
  useEffect(() => {
    const next = handoff.current
    if (tab !== "code" || next?.workspace !== state.ide?.workspace || !next?.review) return
    const target = repo.prs.find((p) => p.id === next.review)
    if (target) {
      handoff.current = null
      show("review", target)
    }
  }, [repo.prs, tab])
  function openStudio() {
    const branch = pr?.status === "open" ? pr.id : 0
    const workspace = state.ide.workspace
    if (diffs.length) {
      try {
        const saved = localStorage.getItem("studio:" + workspace + ":" + branch)
        if (saved && !window.confirm("Replace the saved IDE draft on this branch with these GitHub edits?"))
          return
      } catch {}
    }
    handoff.current = {
      workspace,
      branch,
      file,
      incoming: diffs.length ? { files, original, base: base || pr?.sha || repo.main, title } : null,
    }
    go("ide")
  }
  const cmd = 'git clone "' + repo.origin + '" ' + project.replace(/[^a-z0-9-]/gi, "")
  async function run(type: string, body: any = {}, then?: (response: any) => void) {
    if (busy) return
    setBusy(true)
    setError("")
    setFeedback("")
    try {
      const result = await act(type, body)
      if (result?.message) setFeedback(result.message)
      then?.(result)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  function show(dest: typeof page, p?: Pull) {
    if (diffs.length && !window.confirm("Discard uncommitted changes?")) return
    setPage(dest)
    setId(p?.id || 0)
    setDraft(null)
    setTitle("")
    setReview("")
    setChecks(undefined)
    setReplay(undefined)
    setResolve(false)
    setBase("")
    setFile(p?.before ? changed(p.before, p.files)[0] || "checkout.ts" : "checkout.ts")
    setError("")
    setFeedback("")
  }
  const notice = error ? (
    <div className="rp-error" role="alert">
      {error}
    </div>
  ) : feedback ? (
    <div className="rp-note" role="status">
      {feedback}
    </div>
  ) : null
  if (tab === "deploys") {
    const release = repo.releases[0]
    const current = repo.deployments[0]
    const rollback = repo.deployments.find((d) => d.sha !== repo.current)
    return (
      <div className="rp">
        <div className="rp-head">
          <div>
            <h1>Deployments</h1>
            <p>
              {org} / {project} · Production
            </p>
          </div>
          <button
            onClick={() => run("freeze", { enabled: !state.freeze })}
            disabled={busy || !!state.journal}
          >
            <Lock />
            {state.journal ? "Mentor-managed releases" : state.freeze ? "Lift freeze" : "Freeze releases"}
          </button>
        </div>
        {state.freeze && (
          <div className="rp-warn">
            Production deployments are frozen. You can still roll back to a previous release.
          </div>
        )}
        {notice}
        <div className="rp-columns">
          <section className="rp-box rp-panel">
            <div className="rp-row">
              <Server size={17} />
              <b>Production</b>
              <span className="rp-pill rp-good">Live</span>
            </div>
            <h2>{current.title}</h2>
            <div className="rp-meta">
              <code>{current.sha}</code>
              <span>
                {current.author} · {date(current.at)}
              </span>
            </div>
            <button disabled={!rollback || busy} onClick={() => run("repo.rollback", { sha: rollback?.sha })}>
              <RotateCcw />
              {rollback ? "Roll back to " + rollback.sha : "No earlier deployment"}
            </button>
          </section>
          <section className="rp-box rp-panel">
            <div className="rp-row">
              <GitBranch size={17} />
              <b>main</b>
              <span className="rp-pill">{repo.main === repo.current ? "Up to date" : "Ready to deploy"}</span>
            </div>
            <h2>{release.title}</h2>
            <div className="rp-meta">
              <code>{release.sha}</code>
              <span>
                {release.author} · {date(release.at)}
              </span>
            </div>
            <button
              className="rp-primary"
              disabled={repo.main === repo.current || state.freeze || busy}
              onClick={() => run("repo.deploy", { sha: release.sha })}
            >
              <Rocket />
              Deploy main
            </button>
          </section>
        </div>
        {repo.main !== repo.current && (
          <>
            <h2>Changes from production</h2>
            <Diff before={repo.production} after={repo.files} />
          </>
        )}
        <section className="rp-box rp-history">
          <div className="rp-bar">
            <History size={17} />
            <b>Deployment history</b>
          </div>
          {repo.deployments.map((d, i) => (
            <div key={i} className="rp-item">
              {d.rollback ? <RotateCcw size={17} /> : <Rocket size={17} />}
              <div className="rp-grow">
                <strong>{d.title}</strong>
                <div className="rp-meta">
                  <code>{d.sha}</code>
                  {d.rollback ? "Rolled back" : "Deployed"} by {d.author} · {date(d.at)}
                </div>
              </div>
              {d.sha === repo.current ? (
                <span className="rp-pill rp-good">{i === 0 ? "Live" : "Same build"}</span>
              ) : (
                <button disabled={busy} onClick={() => run("repo.rollback", { sha: d.sha })}>
                  Roll back
                </button>
              )}
            </div>
          ))}
        </section>
      </div>
    )
  }
  return (
    <div className="rp">
      <div className="rp-head">
        <div>
          <div className="rp-row">
            <h1>GitHub</h1>
            <span className="rp-sim">Simulation</span>
          </div>
          <p className="rp-path">
            {org} <span>/</span> <strong>{project}</strong> <Lock size={12} aria-label="Private repository" />
          </p>
        </div>
        <div className="rp-row">
          <button disabled={busy} onClick={openStudio}>
            <Code2 />
            Open IDE
          </button>
          {repo.origin && (
            <>
              <button disabled={busy} onClick={() => run("repo.sync")}>
                <RefreshCw />
                Sync Git
              </button>
              <button onClick={() => setClone(!clone)}>
                <Terminal />
                Clone
              </button>
            </>
          )}
        </div>
      </div>
      {clone && (
        <div className="rp-box rp-clone">
          <b>Clone on the server machine</b>
          <div className="rp-row">
            <code className="rp-grow">{cmd}</code>
            <button
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(cmd)
                  setCopied(true)
                } catch {
                  setError("Select and copy the command manually.")
                }
              }}
            >
              {copied ? <Check /> : <Copy />}
              {copied ? "Copied" : "Copy"}
            </button>
          </div>
          <p>
            Push a feature branch, then select Sync Git. The main branch is protected. Remote players can use
            the editor below.
          </p>
        </div>
      )}
      <div className="rp-tabs">
        <button aria-pressed={page === "files"} onClick={() => show("files")}>
          <Code2 />
          Code
        </button>
        <button aria-pressed={page !== "files"} onClick={() => show("pulls")}>
          <GitPullRequest />
          Pull requests <span className="rp-count">{open.length}</span>
        </button>
      </div>
      {notice}
      {page === "files" && (
        <>
          <div className="rp-bar rp-branch">
            <GitBranch size={16} />
            <b>{pr?.branch || "main"}</b>
            <code>{pr?.sha || repo.main}</code>
            <span className="rp-grow" />
            {pr ? (
              <button onClick={() => show("review", pr)}>Back to #{pr.id}</button>
            ) : (
              <span className="rp-muted">
                {repo.current === repo.main ? "In production" : "Production · " + repo.current}
              </span>
            )}
          </div>
          <div className="rp-box rp-browser">
            <div className="rp-tree">
              {Object.keys(files).map((name) => (
                <button key={name} aria-pressed={name === file} onClick={() => setFile(name)}>
                  {name.endsWith(".md") ? <FileText /> : <FileCode2 />}
                  {name}
                  {diffs.includes(name) ? " •" : ""}
                </button>
              ))}
            </div>
            <div className="rp-editor">
              <div className="rp-bar">
                <b>{file}</b>
                <span className="rp-grow" />
                <span className="rp-muted">
                  {(repo.editable as string[]).includes(file) ? "Editable policy" : "Read only"}
                </span>
              </div>
              <Source
                key={file}
                code={files[file]}
                file={file}
                readOnly={!(repo.editable as string[]).includes(file)}
                onChange={(value) => {
                  if (!draft) setBase(pr?.sha || repo.main)
                  setDraft({ ...files, [file]: value })
                  setChecks(undefined)
                  setReplay(undefined)
                  setFeedback("")
                }}
              />
            </div>
          </div>
          {pr?.stale && (
            <div className="rp-warn">
              Main changed. Unedited files update automatically.{" "}
              <label>
                <input type="checkbox" checked={resolve} onChange={(e) => setResolve(e.target.checked)} /> I
                reviewed overlapping edits and want to keep my version.
              </label>
            </div>
          )}
          <div className="rp-actions">
            <button disabled={busy} onClick={() => run("repo.check", { files }, (r) => setChecks(r?.checks))}>
              <Play />
              Run checks
            </button>
            <button
              disabled={busy}
              onClick={() =>
                run("repo.check", { files, replay: true }, (r) => {
                  setChecks(r?.checks)
                  setReplay(r?.replay)
                })
              }
            >
              <History />
              Replay carts
            </button>
            <input
              className="rp-grow"
              aria-label="Commit message"
              placeholder="Commit message"
              maxLength={100}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
            <button
              className="rp-primary"
              disabled={busy || (!diffs.length && !pr?.stale) || !title.trim()}
              onClick={() =>
                run(
                  "repo.commit",
                  { id: pr?.id, base: base || pr?.sha || repo.main, resolve, files, title },
                  (r) => {
                    setPage("review")
                    setId(r.pr)
                    setDraft(null)
                    setTitle("")
                    setBase("")
                    setChecks(undefined)
                    setReplay(undefined)
                  },
                )
              }
            >
              <GitCommitHorizontal />
              {pr ? "Commit to branch" : "Commit & open PR"}
            </button>
          </div>
          {checks && <Report checks={checks} />}
          {replay && <ReplayReport rows={replay} />}
          <p className="rp-muted">
            Edit a policy to start a branch. Check README.md for supported TypeScript and local testing
            instructions.
          </p>
        </>
      )}
      {page === "pulls" && (
        <section className="rp-box">
          <div className="rp-bar">
            <GitPullRequest size={16} />
            <b>{open.length} open</b>
            <span className="rp-grow" />
            {state.host && !state.journal && (
              <button disabled={busy} onClick={() => run("coworker")}>
                Ask Alex for a PR
              </button>
            )}
          </div>
          {!repo.prs.length && (
            <div className="rp-empty">
              <GitPullRequest size={28} />
              <h2>No pull requests yet</h2>
              <p>Commit a change in the editor or sync a local feature branch.</p>
              <button onClick={() => show("files")}>Browse code</button>
            </div>
          )}
          {repo.prs.map((p) => (
            <button key={p.id} className="rp-item" onClick={() => show("review", p)}>
              {p.status === "merged" ? <GitMerge /> : <GitPullRequest />}
              <span className="rp-grow">
                <strong>{p.title}</strong>
                <span className="rp-meta">
                  #{p.id} by {p.author} · {date(p.at)}
                </span>
              </span>
              <span className={"rp-pill " + (p.status === "open" ? "rp-good" : "")}>{p.status}</span>
            </button>
          ))}
        </section>
      )}
      {page === "review" && pr && (
        <>
          <div className="rp-row">
            <button onClick={() => show("pulls")}>
              <ArrowLeft />
              All pull requests
            </button>
            <span className={"rp-pill " + (pr.status === "open" ? "rp-good" : "")}>{pr.status}</span>
          </div>
          <h2>
            {pr.title} <span className="rp-muted">#{pr.id}</span>
          </h2>
          <div className="rp-meta">
            {pr.author} · <code>{pr.branch}</code> into main · <code>{pr.sha}</code>
          </div>
          {pr.before && <Diff before={pr.before} after={pr.files} />}
          <Report checks={pr.checks} />
          <button
            disabled={busy}
            onClick={() => run("repo.check", { files: pr.files, replay: true }, (r) => setReplay(r?.replay))}
          >
            <History />
            Replay carts
          </button>
          {replay && <ReplayReport rows={replay} />}
          {pr.reviews.map((r, i) => (
            <div className="rp-box rp-review" key={i}>
              <strong>{r.author}</strong> ·{" "}
              {r.decision === "approve"
                ? "Approved"
                : r.decision === "changes"
                  ? "Requested changes"
                  : "Commented"}{" "}
              · {date(r.at)}
              <p>{r.text}</p>
            </div>
          ))}
          {pr.status === "open" && (
            <>
              {pr.stale && (
                <div className="rp-warn">
                  This branch is behind main. Edit it and commit an update to merge.
                </div>
              )}
              <div className="rp-actions">
                <button onClick={() => show("files", pr)}>
                  <Code2 />
                  Edit branch
                </button>
                <button disabled={busy} onClick={() => run("repo.request", { id, sha: pr.sha })}>
                  Request Nina’s review
                </button>
                <span className="rp-grow" />
                <button disabled={busy} onClick={() => run("repo.close", { id })}>
                  Close PR
                </button>
                <button
                  className="rp-primary"
                  disabled={
                    !!state.journal ||
                    busy ||
                    pr.stale ||
                    !pr.checks.every((c) => c.passed) ||
                    pr.reviews.filter((r) => r.decision !== "comment").at(-1)?.decision !== "approve"
                  }
                  onClick={() => run("repo.merge", { id, sha: pr.sha })}
                >
                  <GitMerge />
                  {state.journal ? "Mentor handles merge" : "Merge"}
                </button>
              </div>
              <section className="rp-box rp-form">
                <b>Review changes</b>
                <textarea
                  rows={3}
                  aria-label="Review comment"
                  placeholder="Share feedback on this change…"
                  value={review}
                  maxLength={550}
                  onChange={(e) => setReview(e.target.value)}
                />
                <div className="rp-row">
                  {["comment", "changes", "approve"].map((decision) => (
                    <button
                      key={decision}
                      disabled={
                        busy || !review.trim() || (decision === "approve" && state.user === pr.author)
                      }
                      onClick={() =>
                        run("repo.review", { id, sha: pr.sha, decision, text: review }, () => setReview(""))
                      }
                    >
                      {decision === "changes"
                        ? "Request changes"
                        : decision === "approve"
                          ? "Approve"
                          : "Comment"}
                    </button>
                  ))}
                </div>
              </section>
            </>
          )}
          {pr.status === "merged" && (
            <p className="rp-note">
              Merged into main. Open Deployments to compare this release with production.
            </p>
          )}
        </>
      )}
    </div>
  )
}
