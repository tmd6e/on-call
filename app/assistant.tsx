"use client"
import React, { useEffect, useRef, useState } from "react"
import {
  ArrowUp,
  ArrowUpRight,
  BookOpen,
  Check,
  ClipboardList,
  CodeXml,
  FileCode2,
  GitPullRequest,
  LoaderCircle,
  Plus,
  Undo2,
  X,
  Sparkles,
} from "lucide-react"
import { diffLines } from "./console"
import "./assistant.css"

type Files = Record<string, string>
type Edit = { file: string; before: string; after: string }
type Mode = "ask" | "plan" | "edit" | "review"
type Line = {
  role: "user" | "assistant"
  content: string
  context?: string
  mode?: Mode
  edits?: Edit[]
  source?: "local" | "model"
  decision?: "applied" | "dismissed" | "undone"
  validation?: string
}
const modes: Mode[] = ["ask", "plan", "edit", "review"]

export function Mark({ size = 21 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <path d="M16 1 30 9 16 17 2 9Z" fill="#d7ccff" />
      <path d="m2 9 14 8v14L2 23Z" fill="#8b70f5" />
      <path d="M30 9v14l-14 8V17Z" fill="#aa90ff" />
      <path d="m16 9 2.7 5.3L24 17l-5.3 2.6L16 25l-2.6-5.4L8 17l5.4-2.7Z" fill="#2a2253" />
    </svg>
  )
}
function Diff({ edit, openFile }: { edit: Edit; openFile: (name: string, line?: number) => void }) {
  const d = diffLines(edit.before, edit.after)
  return (
    <div className="pa-diff">
      <button onClick={() => openFile(edit.file, d.rows.find((r) => r.kind === "+")?.after)}>
        <FileCode2 size={14} />
        {edit.file}
        <ArrowUpRight size={13} />
        <span>+{d.added}</span>
        <b>−{d.removed}</b>
      </button>
      <pre>
        {d.rows.map((r, i) => (
          <div key={i} className={r.kind === "+" ? "ins" : r.kind === "-" ? "del" : ""}>
            {r.kind} {r.code}
          </div>
        ))}
      </pre>
    </div>
  )
}
function Rich({ text }: { text: string }) {
  return (
    <div className="pa-text">
      {text
        .split(/\x60\x60\x60/)
        .map((block, i) =>
          i % 2 ? (
            <pre key={i}>{block.replace(/^(?:typescript|ts|js|diff)?\n/, "")}</pre>
          ) : (
            <React.Fragment key={i}>
              {block
                .split(/(\x60[^\x60\n]+\x60|\*\*[^*\n]+\*\*)/)
                .map((t, k) =>
                  k % 2 ? (
                    t.startsWith("*") ? (
                      <strong key={k}>{t.slice(2, -2)}</strong>
                    ) : (
                      <code key={k}>{t.slice(1, -1)}</code>
                    )
                  ) : (
                    t
                  ),
                )}
            </React.Fragment>
          ),
        )}
    </div>
  )
}

export function Assistant({
  state,
  act,
  files,
  file,
  selection,
  storageKey,
  openFile,
  visible,
  hide,
  request,
  replace,
  locked,
}: any) {
  const key = storageKey + ":patch"
  const [thread, setThread] = useState<Line[]>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(key) || "[]")
      return Array.isArray(saved) ? saved : []
    } catch {
      return []
    }
  })
  const [mode, switchMode] = useState<Mode>("ask"),
    [prompt, type] = useState(""),
    [pending, wait] = useState(false),
    [model, optIn] = useState(false)
  const field = useRef<HTMLTextAreaElement>(null),
    log = useRef<HTMLDivElement>(null)
  const selectionText = selection?.trim()?.slice(0, 1800) || ""
  const focus = () => requestAnimationFrame(() => field.current?.focus())
  useEffect(() => {
    if (!request) return
    if (request.prompt) type(request.prompt)
    switchMode(request.mode || "ask")
    focus()
  }, [request])
  useEffect(() => {
    try {
      if (thread.length) localStorage.setItem(key, JSON.stringify(thread.slice(-24)))
      else localStorage.removeItem(key)
    } catch {}
  }, [thread, key])
  useEffect(() => {
    if (visible && log.current) log.current.scrollTop = thread.length ? log.current.scrollHeight : 0
  }, [visible, thread, pending])
  async function send(value = prompt, kind = mode) {
    if (!value.trim() || pending || locked) return
    const question: Line = {
      role: "user",
      content: value.trim(),
      context: file + (selectionText ? " · selection" : ""),
      mode: kind,
    }
    const next = [...thread.slice(-22), question]
    wait(true)
    type("")
    setThread(next)
    switchMode(kind)
    const useModel = model
    optIn(false)
    try {
      const result = await act("ide.assist", {
        mode: kind,
        prompt: question.content,
        file,
        files,
        selection: selectionText,
        useModel,
        history: thread.slice(-8).map(({ role, content }) => ({ role, content: content.slice(0, 700) })),
      })
      const passed = result.checks?.filter((c: any) => c.passed).length
      setThread([
        ...next,
        {
          role: "assistant",
          source: result.source,
          content: result.text,
          edits: result.edits,
          validation: result.edits?.length
            ? passed + "/" + result.checks.length + " checks  ·  " + result.replay.length + " carts"
            : undefined,
        },
      ])
    } catch (e: any) {
      setThread([
        ...next,
        { role: "assistant", content: e.message || "I couldn’t read the draft. Try again." },
      ])
      type(value)
    } finally {
      wait(false)
    }
  }
  function decide(n: number, decision: Line["decision"]) {
    if (locked) return
    const edits = thread[n].edits!
    const undo = decision === "undone"
    if (decision !== "dismissed") {
      if (!edits.every((e) => files[e.file] === (undo ? e.after : e.before))) return
      const next: Files = { ...files }
      for (const e of edits) next[e.file] = undo ? e.before : e.after
      replace(next, edits[0].file, undo)
    }
    setThread(thread.map((item, i) => (i === n ? { ...item, decision } : item)))
  }
  const examples: [any, string, Mode, string][] = [
    [
      BookOpen,
      selectionText ? "Explain selection" : "Explain " + file,
      "ask",
      selectionText ? "Explain this selection in plain English" : "Explain " + file + " in plain English",
    ],
    [
      ClipboardList,
      state.journal ? "Plan my internship ticket" : "Plan a safe change",
      "plan",
      state.journal ? "Help with my internship ticket" : "How should I change " + file + " safely?",
    ],
    [GitPullRequest, "Review against production", "review", "Find bugs and compare with production"],
    [CodeXml, "Draft a timeout adjustment", "edit", "Increase baseMs by 100 ms"],
  ]
  return (
    <aside className={"pa" + (visible ? " shown" : "")} aria-label="Patch coding assistant">
      <div className="pa-top">
        <Mark />
        <strong>Patch</strong>
        <small>{model ? "Model" : "Local"}</small>
        <button
          title="New chat"
          aria-label="New chat"
          disabled={pending || !thread.length}
          onClick={() => {
            setThread([])
            type("")
            switchMode("ask")
            optIn(false)
            focus()
          }}
        >
          <Plus size={17} />
        </button>
        <button title="Close Patch" aria-label="Close Patch" onClick={hide}>
          <X size={16} />
        </button>
      </div>
      <div className="pa-feed" role="log" ref={log}>
        {!thread.length ? (
          <div className="pa-zero">
            <div className="pa-orbit">
              <Mark size={42} />
            </div>
            <h2>What are we building?</h2>
            <p>I can trace a checkout, review a change, or draft a fix for your branch.</p>
            <div className="pa-prompts">
              {examples.map(([Icon, label, kind, value]) => (
                <button key={kind} disabled={locked} onClick={() => send(value, kind)}>
                  <Icon size={16} />
                  {label}
                  <ArrowUpRight size={14} />
                </button>
              ))}
            </div>
          </div>
        ) : (
          thread.map((line, n) => {
            const done = line.decision === "applied",
              edits = line.edits || []
            const can = edits.every((e) => files[e.file] === (done ? e.after : e.before))
            return (
              <div key={n} className={"pa-item " + line.role}>
                <div className="pa-label">
                  {line.role === "user" ? (
                    <>
                      <b>You</b>
                      <span>
                        {line.mode} · {line.context}
                      </span>
                    </>
                  ) : (
                    <>
                      <Mark size={17} />
                      <b>Patch</b>
                      <span>{line.source}</span>
                    </>
                  )}
                </div>
                <Rich text={line.content} />
                {edits.length > 0 && (
                  <div className="pa-edit">
                    <div className="pa-valid">
                      <Check size={14} />
                      {line.validation}
                    </div>
                    {edits.map((e) => (
                      <Diff key={e.file} edit={e} openFile={openFile} />
                    ))}
                    {line.decision === "dismissed" || line.decision === "undone" ? (
                      <small>{line.decision === "undone" ? "Changes undone" : "Proposal dismissed"}</small>
                    ) : (
                      <>
                        {!can && <p className="pa-warning">The draft changed. Request a fresh preview.</p>}
                        <div className="pa-decide">
                          {done ? (
                            <>
                              <span>
                                <Check size={14} /> Applied
                              </span>
                              <button disabled={!can || locked} onClick={() => decide(n, "undone")}>
                                <Undo2 size={14} />
                                Undo changes
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                className="pa-apply"
                                disabled={!can || locked}
                                onClick={() => decide(n, "applied")}
                              >
                                <Check size={14} />
                                Apply changes
                              </button>
                              <button disabled={locked} onClick={() => decide(n, "dismissed")}>
                                Dismiss
                              </button>
                            </>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                )}
              </div>
            )
          })
        )}
        {pending && (
          <div className="pa-busy">
            <LoaderCircle size={16} />
            Reading the draft and running checks…
          </div>
        )}
      </div>
      <div className="pa-foot">
        <div className="pa-modes">
          {modes.map((m) => (
            <button
              aria-pressed={mode === m}
              key={m}
              onClick={() => {
                switchMode(m)
                focus()
              }}
            >
              {m[0].toUpperCase() + m.slice(1)}
            </button>
          ))}
        </div>
        <div className="pa-input">
          <div className="pa-context">
            <FileCode2 size={13} />
            {file}
            {selectionText && <b>· {selectionText.length} chars selected</b>}
            {!!selectionText && !prompt && (
              <button
                className="pa-explain"
                disabled={pending || locked}
                onClick={() => send("Explain this selection in plain English", "ask")}
              >
                Explain
              </button>
            )}
          </div>
          <textarea
            aria-label="Ask Patch"
            ref={field}
            placeholder={
              {
                ask: "Ask about your code…",
                plan: "Describe your task…",
                edit: "Describe a change to preview…",
                review: "What should I review?",
              }[mode]
            }
            maxLength={2000}
            value={prompt}
            onChange={(e) => type(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault()
                void send()
              }
            }}
          />
          <div className="pa-send">
            {state.ide.modelAvailable ? (
              <label>
                <input type="checkbox" checked={model} onChange={(e) => optIn(e.target.checked)} />
                Use host model once
              </label>
            ) : (
              <span>
                <Sparkles size={13} />
                Local assistant
              </span>
            )}
            <button
              aria-label="Send message"
              title="Send message (Enter)"
              disabled={pending || locked || !prompt.trim()}
              onClick={() => send()}
            >
              <ArrowUp size={16} />
            </button>
          </div>
        </div>
        <div className="pa-hint">
          {model
            ? "Sends this prompt, selection, policies and check summary to the host’s configured model."
            : mode === "edit"
              ? "You review every change before applying it."
              : "Select code and press Ctrl+I to ask Patch."}
        </div>
      </div>
    </aside>
  )
}
