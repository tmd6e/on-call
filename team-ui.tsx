"use client"

import React, { useEffect, useLayoutEffect, useRef, useState } from "react"
import { createPortal } from "react-dom"
import {
  ArrowUpRight,
  Check,
  CheckCheck,
  Circle,
  CircleCheck,
  Clock3,
  Flag,
  Hash,
  Mail,
  MessageSquare,
  Plus,
  Search,
  Send,
  Ticket,
  UserRound,
  X,
} from "lucide-react"
import type { createTeam } from "./team"
import "./team.css"

type Team = ReturnType<ReturnType<typeof createTeam>["snapshot"]>
type TicketData = Team["tickets"][number]
type Props = {
  team: Team
  user: string
  players: string[]
  run: (action: string, data: any) => Promise<boolean>
  go?: (tab: string) => void
  openIssue: (id: string) => void
  initialIssue?: string
}
const date = (at: number) => new Date(at).toLocaleDateString(undefined, { month: "short", day: "numeric" })
const time = (at: number) =>
  new Date(at).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })
const stamp = (at: number, now: number) => (date(at) === date(now) ? "" : date(at) + " · ") + time(at)
const money = (n: number) => "$" + n.toLocaleString("en-US")
const initials = (name: string) =>
  name
    .split(" ")
    .map((s) => s[0])
    .slice(0, 2)
    .join("")
    .toUpperCase()
const pageTitles = {
  board: ["Trello", "Engineering board"],
  chat: ["Slack", "Engineering workspace"],
  inbox: ["Inbox", "Company announcements, customer escalations and private feedback."],
  career: ["Career", "Engineering record"],
}
function ProductIcon({ slack }: { slack: boolean }) {
  return slack ? (
    <svg width="29" height="29" viewBox="0 0 32 32" aria-hidden="true">
      {["#36c5f0", "#2eb67d", "#ecb22e", "#e01e5a"].map((color, i) => (
        <g fill={color} transform={"rotate(" + i * 90 + " 16 16)"} key={color}>
          <rect x="1" y="9" width="14" height="6" rx="3" />
          <path d="M15 7H12a3 3 0 1 1 3-3Z" />
        </g>
      ))}
    </svg>
  ) : (
    <svg width="28" height="28" viewBox="0 0 28 28" aria-hidden="true">
      <rect width="28" height="28" rx="5" fill="#0c66e4" />
      <rect x="5" y="5" width="7.4" height="17" rx="1.6" fill="white" />
      <rect x="15.6" y="5" width="7.4" height="11" rx="1.6" fill="white" />
    </svg>
  )
}
function Avatar({ name, team }: { name: string; team: Team }) {
  const person = team.people.find((p) => p.name === name)
  return (
    <span
      className="rt-face"
      title={name || "Unassigned"}
      style={{ background: person?.color || (name ? "#4d59a6" : "#e6e9f1") }}
    >
      {name ? initials(name) : <UserRound size={13} color="#667389" />}
    </span>
  )
}
function LinkedText({
  text,
  team,
  openIssue,
}: {
  text: string
  team: Team
  openIssue: (id: string) => void
}) {
  return (
    <>
      {text.split(/(\b[a-z]{1,3}-\d+\b)/gi).map((part, i) => {
        const id = part.toUpperCase()
        return i % 2 && team.tickets.some((t) => t.id === id) ? (
          <button
            key={i}
            type="button"
            className="rt-reference"
            title="Open in Trello"
            onClick={() => openIssue(id)}
          >
            {part}
          </button>
        ) : (
          part
        )
      })}
    </>
  )
}
function Modal({ title, close, children }: { title: string; close: () => void; children: React.ReactNode }) {
  const anchor = useRef<HTMLSpanElement>(null)
  const ref = useRef<HTMLDialogElement>(null)
  const dismiss = useRef(close)
  dismiss.current = close
  const [glass, setGlass] = useState<HTMLElement | null>(null)
  const [visible, setVisible] = useState(false)
  useLayoutEffect(() => {
    const opener = document.activeElement
    const origin = anchor.current!.parentElement!
    setGlass(origin.closest<HTMLElement>("[data-computer-glass]") || document.body)
    // The portal is outside the app's scrollpane. Follow its real owner when
    // the app is minimized or the player steps away, without losing form data.
    const sync = () => setVisible(!origin.closest("[inert], [hidden]"))
    sync()
    const observer = new MutationObserver(sync)
    for (let node: HTMLElement | null = origin; node; node = node.parentElement)
      observer.observe(node, { attributes: true, attributeFilter: ["inert", "hidden"] })
    return () => {
      observer.disconnect()
      if (
        opener instanceof HTMLElement &&
        opener.isConnected &&
        !opener.closest("[inert]") &&
        !document.activeElement?.closest("[data-return-office]")
      )
        opener.focus({ preventScroll: true })
    }
  }, [])
  useLayoutEffect(() => {
    const dialog = ref.current
    if (!glass || !dialog || !visible) return
    const inactive = () => dialog.closest("[inert]") || anchor.current?.closest("[inert]")
    const selector = "button, input, select, textarea, a[href], [tabindex]"
    const focusable = (el: HTMLElement) =>
      el.tabIndex >= 0 && !el.matches(":disabled") && !el.closest("[inert]") && !!el.getClientRects().length
    if (!inactive()) {
      const initial =
        dialog.querySelector<HTMLElement>("[data-initial-focus]") ||
        dialog.querySelector<HTMLElement>("button")
      initial?.focus({ preventScroll: true })
    }
    // A native modal would make the physical exit control inert too. Cycle
    // through this window and the exit while leaving the game behind it alone.
    function keys(e: KeyboardEvent) {
      if (e.defaultPrevented || e.isComposing || inactive()) return
      const other = (e.target as Element | null)?.closest?.('dialog, [role="dialog"]')
      if (other && other !== dialog) return
      if (e.key === "Escape") {
        e.preventDefault()
        e.stopPropagation()
        if (!e.repeat) dismiss.current()
        return
      }
      if (e.key !== "Tab" || e.altKey || e.ctrlKey || e.metaKey) return
      const controls = [
        ...dialog!.querySelectorAll<HTMLElement>(selector),
        ...document.querySelectorAll<HTMLElement>("[data-return-office]"),
      ].filter(focusable)
      e.preventDefault()
      e.stopPropagation()
      const index = controls.indexOf(document.activeElement as HTMLElement)
      const next =
        index < 0
          ? e.shiftKey
            ? controls.length - 1
            : 0
          : (index + (e.shiftKey ? -1 : 1) + controls.length) % controls.length
      controls[next]?.focus()
    }
    document.addEventListener("keydown", keys, true)
    return () => document.removeEventListener("keydown", keys, true)
  }, [glass, visible])
  return (
    <>
      <span hidden ref={anchor} />
      {glass &&
        createPortal(
          <div
            hidden={!visible}
            className={"rt-root rt-curtain" + (glass === document.body ? " rt-standalone" : "")}
            onClick={(e) => {
              e.stopPropagation()
              if (e.target === e.currentTarget) close()
            }}
          >
            <dialog ref={ref} open={visible} className="rt-dialog" aria-label={title}>
              <div>
                <div className="rt-hrow">
                  <b>{title}</b>
                  <button type="button" className="rt-icon" onClick={close} aria-label="Close">
                    <X size={18} />
                  </button>
                </div>
                {children}
              </div>
            </dialog>
          </div>,
          glass,
        )}
    </>
  )
}
function IssueForm({
  team,
  user,
  players,
  run,
  close,
  initial = "",
}: Props & { close: () => void; initial?: string }) {
  const [busy, setBusy] = useState(false)
  return (
    <Modal title="New issue" close={close}>
      <form
        className="rt-stack"
        onSubmit={async (e) => {
          e.preventDefault()
          const fields = Object.fromEntries(new FormData(e.currentTarget))
          setBusy(true)
          if (await run("team.create", { ...fields, points: Number(fields.points) })) close()
          setBusy(false)
        }}
      >
        <label>
          Title
          <input
            name="title"
            placeholder="What needs to change?"
            defaultValue={initial.slice(0, 140)}
            required
            maxLength={140}
            data-initial-focus
          />
        </label>
        <label>
          Description
          <textarea
            name="description"
            defaultValue={initial}
            rows={4}
            placeholder="Expected behavior, steps and acceptance criteria"
            maxLength={3000}
          />
        </label>
        <div className="rt-pair">
          <label>
            Type
            <select name="label">
              {team.labels.map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
          <label>
            Priority
            <select name="priority" defaultValue="Medium">
              {["High", "Medium", "Low"].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
          <label>
            Assignee
            <select name="assignee">
              <option value="">Unassigned</option>
              {[...players, ...team.people.map((p) => p.name)].map((v) => (
                <option key={v} value={v}>
                  {v === user ? "Me · " + v : v}
                </option>
              ))}
            </select>
          </label>
          <label>
            Story points
            <select name="points" defaultValue="3">
              {[1, 2, 3, 5, 8].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
        </div>
        <div className="rt-end">
          <button type="button" onClick={close}>
            Cancel
          </button>
          <button className="rt-primary" disabled={busy}>
            Create issue
          </button>
        </div>
      </form>
    </Modal>
  )
}
function IssueDetail({
  team,
  user,
  players,
  run,
  close,
  t,
  go,
}: Props & { t: TicketData; close: () => void }) {
  const [text, setText] = useState("")
  const [feedback, setFeedback] = useState("")
  const change = (data: any) => run("team.update", { id: t.id, ...data })
  const people = Array.from(
    new Set([...players, ...team.people.map((p) => p.name), t.assignee].filter(Boolean)),
  )
  return (
    <Modal title={t.id + "   /   " + t.label} close={close}>
      <div className="rt-stack">
        <h2>{t.title}</h2>
        <p className="rt-body">{t.description || "No description yet."}</p>
        {t.challenge &&
          (t.verifiedBy ? (
            <div className="rt-verified">
              <CircleCheck size={16} />
              Verified by {t.verifiedBy}
              {t.status !== "Done" && (
                <button
                  onClick={async () => {
                    if (await change({ status: "Done" })) close()
                  }}
                >
                  Mark done
                </button>
              )}
            </div>
          ) : (
            <form
              className="rt-challenge"
              onSubmit={async (e) => {
                e.preventDefault()
                const answer = Number(new FormData(e.currentTarget).get("answer"))
                if (!(await run("team.verify", { id: t.id, answer })))
                  setFeedback("That value doesn’t match. Check the launch build and units.")
              }}
            >
              <div className="rt-hrow rt-wrap">
                <b>First assignment · {t.points * 4} XP</b>
                {go && (
                  <button
                    type="button"
                    className="rt-reference"
                    onClick={() => go(t.challenge?.includes("cents") ? "store" : "code")}
                  >
                    {t.challenge?.includes("cents") ? "Open storefront" : "Open GitHub"}{" "}
                    <ArrowUpRight size={14} />
                  </button>
                )}
              </div>
              <label>
                {t.challenge}
                <div className="rt-row">
                  <input
                    type="number"
                    required
                    name="answer"
                    min="0"
                    step="1"
                    placeholder="Enter your finding"
                  />
                  <button className="rt-primary">Verify</button>
                </div>
              </label>
              {feedback && (
                <span className="rt-late" role="alert">
                  {feedback}
                </span>
              )}
            </form>
          ))}
        <div className="rt-row rt-wrap rt-muted">
          <span>Opened by {t.creator}</span>
          <span>·</span>
          <span>{t.points} pts</span>
          <span>·</span>
          <span>Due {date(t.due)}</span>
          {t.incident && <b>{t.incident}</b>}
        </div>
        <div className="rt-pair">
          <label>
            Status
            <select value={t.status} onChange={(e) => change({ status: e.target.value })}>
              {team.lanes.map((l) => (
                <option key={l}>{l}</option>
              ))}
            </select>
          </label>
          <label>
            Priority
            <select value={t.priority} onChange={(e) => change({ priority: e.target.value })}>
              {["High", "Medium", "Low"].map((l) => (
                <option key={l}>{l}</option>
              ))}
            </select>
          </label>
        </div>
        <label>
          Assignee
          <select value={t.assignee} onChange={(e) => change({ assignee: e.target.value })}>
            <option value="">Unassigned</option>
            {people.map((v) => (
              <option value={v} key={v}>
                {v === user ? "Me · " + v : v}
              </option>
            ))}
          </select>
        </label>
        {t.assignee !== user && <button onClick={() => change({ assignee: user })}>Assign to me</button>}
        <div className="rt-divider">Activity</div>
        {!t.comments.length && <p className="rt-muted">Add a note or share evidence for review.</p>}
        {t.comments.map((c) => (
          <div className="rt-row rt-top" key={c.id}>
            <Avatar team={team} name={c.author} />
            <div className="rt-grow">
              <b>{c.author}</b> <small>{stamp(c.at, team.now)}</small>
              <p className="rt-body">{c.text}</p>
            </div>
          </div>
        ))}
        <form
          className="rt-row"
          onSubmit={async (e) => {
            e.preventDefault()
            if (await run("team.comment", { id: t.id, text })) setText("")
          }}
        >
          <input
            aria-label="Comment"
            placeholder="Write a comment…"
            value={text}
            maxLength={1500}
            onChange={(e) => setText(e.target.value)}
          />
          <button className="rt-primary" disabled={!text.trim()}>
            Post
          </button>
        </form>
      </div>
    </Modal>
  )
}
function Board(props: Props) {
  const { team, user, run } = props
  const [selected, setSelected] = useState(props.initialIssue || ""),
    [query, setQuery] = useState(""),
    [mine, setMine] = useState(false),
    [drop, setDrop] = useState("")
  const issue = team.tickets.find((t) => t.id === selected)
  const shown = team.tickets.filter(
    (t) =>
      (!mine || t.assignee === user) &&
      [t.title, t.id, t.assignee, t.label].join(" ").toLowerCase().includes(query.toLowerCase()),
  )
  return (
    <>
      <div className="rt-trello">
        <div className="rt-hrow rt-toolbar rt-wrap">
          <div>
            <div className="rt-row rt-wrap">
              <strong>Sprint {team.sprint.number}</strong>
              <span className="rt-muted">
                {team.stats.done}/{team.tickets.length} done · {team.sprint.end < team.now ? "Ended" : "Ends"}{" "}
                {date(team.sprint.end)}
              </span>
            </div>
            <p className="rt-goal">{team.sprint.goal}</p>
          </div>
          <div className="rt-row rt-wrap">
            <button onClick={() => setSelected("sprint")}>Plan sprint</button>
            <button className="rt-primary" onClick={() => setSelected("new")}>
              <Plus size={16} />
              New issue
            </button>
          </div>
        </div>
        <div className="rt-row rt-filters rt-wrap">
          <label className="rt-search">
            <Search size={15} />
            <input
              placeholder="Search issues"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Search issues"
            />
          </label>
          <button aria-pressed={mine} onClick={() => setMine(!mine)}>
            <UserRound size={14} />
            My issues · {team.stats.mine}
          </button>
        </div>
        <div className="rt-board">
          {team.lanes.map((lane, i) => {
            const cards = shown.filter((t) => t.status === lane)
            return (
              <div
                key={lane}
                className={"rt-lane " + (drop === lane ? "rt-drop" : "")}
                onDragOver={(e) => {
                  e.preventDefault()
                  setDrop(lane)
                }}
                onDragLeave={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget as Node)) setDrop("")
                }}
                onDrop={(e) => {
                  e.preventDefault()
                  setDrop("")
                  const id = e.dataTransfer.getData("text/plain")
                  if (team.tickets.some((t) => t.id === id)) void run("team.update", { id, status: lane })
                }}
              >
                <div className="rt-row rt-lanehead">
                  <i style={{ background: ["#94a1b7", "#5686e8", "#db933a", "#27a480"][i] }} />
                  {lane}
                  <span>{cards.length}</span>
                </div>
                {cards.map((t) => (
                  <button
                    key={t.id}
                    draggable
                    onDragStart={(e) => e.dataTransfer.setData("text/plain", t.id)}
                    onDragEnd={() => setDrop("")}
                    onClick={() => setSelected(t.id)}
                    className="rt-card"
                  >
                    <div className="rt-hrow">
                      <span className={"rt-label rt-" + t.label}>{t.label}</span>
                      <Flag
                        size={13}
                        aria-label={t.priority + " priority"}
                        color={
                          t.priority === "High" ? "#d24b45" : t.priority === "Medium" ? "#c58d32" : "#8e9bb4"
                        }
                        fill="currentColor"
                        style={{
                          color:
                            t.priority === "High"
                              ? "#d24b45"
                              : t.priority === "Medium"
                                ? "#c58d32"
                                : "#8e9bb4",
                        }}
                      />
                    </div>
                    {t.challenge && !t.verifiedBy && (
                      <span className="rt-quest">First assignment · {t.points * 4} XP</span>
                    )}
                    <b>{t.title}</b>
                    {t.due < team.now && t.status !== "Done" && (
                      <span className="rt-late">Overdue · {date(t.due)}</span>
                    )}
                    <div className="rt-hrow rt-cardfoot">
                      <span>{t.id}</span>
                      <div className="rt-row">
                        {!!t.comments.length && (
                          <>
                            <MessageSquare size={12} />
                            {t.comments.length}
                          </>
                        )}
                        <span className="rt-pts">{t.points}</span>
                        <Avatar name={t.assignee} team={team} />
                      </div>
                    </div>
                  </button>
                ))}
                {!cards.length && <span className="rt-empty">No issues</span>}
              </div>
            )
          })}
        </div>
      </div>
      {selected === "new" && <IssueForm {...props} close={() => setSelected("")} />}
      {issue && <IssueDetail {...props} t={issue} close={() => setSelected("")} />}
      {selected === "sprint" && (
        <Modal title={"Plan sprint " + (team.sprint.number + 1)} close={() => setSelected("")}>
          <form
            className="rt-stack"
            onSubmit={async (e) => {
              e.preventDefault()
              const data = new FormData(e.currentTarget)
              if (await run("team.sprint", { goal: data.get("goal"), days: Number(data.get("days")) }))
                setSelected("")
            }}
          >
            <p className="rt-muted">
              Start a new sprint now. All board issues retain their current status and owners.
            </p>
            <label>
              Goal
              <input required name="goal" placeholder="What should the team deliver?" maxLength={140} />
            </label>
            <label>
              Duration
              <select name="days" defaultValue="7">
                {[3, 7, 14].map((v) => (
                  <option key={v} value={v}>
                    {v} simulated days
                  </option>
                ))}
              </select>
            </label>
            <button className="rt-primary">Start sprint</button>
          </form>
        </Modal>
      )}
    </>
  )
}
function Chat(props: Props) {
  const { team, user, players, run } = props
  const [channel, setRoom] = useState(team.active || "engineering"),
    [draft, setDraft] = useState(""),
    [issue, setIssue] = useState(""),
    [handoff, setHandoff] = useState(false)
  const messages = team.messages.filter((m) => m.channel === channel)
  const direct = channel.startsWith("dm:") ? channel.slice(3) : ""
  const room = team.channels.find((c) => c.id === channel)
  const people = [
    ...players.filter((n) => n !== user).map((name) => ({ name, role: "Engineer" })),
    ...team.people,
  ]
  const list = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (list.current) list.current.scrollTop = list.current.scrollHeight
  }, [channel, messages.at(-1)?.id])
  useEffect(() => {
    if (!room && !direct) setRoom("engineering")
  }, [room, direct])
  const select = (id: string) => {
    setRoom(id)
    setDraft("")
    setHandoff(false)
  }
  return (
    <div className="rt-panel rt-chat">
      <div className="rt-side">
        <strong className="rt-workspace">{team.employer.name}</strong>
        <b>Channels</b>
        {team.channels.map((c) => (
          <button key={c.id} aria-pressed={channel === c.id} onClick={() => select(c.id)}>
            <Hash size={15} />
            {c.name}
            {c.closed ? <Check size={13} /> : team.active === c.id ? <i className="rt-dot" /> : null}
          </button>
        ))}
        <b>Direct messages</b>
        {people.map((p) => (
          <button key={p.name} aria-pressed={direct === p.name} onClick={() => select("dm:" + p.name)}>
            <Avatar team={team} name={p.name} />
            {p.name}
          </button>
        ))}
      </div>
      <section className="rt-conversation">
        <div className="rt-heading">
          <strong>{direct || "# " + room?.name}</strong>
          <p>{direct ? people.find((p) => p.name === direct)?.role : room?.topic}</p>
        </div>
        <div className="rt-history" ref={list}>
          {!messages.length && (
            <div className="rt-empty">Start a conversation with {direct || "the team"}.</div>
          )}
          {messages.map((m) => (
            <div key={m.id} className={"rt-message " + (m.handoff ? "rt-handoff" : "")}>
              <Avatar team={team} name={m.author} />
              <div className="rt-grow">
                <b>{m.author}</b> <small>{stamp(m.at, team.now)}</small>
                {m.handoff && <span className="rt-label rt-Feature">Handoff</span>}
                <p className="rt-body">
                  <LinkedText text={m.text} team={team} openIssue={props.openIssue} />
                </p>
              </div>
              <button
                className="rt-icon"
                title="Create issue from message"
                aria-label="Create issue from message"
                onClick={() => setIssue(m.text)}
              >
                <Ticket size={15} />
              </button>
            </div>
          ))}
          {team.typing.includes(channel) && <p className="rt-muted">Writing a reply…</p>}
        </div>
        <form
          className="rt-compose"
          onSubmit={async (e) => {
            e.preventDefault()
            if (await run(handoff ? "team.handoff" : "team.send", { channel, text: draft })) {
              setDraft("")
              setHandoff(false)
            }
          }}
        >
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            maxLength={1500}
            rows={2}
            placeholder={
              handoff
                ? "Impact, checks completed, next owner and next check…"
                : "Message " + (direct || "#" + room?.name) + "…"
            }
            aria-label="Message"
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault()
                if (draft.trim()) e.currentTarget.form?.requestSubmit()
              }
            }}
          />
          <div className="rt-hrow">
            {direct ? (
              <small>
                {team.people.some((p) => p.name === direct)
                  ? team.model
                    ? "Model-assisted replies"
                    : "Simulated coworker"
                  : "Private message"}
              </small>
            ) : (
              <button type="button" aria-pressed={handoff} onClick={() => setHandoff(!handoff)}>
                <Flag size={13} />
                Handoff
              </button>
            )}
            <button className="rt-primary" disabled={!draft.trim()}>
              <Send size={14} />
              Send
            </button>
          </div>
        </form>
      </section>
      {issue && <IssueForm {...props} initial={issue} close={() => setIssue("")} />}
    </div>
  )
}
function Inbox(props: Props) {
  const { team, run, user } = props
  const [selected, setSelected] = useState(team.inbox[0]?.id),
    [issue, setIssue] = useState("")
  const mail = team.inbox.find((m) => m.id === selected) || team.inbox[0]
  const open = (id: number) => {
    setSelected(id)
    void run("team.read", { id })
  }
  return (
    <div className="rt-panel rt-mail">
      <div className="rt-letters">
        <div className="rt-hrow">
          <b>{team.unread} unread</b>
          <button disabled={!team.unread} onClick={() => run("team.read", { all: true })}>
            <CheckCheck size={14} />
            Read all
          </button>
        </div>
        {team.inbox.map((m) => (
          <button
            key={m.id}
            className="rt-letter"
            aria-pressed={m.id === mail?.id}
            onClick={() => open(m.id)}
          >
            <span className="rt-hrow">
              <span className="rt-row">
                {!m.read && <i className="rt-dot" />}
                {m.author}
              </span>
              <small>{date(m.at)}</small>
            </span>
            <b>{m.subject}</b>
            <span className="rt-preview">{m.text}</span>
          </button>
        ))}
      </div>
      {mail ? (
        <div className="rt-reader">
          <h2>{mail.subject}</h2>
          <div className="rt-row">
            <Avatar name={mail.author} team={team} />
            <div className="rt-grow">
              <b>{mail.author}</b>
              <p className="rt-muted">To {mail.privateTo ? user : "Engineering"}</p>
            </div>
            <small>{stamp(mail.at, team.now)}</small>
          </div>
          <p className="rt-body">
            <LinkedText text={mail.text} team={team} openIssue={props.openIssue} />
          </p>
          <div className="rt-row rt-wrap">
            {!mail.read && (
              <button onClick={() => open(mail.id)}>
                <Mail size={15} />
                Mark as read
              </button>
            )}
            <button onClick={() => setIssue(mail.subject + "\n\n" + mail.text)}>
              <Ticket size={15} />
              Create issue
            </button>
          </div>
        </div>
      ) : (
        <div className="rt-empty">Your inbox is empty.</div>
      )}
      {issue && <IssueForm {...props} initial={issue} close={() => setIssue("")} />}
    </div>
  )
}
function Career({ team, user, run }: Props) {
  const { career: c, stats } = team
  const start = c.levels[c.level - 1].xp,
    progress = c.next ? Math.min(100, (100 * (c.xp - start)) / (c.next.xp - start)) : 100
  return (
    <div className="rt-career">
      <div
        className="rt-panel rt-profile"
        style={{ background: "linear-gradient(124deg," + team.employer.color + ",#293361)" }}
      >
        <div className="rt-company">{team.employer.name} · Engineering</div>
        <div className="rt-row">
          <Avatar team={team} name={user} />
          <div>
            <h2>{user}</h2>
            <p>
              {c.rank} · Level {c.level}
            </p>
          </div>
        </div>
        <div className="rt-hrow">
          <strong>{c.xp} XP</strong>
          <span>{c.next ? c.next.xp - c.xp + " XP to " + c.next.rank : "Highest rank earned"}</span>
        </div>
        <div className="rt-track">
          <i style={{ width: progress + "%" }} />
        </div>
        <div className="rt-numbers">
          {[
            [money(c.levels[c.level - 1].salary), "Annual salary"],
            [c.counts.delivery || 0, "Issues closed"],
            [c.counts.resolved || 0, "Recoveries"],
            [stats.morale + "%", "Team morale"],
          ].map(([n, l]) => (
            <div key={l}>
              <strong>{n}</strong>
              <small>{l}</small>
            </div>
          ))}
        </div>
      </div>
      <div className="rt-panel rt-ladder">
        <h3>Engineering ladder</h3>
        {c.levels.map((l, i) => (
          <div key={l.rank} className={"rt-row " + (i + 1 === c.level ? "rt-current" : "")}>
            {c.level > i ? <CircleCheck size={16} /> : <Circle size={16} />}
            <span className="rt-grow">{l.rank}</span>
            <small>{l.xp} XP</small>
          </div>
        ))}
      </div>
      <div className="rt-panel rt-recent">
        <h3>Recent contributions</h3>
        {c.history.length ? (
          c.history.map((item, i) => (
            <div className="rt-row" key={i}>
              <Clock3 size={15} />
              <div className="rt-grow">
                <p>{item.text}</p>
                <small>{stamp(item.at, team.now)}</small>
              </div>
              <b>+{item.xp} XP</b>
            </div>
          ))
        ) : (
          <p className="rt-muted">
            Close an issue, review a change or respond to an incident to earn your first XP.
          </p>
        )}
      </div>
      <div className="rt-panel rt-review">
        <h3>Performance review</h3>
        <div className="rt-row">
          <Avatar team={team} name="Sarah Park" />
          <b>Sarah Park</b>
        </div>
        <p className="rt-body">
          {c.review ||
            "Request a check-in for feedback on your delivery record and the next skill to practice."}
        </p>
        <button onClick={() => run("team.review", {})}>
          {c.review ? "Refresh feedback" : "Request check-in"}
          <ArrowUpRight size={15} />
        </button>
      </div>
    </div>
  )
}

export function TeamView({ state, act, tab, go }: any) {
  const [error, setError] = useState("")
  const [initialIssue, chooseIssue] = useState("")
  useEffect(() => {
    setError("")
    if (tab !== "board") chooseIssue("")
  }, [tab])
  const run = async (action: string, data: any) => {
    setError("")
    try {
      await act(action, data)
      return true
    } catch (e) {
      setError((e as Error).message)
      return false
    }
  }
  const props: Props = {
    team: state.team,
    user: state.user,
    players: state.players,
    run,
    go,
    initialIssue,
    openIssue: (id: string) => {
      chooseIssue(id)
      go?.("board")
    },
  }
  const [title, subtitle] = pageTitles[tab as keyof typeof pageTitles] || pageTitles.board
  return (
    <div className="rt-root" key={tab}>
      <div className="rt-title">
        {tab === "board" || tab === "chat" ? (
          <div className="rt-row rt-wrap">
            <ProductIcon slack={tab === "chat"} />
            <h1>{title}</h1>
            <span className="rt-simulated">Simulated</span>
            <span className="rt-worktitle">
              {props.team.employer.name} / {subtitle}
            </span>
          </div>
        ) : (
          <>
            <h1>{title}</h1>
            <p>
              {props.team.employer.name} · {subtitle}
            </p>
          </>
        )}
      </div>
      {error && (
        <div role="alert" className="rt-late">
          {error}
        </div>
      )}
      {tab === "board" ? (
        <Board {...props} />
      ) : tab === "chat" ? (
        <Chat {...props} />
      ) : tab === "inbox" ? (
        <Inbox {...props} />
      ) : (
        <Career {...props} />
      )}
    </div>
  )
}
