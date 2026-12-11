"use client"
import React, { useState } from "react"
import {
  Activity,
  ArrowRight,
  ArrowLeft,
  BellRing,
  BriefcaseBusiness,
  ChevronDown,
  CircleHelp,
  ClipboardCheck,
  CodeXml,
  Columns3,
  Database,
  DoorOpen,
  GitBranch,
  GraduationCap,
  Inbox,
  LayoutDashboard,
  ListChecks,
  MessageSquare,
  Minus,
  Monitor,
  PhoneCall,
  Rocket,
  Search,
  Settings2,
  Store,
  TriangleAlert,
  Users,
} from "lucide-react"
import { missions } from "../game"
import { formatTime } from "./panels"
import { course } from "./intern"
import "./computer.css"

export const apps = [
  ["store", "Storefront", Store, "#ec8d3c", "Place a test order and view the receipt."],
  ["board", "Trello", Columns3, "#368bea", "Pick up a ticket or follow a task."],
  ["chat", "Slack", MessageSquare, "#985fc6", "Ask a teammate for help."],
  ["inbox", "Inbox", Inbox, "#4588bc", "Read mail from customers and coworkers."],
  ["code", "GitHub", GitBranch, "#343e52", "Review and merge a code change."],
  ["ide", "Studio IDE", CodeXml, "#1e9c88", "Write code and get help from Patch."],
  ["overview", "Overview", LayoutDashboard, "#398997", "Check sales and service health."],
  ["incidents", "Incidents", TriangleAlert, "#d55956", "Respond to a page or start a drill."],
  ["deploys", "Deployments", Rocket, "#8466cf", "Release a change or roll it back."],
  ["pager", "On call", PhoneCall, "#22886d", "Set up your phone and on-call rotation."],
  ["logs", "Service logs", Activity, "#337cb4", "Trace a request and read error messages."],
  ["sql", "SQL console", Database, "#ad6e47", "Look up an order in the database."],
  ["career", "My career", BriefcaseBusiness, "#4978aa", "Check your feedback and progress."],
  ["internship", "Internship", GraduationCap, "#51856b", "Follow your first week with Nina."],
] as const
export const appsFor = (intern: boolean) => apps.filter(([id]) => id !== (intern ? "career" : "internship"))
type App = (typeof apps)[number]

export function MonitorFrame({
  children,
  active,
  exit,
  label = "Back to office",
  mode = "office",
  name = "Work OS",
}: any) {
  return (
    <div
      className={"crt-view" + (active ? " crt-on" : "") + (mode === "interview" ? " crt-interview" : "")}
      inert={!active}
      aria-hidden={!active}
    >
      <div className="crt-case">
        <div className="crt-plane" data-screen-plane="" aria-hidden="true" />
        <div className="crt-screen" data-computer-glass="" aria-label={name} role="region">
          {children}
        </div>
        <div className="crt-chin">
          <div className="crt-maker" aria-hidden="true">
            <span className="crt-ribbon" />
            <b>RELAY</b>
            <span>CT–90</span>
          </div>
          <div className="crt-vents" aria-hidden="true" />
          <div className="crt-sticker" aria-hidden="true">
            <span />
            IT • 0817
          </div>
          <div className="crt-light" aria-hidden="true">
            <i />
            POWER
          </div>
          <button
            data-return-office=""
            className="crt-leave"
            aria-label={label}
            title={label + " (Esc)"}
            onClick={exit}
          >
            {mode === "office" ? <DoorOpen size={18} strokeWidth={2.35} /> : <ArrowLeft size={18} />}
            <span>{label}</span>
            <kbd>Esc</kbd>
          </button>
        </div>
      </div>
    </div>
  )
}

function AppIcon({ app, count = 0 }: { app: App; count?: number }) {
  const [id, , Icon, tone] = app
  return (
    <span className={"os-icon os-icon-" + id} style={{ "--app-tone": tone } as React.CSSProperties}>
      {id === "board" ? (
        <span className="os-trello" />
      ) : id === "chat" ? (
        <span className="os-slack">
          <i />
          <i />
          <i />
          <i />
        </span>
      ) : (
        <Icon strokeWidth={2.15} />
      )}
      {count > 0 && <em>{count > 99 ? "99+" : count}</em>}
    </span>
  )
}

function Assignment({ state: s, go, open }: any) {
  const [small, minimize] = useState(false)
  const incident = s.incidents.find((i: any) => !i.end)
  const j = s.journal
  const lesson = j ? course(j).find((x) => x.id === j.focus) : null
  const next = missions.find((x) => !s.game.done.includes(x.id))
  const story: any = {
    order: [
      "Make your first sale",
      "Pick an item and place a test order. You’ll see how your company makes money.",
      "Open Storefront",
    ],
    ticket: [
      "Pick up a ticket",
      "Choose a card in Backlog. Assign it to yourself and move it into progress.",
      "Open Trello",
    ],
    release: [
      "Ship a small change",
      "Open checkout.ts in Studio. Ask Patch to explain one line before you change it.",
      "Open Studio",
    ],
    rescue: [
      "Practice a page",
      "Try an incident drill when you’re ready. Your team and any connected phones will get a page.",
      "Open Incidents",
    ],
    report: [
      "Write a handoff",
      "Review the last incident and create a ticket to help prevent a repeat.",
      "Open Incidents",
    ],
  }
  const [title, detail, cta] = incident
    ? [
        incident.ack ? "Restore service" : "Answer your page",
        incident.title,
        incident.ack ? "View response" : "Open Incidents",
      ]
    : s.game.mode === "sandbox"
      ? [
          "Try an experiment",
          "Edit the code, run an outage or restore working defaults at any time.",
          "Open Sandbox",
        ]
      : j
        ? [
            j.finished ? "Week complete" : lesson?.title || "Meet Nina",
            j.finished
              ? "Your mentor has feedback on your first week."
              : j.evidence[j.focus]
                ? "Practice complete. Check your understanding in the guide."
                : j.done.length === 0
                  ? "Nina left you a small checkout task. Open your guide and start with the Trello card."
                  : lesson?.do,
            j.finished ? "View feedback" : "Open my guide",
          ]
        : !next || s.game.outcome
          ? ["Shift report", "See how the team did and review your objectives.", "View report"]
          : story[next.id]
  const target = incident
    ? "incidents"
    : s.game.mode === "sandbox"
      ? ""
      : j
        ? "internship"
        : s.game.outcome || !next
          ? ""
          : next.id === "release"
            ? "ide"
            : next.tab
  return (
    <section
      className={"os-note" + (small ? " folded" : "") + (incident ? " urgent" : "")}
      aria-label="Suggested next step"
    >
      <header>
        {incident ? <BellRing size={15} /> : j ? <GraduationCap size={17} /> : <ListChecks size={17} />}
        {incident
          ? "ON CALL"
          : j
            ? "NINA  /  DAY " + j.day
            : !s.game.done.length
              ? "START HERE"
              : "NEXT OBJECTIVE"}
        <button
          onClick={() => minimize(!small)}
          title={small ? "Show next step" : "Minimize next step"}
          aria-label={small ? "Show next step" : "Minimize next step"}
        >
          {small ? <ChevronDown size={16} /> : <Minus size={16} />}
        </button>
      </header>
      {!small && (
        <div>
          <h2>{title}</h2>
          <p>{detail}</p>
          <button onClick={() => (target ? go(target) : open("goals"))}>
            {cta}
            <ArrowRight size={16} strokeWidth={2.4} />
          </button>
        </div>
      )}
    </section>
  )
}
function Desktop({ state: s, go, open, counts, items }: any) {
  return (
    <main className="os-desktop" aria-label="Work desktop">
      <div className="os-welcome">
        <span>{s.company.name}</span>
        <small>
          {s.user} · {s.journal ? "Engineering intern" : s.team.career.rank}
        </small>
      </div>
      <Assignment {...{ state: s, go, open }} />
      <div className="os-icons">
        {items.map((app: App) => (
          <button key={app[0]} onClick={() => go(app[0])} title={app[4]} aria-label={app[1]}>
            <AppIcon app={app} count={counts[app[0]]} />
            <span className="os-caption">{app[1]}</span>
          </button>
        ))}
      </div>
    </main>
  )
}

export function Workstation({
  state: s,
  go,
  open,
  counts,
  live,
  desktop,
  active,
  tab,
  children,
  overlay,
}: any) {
  const items = appsFor(!!s.journal)
  const current = items.find(([id]) => id === tab)
  const pins = ["chat", "board", "code", "ide"]
  const inc = s.incidents.find((i: any) => !i.end)
  const openDesktop = () => go("desktop")
  const launch = () => (desktop ? open("search") : openDesktop())
  return (
    <MonitorFrame active={active} exit={() => go("office")} name="Office computer">
      <div className="os-area">
        {!live && <div className="banner">Reconnecting to the simulation…</div>}
        {!desktop && inc && tab !== "incidents" && (
          <button className="banner warn" onClick={() => go("incidents")}>
            <TriangleAlert size={16} />
            <span>
              {inc.severity} · {inc.title}
            </span>
            <b>{inc.ack ? "View response" : "Acknowledge"} →</b>
          </button>
        )}
        {desktop && <Desktop {...{ state: s, go, open, counts, items }} />}
        <div className={"os-window" + (tab === "ide" ? " os-studio" : "")} hidden={desktop} inert={desktop}>
          {children}
        </div>
      </div>
      <nav className="os-dock" aria-label="Computer taskbar">
        <button
          className="os-start"
          onClick={launch}
          aria-label={desktop ? "All apps" : "Desktop"}
          title={desktop ? "All apps (Ctrl+K)" : "Show desktop"}
        >
          {desktop ? (
            <span className="os-squares">
              <i />
              <i />
              <i />
              <i />
            </span>
          ) : (
            <Monitor size={17} />
          )}
          <span>{desktop ? "Apps" : "Desktop"}</span>
        </button>
        <button
          className="os-search"
          aria-label="Search workspace"
          title="Find an app (Ctrl+K)"
          onClick={() => open("search")}
        >
          <Search size={17} />
        </button>
        <span className="os-rule" />
        {pins.map((id) => {
          const app = items.find(([key]) => key === id)!
          return (
            <button
              key={id}
              className={"os-pin" + (!desktop && tab === id ? " selected" : "")}
              aria-label={"Switch to " + app[1]}
              title={app[1]}
              onClick={() => go(id)}
            >
              <AppIcon app={app} count={counts[id]} />
            </button>
          )
        })}
        {current && (
          <button
            className="os-running"
            aria-label={"Resume " + current[1]}
            title={desktop ? "Resume " + current[1] : "Minimize to desktop"}
            onClick={() => (desktop ? go(tab) : openDesktop())}
          >
            <AppIcon app={current} />
            <span>{current[1]}</span>
            {desktop ? null : <Minus size={13} />}
          </button>
        )}
        <span className="os-fill" />
        <button
          className="os-goal"
          title={
            s.journal ? "First-week guide" : s.game.mode === "sandbox" ? "Sandbox controls" : "Objectives"
          }
          onClick={() => open("goals")}
        >
          {s.journal ? <GraduationCap size={16} /> : <ClipboardCheck size={15} />}
          <span>{s.journal ? "Guide" : s.game.mode === "sandbox" ? "Sandbox" : s.score + " pts"}</span>
        </button>
        <button className="os-team" title="Team and invitations" onClick={() => open("players")}>
          <Users size={15} />
          {s.online.length}
        </button>
        <button
          className="os-how"
          title="How to play"
          aria-label="How to play"
          onClick={() => open(s.journal ? "mentor" : "help")}
        >
          <CircleHelp size={16} />
        </button>
        <span className="os-rule" />
        <button className="os-clock" title="Simulation clock" onClick={() => open("clock")}>
          <i className={"dot" + (live ? "" : " offline")} />
          <span>{formatTime(s.now)}</span>
          <b>{s.speed ? s.speed + "×" : "Paused"}</b>
        </button>
        <button aria-label="Game menu" title="Game menu" onClick={() => open("game")}>
          <Settings2 size={17} />
        </button>
      </nav>
      {overlay}
    </MonitorFrame>
  )
}
