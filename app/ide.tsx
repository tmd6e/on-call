"use client"
import React, { useEffect, useState, useRef } from "react"
import {
  ArrowLeft,
  Braces,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  CircleHelp,
  CircleX,
  CodeXml,
  FileText,
  Files as FileIcon,
  GitBranch,
  GitCommitHorizontal,
  GitPullRequest,
  GraduationCap,
  LockKeyhole,
  MessageSquare,
  Monitor,
  PanelBottom,
  Play,
  Radio,
  Redo2,
  Rocket,
  RotateCcw,
  Search,
  ShoppingCart,
  Terminal,
  Undo2,
  X,
} from "lucide-react"
import { Editor, type EditorHandle } from "./editor"
import { Assistant, Mark } from "./assistant"
import { ConsolePanel } from "./console"
import "./ide.css"
import "./sandbox.css"
type Files = Record<string, string>
type Draft = { files: Files; original: Files; base: string; title?: string }
type Props = {
  state: any
  act: (type: string, body?: any) => Promise<any>
  go: (id: string) => void
  open: (id: string) => void
  notify: (msg: string) => void
  handoff: React.RefObject<any>
}
function load(key: string) {
  try {
    return JSON.parse(localStorage.getItem(key) || "null")
  } catch {
    return null
  }
}
function save(key: string, value: any) {
  try {
    if (value === null) localStorage.removeItem(key)
    else localStorage.setItem(key, JSON.stringify(value))
    return true
  } catch {
    return false
  }
}
function narrow() {
  return window.innerWidth <= 900
}
function Kind({ name }: { name: string }) {
  return name.endsWith(".md") ? (
    <FileText size={15} color="#91becd" />
  ) : (
    <span className={"st-kind" + (name.endsWith(".ts") ? "" : " js")}>
      {name.endsWith(".ts") ? "TS" : "JS"}
    </span>
  )
}

export function Studio(props: Props) {
  const { state, handoff } = props
  const workspace = state.ide.workspace
  const [arrival, clear] = useState<any>(() =>
    handoff.current?.workspace === workspace && handoff.current?.branch !== undefined
      ? handoff.current
      : null,
  )
  const [id, choose] = useState<number>(() => {
    if (arrival) return arrival.branch
    const recent = load("studio:" + workspace + ":active")
    return state.repo.prs.some((p: any) => p.id === recent && p.status === "open") ||
      load("studio:" + workspace + ":" + recent)
      ? recent
      : 0
  })
  useEffect(() => {
    // Studio stays mounted behind the desktop and office. A Sandbox draft
    // can arrive on the same branch while this workspace is still open.
    const next = handoff.current
    if (next?.workspace !== workspace || next.branch === undefined) return
    handoff.current = null
    if (next === arrival) return
    clear(next)
    choose(next.branch)
  })
  function change(id: number) {
    clear(null)
    choose(id)
    save("studio:" + workspace + ":active", id)
  }
  return (
    <Workspace
      {...props}
      key={id + ":" + (arrival?.sandboxEntry || "")}
      id={id}
      arrival={arrival}
      pick={change}
    />
  )
}
function Workspace({
  state,
  act,
  go,
  open,
  notify,
  handoff,
  id,
  arrival,
  pick,
}: Props & { id: number; arrival: any; pick: (id: number) => void }) {
  const { repo, company, ide } = state
  const sandbox = state.game.mode === "sandbox" && id === 0
  const pr = repo.prs.find((p: any) => p.id === id)
  const branch = id ? pr?.branch || "pr/" + id : "main"
  const closed = !!id && pr?.status !== "open"
  const head = pr?.sha || repo.main
  const remote: Files = pr?.files || repo.files
  const key = "studio:" + ide.workspace + ":" + id
  const [initial] = useState<Draft | null>(() => arrival?.incoming || load(key))
  const [work, setWork] = useState<Draft>(() =>
    initial?.files && initial?.original ? initial : { files: remote, original: remote, base: head },
  )
  const { files, original, base } = work
  const names = Object.keys(files)
  const dirty = names.filter((n) => files[n] !== original[n])
  // The HTTP deployment response and the shared WebSocket snapshot may
  // arrive in either order. Never reload the old main over a fresh release.
  const [pending, setPending] = useState<{ before: string; after: string } | null>(null)
  const waiting = !!pending && head === pending.before && base === pending.after
  const stale = !waiting && head !== base && !!dirty.length
  const [deployError, setDeployError] = useState("")
  const [file, select] = useState<string>(() =>
    [arrival?.file, load(key + ":file"), dirty[0], "checkout.ts"].find((n) => names.includes(n))!,
  )
  const [tabs, setTabs] = useState<string[]>(() =>
    Array.from(new Set([file, ...["checkout.ts", "pricing.ts"].filter((n) => names.includes(n))])),
  )
  const [sidebar, side] = useState(() => (window.innerWidth >= 1100 ? "files" : ""))
  const [expanded, expand] = useState(true)
  const [query, search] = useState("")
  const [panel, panelTab] = useState("terminal"),
    [bottom, showBottom] = useState(() => window.innerHeight >= 600)
  const [height, resize] = useState(() =>
    Math.max(175, Math.min(278, Math.floor(window.innerHeight * 0.285))),
  )
  const [assistant, showChat] = useState(() => !narrow()),
    [request, ask] = useState<any>(null)
  useEffect(() => {
    const mobile = matchMedia("(max-width:900px)")
    const onChange = () => {
      if (mobile.matches) {
        side("")
        showChat(false)
      } else if (window.innerWidth >= 1100) side("files")
    }
    mobile.addEventListener("change", onChange)
    return () => mobile.removeEventListener("change", onChange)
  }, [])
  const [selection, highlight] = useState(""),
    [cursor, position] = useState({ line: 1, column: 1 })
  const [output, log] = useState<string[]>([]),
    [report, results] = useState<any>()
  const [checking, busy] = useState(false),
    [saving, lock] = useState(false)
  const [dialog, popup] = useState(""),
    [title, label] = useState(initial?.title || ""),
    [resolve, confirmMerge] = useState(false)
  const [error, fail] = useState(""),
    [stored, persist] = useState(true)
  const editor = useRef<EditorHandle | null>(null),
    latest = useRef(files),
    seq = useRef(0)
  const currentTab = useRef<HTMLDivElement>(null)
  const readonly = !repo.editable.includes(file) || saving
  const active = state.incidents.find((i: any) => i.phase !== "resolved")
  const failed = report?.checks?.filter((c: any) => !c.passed).length
  const policies = (files: Files) =>
    Object.fromEntries(repo.editable.map((name: string) => [name, files[name]]))
  function logLine(value: string) {
    log((v) => [...v.slice(-60), value])
  }
  function storeDraft() {
    const ok = save(key, dirty.length ? { ...work, title } : null)
    persist(ok)
    return ok
  }
  useEffect(() => {
    storeDraft()
  }, [work, title])
  useEffect(() => {
    save(key + ":file", file)
    save("studio:" + ide.workspace + ":active", id)
    currentTab.current?.scrollIntoView({ block: "nearest", inline: "nearest" })
  }, [file, id, key])
  useEffect(() => {
    if (pending && head !== pending.before) setPending(null)
    if (!waiting && head !== base && !dirty.length && !saving) {
      latest.current = remote
      setWork({ files: remote, original: remote, base: head })
      results(undefined)
    }
  }, [head, base, dirty.length, saving, waiting, pending])
  useEffect(() => {
    if (!waiting && report && report.live !== repo.current) results(undefined)
  }, [repo.current, report, waiting])
  function changeFiles(next: Files, originalFiles = original, revision = base) {
    if (saving) return
    latest.current = next
    setWork({ files: next, original: originalFiles, base: revision })
    setDeployError("")
    results(undefined)
  }
  function openFile(name: string, line?: number) {
    if (!names.includes(name)) return
    if (file !== name) highlight("")
    select(name)
    setTabs((prev) => (prev.includes(name) ? prev : [...prev, name]))
    if (narrow()) {
      side("")
      showChat(false)
    }
    if (line) requestAnimationFrame(() => editor.current?.goto(line))
  }
  function closeFile(name: string) {
    if (tabs.length === 1) {
      side("files")
      return
    }
    const next = tabs.filter((n) => n !== name)
    if (file === name) {
      select(next[Math.max(0, tabs.indexOf(name) - 1)])
      highlight("")
    }
    setTabs(next)
  }
  function show(tab: string) {
    showBottom(true)
    panelTab(tab)
    if (narrow()) {
      side("")
      showChat(false)
    }
  }
  function focusTerminal() {
    show("terminal")
    requestAnimationFrame(() =>
      document.querySelector<HTMLInputElement>('.idecp input[aria-label="Terminal command"]')?.focus(),
    )
  }
  function askPatch(prompt = "", mode = "ask") {
    if (narrow()) side("")
    showChat(true)
    ask({ prompt, mode })
  }
  function toggleSide(tab: string) {
    if (narrow()) showChat(false)
    if (tab === "changes") show("changes")
    side(sidebar === tab ? "" : tab)
  }
  async function run(kind: string, next: Files = latest.current) {
    const ticket = ++seq.current
    busy(true)
    try {
      const data = await act("repo.check", { files: policies(next), replay: kind === "replay" })
      if (ticket === seq.current && next === latest.current) results({ ...data, live: repo.current })
      return data
    } finally {
      if (ticket === seq.current) busy(false)
    }
  }
  function test(kind = "check", next = latest.current) {
    show(kind === "check" ? "checks" : "replay")
    void run(kind, next).catch((e: any) => logLine("Error · " + e.message))
  }
  function apply(next: Files, first: string, undo: boolean) {
    changeFiles(next)
    openFile(first)
    showBottom(true)
    panelTab("checks")
    logLine(
      (undo ? "Undid" : "Applied") +
        " Patch changes in " +
        names.filter((f) => next[f] !== files[f]).join(", ") +
        ".",
    )
    void run("replay", next).catch((e: any) => logLine("Checks · " + e.message))
    if (narrow()) showChat(true)
  }
  function saveNow() {
    notify(storeDraft() ? "Saved in this browser · " + branch : "Storage full. Commit before leaving Studio.")
  }
  function openCommit() {
    if (saving) return
    fail("")
    confirmMerge(false)
    popup("commit")
  }
  function github(review = id) {
    handoff.current = review ? { review, workspace: ide.workspace } : null
    go("code")
  }
  const canDeploy =
    sandbox &&
    !state.freeze &&
    !saving &&
    !checking &&
    !waiting &&
    head === base &&
    (!!dirty.length || repo.main !== repo.current)
  async function deploySandbox() {
    if (!canDeploy) return
    lock(true)
    setDeployError("")
    try {
      const result = await act("sandbox.deploy", { files: policies(files), base })
      // A successful sandbox release is both the working tree and its base,
      // even when a deliberately broken policy fails business checks.
      save(key, null)
      label("")
      latest.current = files
      setPending({ before: base, after: result.sha })
      setWork({ files, original: files, base: result.sha })
      results({ checks: result.checks, live: result.sha })
      logLine(result.message)
      show("checks")
    } catch (e: any) {
      setDeployError(e.message || "Couldn’t deploy these policies.")
      logLine("Deployment failed · " + e.message)
    } finally {
      lock(false)
    }
  }
  async function commit(e: React.FormEvent) {
    e.preventDefault()
    if (saving || stale || closed || !title.trim()) return
    lock(true)
    fail("")
    try {
      const r = await act("repo.commit", {
        files: policies(files),
        id: id || undefined,
        title,
        base,
        resolve,
      })
      save(key, null)
      save("studio:" + ide.workspace + ":active", r.pr)
      github(r.pr)
    } catch (e: any) {
      fail(e.message)
      lock(false)
    }
  }
  function refresh(keep: boolean) {
    if (!keep && !window.confirm("Discard this branch’s draft and load the current revision?")) return
    const next = { ...remote }
    if (keep) {
      const conflicts = dirty.filter((f) => original[f] !== remote[f] && files[f] !== remote[f])
      if (
        conflicts.length &&
        !window.confirm(
          "Your teammate also changed " + conflicts.join(", ") + ". Keep your draft versions of those files?",
        )
      )
        return
      for (const f of dirty) next[f] = files[f]
    }
    changeFiles(next, remote, head)
    show("changes")
    popup("")
  }
  function resizePanel(e: React.PointerEvent<HTMLDivElement>) {
    const y = e.clientY,
      h = e.currentTarget.nextElementSibling!.getBoundingClientRect().height
    const target = e.currentTarget
    target.setPointerCapture(e.pointerId)
    target.onpointermove = (ev) =>
      resize(Math.round(Math.min(window.innerHeight * 0.58, Math.max(120, h + y - ev.clientY))))
    target.onlostpointercapture = () => {
      target.onpointermove = null
    }
  }
  useEffect(() => {
    function keys(e: KeyboardEvent) {
      if (!document.querySelector(".crt-on .os-window:not([inert]) .st") || e.defaultPrevented) return
      if (e.key === "Escape") {
        if (!saving) popup("")
        if (narrow()) {
          side("")
          showChat(false)
        }
        return
      }
      if ((!e.ctrlKey && !e.metaKey) || e.defaultPrevented || dialog) return
      const k = e.key.toLowerCase()
      if (e.code === "Backquote") {
        e.preventDefault()
        if (bottom && panel === "terminal" && document.activeElement?.closest(".idecp")) {
          showBottom(false)
          editor.current?.focus()
        } else focusTerminal()
      }
      if (k === "s") {
        e.preventDefault()
        saveNow()
      }
      if (k === "b") {
        e.preventDefault()
        toggleSide("files")
      }
      if (k === "i" && !e.shiftKey) {
        e.preventDefault()
        askPatch()
      }
      if (k === "f" && e.shiftKey) {
        e.preventDefault()
        side("search")
        if (narrow()) showChat(false)
      }
    }
    window.addEventListener("keydown", keys)
    return () => window.removeEventListener("keydown", keys)
  })
  const q = query.trim().toLowerCase()
  const hits = q
    ? names
        .flatMap((name) =>
          files[name]
            .split("\n")
            .map((line, i) => ({ name, line, n: i + 1 }))
            .filter((r) => r.line.toLowerCase().includes(q)),
        )
        .slice(0, 80)
    : []
  const nav = (id: string, title: string, Icon: any, onClick: () => void, badge?: number) => (
    <button
      key={id}
      title={title}
      aria-label={title}
      className={sidebar === id ? "on" : ""}
      onClick={onClick}
    >
      <Icon size={20} strokeWidth={1.7} />
      {!!badge && <i>{badge}</i>}
    </button>
  )
  const fileItem = (f: string) => (
    <button key={f} className={"st-file" + (file === f ? " on" : "")} onClick={() => openFile(f)}>
      <Kind name={f} />
      <span>{f}</span>
      {dirty.includes(f) ? <i>M</i> : !repo.editable.includes(f) ? <LockKeyhole size={11} /> : null}
    </button>
  )

  return (
    <div className="st" aria-label="Studio IDE">
      <header className="st-top">
        <button
          className="st-back"
          onClick={() => go("desktop")}
          title="Minimize Studio"
          aria-label="Minimize Studio"
        >
          <ArrowLeft size={17} />
        </button>
        <button className="st-brand" title="Open workspace (Ctrl+K)" onClick={() => open("search")}>
          <span>
            <CodeXml size={19} strokeWidth={2.5} />
          </span>
          Studio
        </button>
        <div className="st-divider" />
        <span className="st-company">
          {company.name}
          <i>/</i>
          <strong>{company.repo}</strong>
        </span>
        <label className="st-branch" title="Switch branch">
          <GitBranch size={13} />
          <span>{branch}</span>
          <ChevronDown size={13} />
          <select
            aria-label="Switch branch"
            value={id}
            disabled={saving}
            onChange={(e) => pick(Number(e.target.value))}
          >
            <option value={0}>main</option>
            {repo.prs
              .filter((p: any) => p.status === "open" || p.id === id)
              .map((p: any) => (
                <option key={p.id} value={p.id}>
                  #{p.id} · {p.branch} · {p.title}
                </option>
              ))}
            {id !== 0 && !pr && <option value={id}>Archived #{id}</option>}
          </select>
        </label>
        <div className="st-space" />
        <div className="st-actions">
          <button className="st-git" title="Open GitHub" onClick={() => github()}>
            <GitPullRequest size={15} />
            <span>GitHub</span>
          </button>
          <button
            title="Run checks"
            aria-label="Run checks"
            className="st-run"
            disabled={checking || saving}
            onClick={() => test()}
          >
            <Play size={14} fill="currentColor" />
            <span>{checking ? "Running…" : "Run checks"}</span>
          </button>
          <button
            title="Replay carts"
            aria-label="Replay carts"
            onClick={() => test("replay")}
            disabled={checking || saving}
          >
            <ShoppingCart size={15} />
            <span>Replay carts</span>
          </button>
          {sandbox ? (
            <button
              className="st-primary sbx-deploy"
              aria-label="Deploy to sandbox"
              title={
                state.freeze
                  ? "Release freeze is on"
                  : stale
                    ? "Rebase your draft first"
                    : !dirty.length && repo.main === repo.current
                      ? "Edit a policy to deploy"
                      : "Deploy to sandbox without a pull request, even if business checks fail"
              }
              disabled={!canDeploy}
              onClick={deploySandbox}
            >
              <Rocket size={16} />
              <b>
                {saving ? (
                  "Deploying…"
                ) : waiting ? (
                  "Syncing…"
                ) : (
                  <>
                    Deploy<em> to sandbox</em>
                  </>
                )}
              </b>
            </button>
          ) : (
            <button
              title="Commit"
              aria-label="Commit"
              className="st-primary"
              onClick={openCommit}
              disabled={saving}
            >
              <GitCommitHorizontal size={16} />
              <span>Commit</span>
              {!!dirty.length && <i>{dirty.length}</i>}
            </button>
          )}
          <button
            className={"st-patch" + (assistant ? " on" : "")}
            title="Toggle Patch"
            aria-label="Toggle Patch"
            aria-pressed={assistant}
            onClick={() => {
              if (narrow()) side("")
              showChat(!assistant)
            }}
          >
            <Mark size={17} />
            <span>Patch</span>
          </button>
        </div>
      </header>
      <div className="st-body">
        <nav className="st-rail" aria-label="IDE tools">
          {nav("files", "Explorer (Ctrl+B)", FileIcon, () => toggleSide("files"))}
          {nav("search", "Search project (Ctrl+Shift+F)", Search, () => toggleSide("search"))}
          {nav("changes", "Source control", GitBranch, () => toggleSide("changes"), dirty.length)}
          {nav("terminal", "Terminal", Terminal, focusTerminal)}
          <div className="st-space" />
          {active && nav("page", "Active incident", Radio, () => go("incidents"), 1)}
          {state.journal && nav("mentor", "Internship guide", GraduationCap, () => go("internship"))}
          {nav("chat", "Slack", MessageSquare, () => go("chat"))}
          {nav("desk", "Desktop", Monitor, () => go("desktop"))}
          {nav("help", "Keyboard shortcuts", CircleHelp, () => popup("help"))}
        </nav>
        {sidebar && (
          <aside className="st-side">
            <div className="st-side-title">
              <strong>{{ files: "Explorer", search: "Search", changes: "Source control" }[sidebar]}</strong>
              <button title="Close sidebar" aria-label="Close sidebar" onClick={() => side("")}>
                <X size={14} />
              </button>
            </div>
            <div className="st-tree">
              {sidebar === "files" ? (
                <>
                  <button className="st-folder" onClick={() => expand(!expanded)}>
                    {expanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                    <b>{company.repo}</b>
                  </button>
                  {expanded && names.map(fileItem)}
                  <div className="st-side-line" />
                  <div className="st-sub">Open pull requests</div>
                  {repo.prs.filter((p: any) => p.status === "open").length ? (
                    repo.prs
                      .filter((p: any) => p.status === "open")
                      .map((p: any) => (
                        <button
                          key={p.id}
                          className="st-pr"
                          title={p.title}
                          onClick={() => pick(p.id)}
                          disabled={saving}
                        >
                          <GitPullRequest size={14} />
                          <span>
                            #{p.id} {p.title}
                          </span>
                        </button>
                      ))
                  ) : (
                    <p className="st-empty">No open pull requests</p>
                  )}
                </>
              ) : sidebar === "search" ? (
                <>
                  <input
                    className="st-search"
                    type="search"
                    value={query}
                    autoFocus
                    aria-label="Search project"
                    onChange={(e) => search(e.target.value)}
                    placeholder="Find in files"
                  />
                  <p className="st-empty">
                    {!q
                      ? "Search all " + names.length + " files"
                      : hits.length + (hits.length === 80 ? "+" : "") + " matching lines"}
                  </p>
                  {hits.map((r) => (
                    <button className="st-hit" key={r.name + r.n} onClick={() => openFile(r.name, r.n)}>
                      <span>
                        {r.name} · {r.n}
                      </span>
                      <code>{r.line.trim()}</code>
                    </button>
                  ))}
                </>
              ) : (
                <>
                  <div className="st-sub">Changes · {dirty.length}</div>
                  {dirty.length ? dirty.map(fileItem) : <p className="st-empty">Working tree clean</p>}
                  <button className="st-side-action" onClick={openCommit}>
                    <GitCommitHorizontal size={16} />
                    Commit changes
                  </button>
                  {dirty.length > 0 && (
                    <button className="st-side-action" disabled={saving} onClick={() => refresh(false)}>
                      <RotateCcw size={14} />
                      Discard draft
                    </button>
                  )}
                  <button className="st-side-action" onClick={() => github()}>
                    <GitPullRequest size={14} />
                    View on GitHub
                  </button>
                </>
              )}
            </div>
            {state.journal && (
              <button className="st-learn" onClick={() => go("internship")}>
                <GraduationCap size={16} />
                Internship guide
                <ChevronRight size={14} />
              </button>
            )}
            <div className="st-env">
              <span>
                <i />
                {state.game.mode === "sandbox" ? "Sandbox" : "Production"}
              </span>
              <code>{repo.current.slice(0, 7)}</code>
            </div>
          </aside>
        )}
        <div className="st-center">
          <div className="st-tabline">
            <div className="st-tabs">
              {tabs.map((t) => (
                <div
                  key={t}
                  ref={t === file ? currentTab : undefined}
                  className={"st-tab" + (file === t ? " on" : "")}
                >
                  <button onClick={() => openFile(t)}>
                    <Kind name={t} />
                    {t}
                    {dirty.includes(t) && <i title="Modified" />}
                  </button>
                  {tabs.length > 1 && (
                    <button aria-label={"Close " + t} onClick={() => closeFile(t)}>
                      <X size={13} />
                    </button>
                  )}
                </div>
              ))}
            </div>
            <button
              title="Toggle terminal panel"
              aria-label="Toggle terminal panel"
              onClick={() => showBottom(!bottom)}
            >
              <PanelBottom size={15} />
            </button>
          </div>
          <div className="st-crumbs">
            <span>{company.repo}</span>
            <ChevronRight size={13} />
            <Kind name={file} />
            {file}
            {readonly && <b>Read-only</b>}
            <div className="st-space" />
            <button title="Undo" aria-label="Undo" disabled={readonly} onClick={() => editor.current?.undo()}>
              <Undo2 size={14} />
            </button>
            <button title="Redo" aria-label="Redo" disabled={readonly} onClick={() => editor.current?.redo()}>
              <Redo2 size={14} />
            </button>
            <button title="Find in file" aria-label="Find in file" onClick={() => editor.current?.find()}>
              <Search size={14} />
            </button>
            <button
              className="st-ask"
              title={failed ? "Draft a fix for the failing checks" : "Ask Patch about selection (Ctrl+I)"}
              onClick={() =>
                failed ? askPatch("Fix the failing checks and replay all carts", "edit") : askPatch()
              }
            >
              <Mark size={14} />
              {failed ? "Fix with Patch" : selection ? "Ask about selection" : "Ask Patch"}
            </button>
          </div>
          {sandbox && (deployError || state.freeze) && (
            <div className="st-warn sbx-warn" role="alert">
              {deployError || "Release freeze is on. Direct deployments are paused."}
              {deployError && <button onClick={() => setDeployError("")}>Dismiss</button>}
            </div>
          )}
          {(stale || closed || pr?.stale) && (
            <div className="st-warn">
              {closed
                ? "This branch has closed. Copy edits before switching."
                : stale
                  ? "A teammate updated this branch."
                  : "This branch is behind main."}
              {stale && !closed ? (
                <>
                  <button onClick={() => refresh(true)}>Rebase draft</button>
                  <button onClick={() => refresh(false)}>Discard</button>
                </>
              ) : (
                <button onClick={() => github()}>View GitHub</button>
              )}
            </div>
          )}
          <div className="st-edit">
            <Editor
              file={file}
              code={files[file]}
              readOnly={readonly}
              onChange={(code) => changeFiles({ ...latest.current, [file]: code })}
              onCursor={position}
              onSelection={highlight}
              onAsk={() => askPatch()}
              onRun={() => test()}
              onSave={saveNow}
              editorRef={editor}
            />
          </div>
          <div
            className="st-split"
            hidden={!bottom}
            onPointerDown={resizePanel}
            onDoubleClick={() => resize(218)}
            title="Drag to resize"
          />
          <div className="st-console" hidden={!bottom} style={{ height }}>
            <ConsolePanel
              {...{
                state,
                files,
                baseFiles: original,
                branch,
                checks: report?.checks,
                replay: report?.replay,
                output,
                run,
                openFile,
                tab: panel,
                setTab: panelTab,
                hide: () => showBottom(false),
                ask: askPatch,
              }}
            />
          </div>
        </div>
        <Assistant
          {...{
            state,
            act,
            files,
            file,
            selection,
            storageKey: key,
            openFile,
            visible: assistant,
            hide: () => showChat(false),
            request,
            replace: apply,
            locked: saving,
          }}
        />
      </div>
      <footer className="st-status">
        <button title="Source control" onClick={() => toggleSide("changes")}>
          <GitBranch size={13} />
          <span>{branch}</span>
          {dirty.length ? "*" : ""}
        </button>
        <button
          title="Open checks"
          onClick={() => show("checks")}
          className={failed ? "bad" : report ? "pass" : ""}
        >
          {failed ? <CircleX size={13} /> : report ? <CheckCircle2 size={13} /> : <Play size={11} />}
          {checking
            ? "Running…"
            : report
              ? failed
                ? failed + " failed"
                : report.checks.length + " passed"
              : "Checks"}
        </button>
        <button className={"st-saved" + (!stored ? " bad" : "")} onClick={saveNow}>
          {stored && <Check size={12} />}
          {!stored ? "Save failed" : dirty.length ? "Saved locally" : "Up to date"}
        </button>
        <div className="st-space" />
        <button
          className="st-completion"
          disabled={readonly}
          onClick={() => {
            editor.current?.focus()
            editor.current?.suggest()
          }}
        >
          <Braces size={13} />
          Suggestions · Ctrl+Space
        </button>
        <button onClick={() => editor.current?.focus()}>
          Ln {cursor.line}, Col {cursor.column}
        </button>
        <span className="st-lang">
          {file.endsWith(".ts") ? "TypeScript" : file.endsWith(".md") ? "Markdown" : "JavaScript"}
        </span>
        <button className="st-fhelp" onClick={() => popup("help")} title="Keyboard shortcuts">
          <CircleHelp size={13} />
        </button>
      </footer>
      {dialog && (
        <div
          className="st-shade"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !saving) popup("")
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-label={dialog === "help" ? "Keyboard shortcuts" : "Commit changes"}
            className="st-dialog"
          >
            <div className="st-dtop">
              <h2>
                {dialog === "help"
                  ? "Keyboard shortcuts"
                  : id
                    ? "Update pull request #" + id
                    : "Commit changes"}
              </h2>
              <button aria-label="Close dialog" disabled={saving} onClick={() => popup("")}>
                <X size={17} />
              </button>
            </div>
            {dialog === "help" ? (
              <>
                {[
                  ["Search all files", "Ctrl+Shift+F"],
                  ["Find in this file", "Ctrl+F"],
                  ["Ask Patch about selection", "Ctrl+I"],
                  ["Show completions", "Ctrl+Space"],
                  ["Accept a suggestion", "Tab"],
                  ["Run checks", "Ctrl+Enter"],
                  ["Save local draft", "Ctrl+S"],
                  ["Toggle explorer", "Ctrl+B"],
                  ["Toggle terminal", "Ctrl+\u0060"],
                  ["Switch apps", "Ctrl+K"],
                ].map(([name, k]) => (
                  <div className="st-short" key={k}>
                    {name}
                    <kbd>{k}</kbd>
                  </div>
                ))}
                <p>
                  Edit the three TypeScript policies. Type <code>help</code> in the simulated terminal for
                  supported commands. Patch runs locally by default. Check its suggestions before opening a
                  PR.
                </p>
              </>
            ) : (
              <form onSubmit={commit}>
                <p>
                  {id
                    ? "Push an update to " + branch + ". Reviewers will need to approve it again."
                    : "This creates a feature branch and opens a pull request for review. Production stays on its current release."}
                </p>
                <div className="st-files">
                  {dirty.length ? (
                    dirty.map((n) => (
                      <div key={n}>
                        <Kind name={n} />
                        {n}
                        <i>M</i>
                      </div>
                    ))
                  ) : (
                    <p>{pr?.stale ? "Update this branch from main." : "Edit a policy before committing."}</p>
                  )}
                </div>
                {report && (
                  <p className={failed ? "bad" : "pass"}>
                    {failed ? failed + " checks failed" : report.checks.length + " checks passed"}
                    {report.replay?.length ? " · " + report.replay.length + " carts replayed" : ""}
                  </p>
                )}
                <label>
                  Commit title
                  <input
                    autoFocus
                    maxLength={100}
                    aria-label="Commit title"
                    placeholder="Describe your change"
                    value={title}
                    onChange={(e) => label(e.target.value)}
                    required
                  />
                </label>
                {pr?.stale && (
                  <label className="st-resolve">
                    <input
                      type="checkbox"
                      checked={resolve}
                      onChange={(e) => confirmMerge(e.target.checked)}
                    />
                    I reviewed overlapping edits on main and want to keep my version.
                  </label>
                )}
                {(error || closed || stale) && (
                  <p className="bad" role="alert">
                    {closed
                      ? "This branch is closed."
                      : stale
                        ? "Rebase your draft before committing."
                        : error}
                  </p>
                )}
                <div className="st-dbuttons">
                  <button type="button" disabled={saving} onClick={() => popup("")}>
                    Cancel
                  </button>
                  <button
                    className="st-primary"
                    disabled={saving || closed || stale || !title.trim() || (!dirty.length && !pr?.stale)}
                    type="submit"
                  >
                    <GitPullRequest size={15} />
                    {saving ? "Committing…" : id ? "Update pull request" : "Open pull request"}
                  </button>
                </div>
              </form>
            )}
          </section>
        </div>
      )}
    </div>
  )
}
