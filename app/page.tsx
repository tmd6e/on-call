"use client"
import React, { useEffect, useState, useRef } from "react"
import dynamic from "next/dynamic"
import {
  MessageSquare,
  X,
  Pause,
  Check,
  ChevronRight,
  UserRoundPlus,
  GraduationCap,
  Monitor,
  DoorOpen,
} from "lucide-react"
import { Workstation, appsFor, apps } from "./computer"
import { TitleScreen, PlayOffice, Goals, chime } from "./menu"
import { RoomLobby, RoomPanel } from "./lobby"
import { hostInternet, offline, stopSharing, wasHosting, type HostState } from "./internet-host"
import { playOnline, returnToJoin, type Connection } from "./internet-guest"
import { supported } from "./internet-wire"
import { InternetStatus } from "./internet-status"
import { Sandbox } from "./sandbox"
import { Internship, GuideStrip, Mentor } from "./intern"
import { TeamView } from "../team-ui"
import { BusinessView } from "../business-ui"
import { RepoView } from "../repo-ui"
import { Dashboard, IncidentDesk, Pager, Modal, Avatar, Button, Field, display } from "./panels"

const Studio = dynamic<any>(() => import("./ide").then((m) => m.Studio), {
  ssr: false,
  loading: () => (
    <div
      style={{
        background: "#11151e",
        color: "#bbc7dc",
        height: "100%",
        display: "grid",
        placeItems: "center",
      }}
    >
      Opening Studio…
    </div>
  ),
})
function roomQuery() {
  const id = new URLSearchParams(location.search).get("room")
  return id === null ? "" : "?room=" + encodeURIComponent(id)
}
async function api(path: string, body?: any) {
  const res = await fetch(
    "/api/" + path + (path === "state" || path === "action" ? roomQuery() : ""),
    body
      ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }
      : { cache: "no-store" },
  )
  const value = await res.json()
  if (!res.ok)
    throw Object.assign(new Error(value.error || "Sign in to join the team."), value, { status: res.status })
  return value
}
export default function Home() {
  const [s, set] = useState<any>(),
    [tab, select] = useState("office"),
    [live, connect] = useState(false),
    [login, ask] = useState<any>(),
    [entry, setEntry] = useState(""),
    [roomCode, setRoomCode] = useState(""),
    [screen, setScreen] = useState("desktop"),
    [lastApp, remember] = useState(""),
    [code, enter] = useState(""),
    [modal, open] = useState(""),
    [toast, say] = useState(""),
    [invite, link] = useState(""),
    [query, find] = useState(""),
    [busy, working] = useState(false)
  const handoff = useRef<any>(null)
  const guest = useRef<ReturnType<typeof playOnline> | null>(null)
  const [remote, setRemote] = useState<Connection>()
  const [sharing, setSharing] = useState<HostState>(offline)
  const hostSession = useRef<null | (() => void)>(null)
  const hostRoom = s?.host && s.room && !s.room.remote ? s.room.id : ""
  function enable() {
    if (!hostRoom || !supported()) return
    hostSession.current?.()
    hostSession.current = hostInternet(hostRoom, setSharing)
  }
  function disable() {
    if (hostRoom) stopSharing(hostRoom)
    hostSession.current?.()
    hostSession.current = null
    setSharing(offline)
  }
  useEffect(() => {
    if (!hostRoom) return
    if (wasHosting(hostRoom)) enable()
    function cleanup() {
      hostSession.current?.()
      hostSession.current = null
    }
    window.addEventListener("pagehide", cleanup)
    return () => {
      window.removeEventListener("pagehide", cleanup)
      cleanup()
    }
  }, [hostRoom])
  const internet = { ...sharing, enable, disable, remote: !!remote, supported: supported() }
  const wsRef = useRef<WebSocket | null>(null),
    lastPing = useRef(""),
    outcome = useRef(""),
    done = useRef(0)
  const move = (d: any) => {
    if (guest.current) return guest.current.move(d)
    if (wsRef.current?.readyState === 1) wsRef.current.send(JSON.stringify(d))
  }
  const timer = useRef<any>(null),
    previous = useRef("")
  const notify = (msg: string) => {
    say(msg)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => say(""), 4000)
  }
  function route(id: string) {
    if (document.pointerLockElement) document.exitPointerLock()
    if (id === "office") {
      const focused = document.activeElement
      if (focused instanceof HTMLElement && focused.closest(".crt-view")) focused.blur()
    } else {
      setScreen(id)
      if (id !== "desktop") remember(id)
    }
    select(id)
  }
  function go(id: string) {
    if (s?.journal && id === "career") id = "internship"
    route(id)
    if (location.hash !== "#" + id) location.hash = id
    if (id === "desktop" || id === "office") chime()
    open("")
  }
  useEffect(() => {
    let stopped = false,
      socket: WebSocket | undefined,
      retry: any
    function change() {
      const id = location.hash.slice(1)
      if (id.startsWith("room=")) {
        const code = new URLSearchParams(id).get("room") || ""
        if (roomQuery() || guest.current) {
          location.replace(location.pathname + "?join=1#room=" + encodeURIComponent(code))
          return
        }
        setRoomCode(code)
        setEntry("joinRoom")
        open("title")
        history.replaceState(null, "", location.pathname)
        return
      }
      if (id === "office" || id === "desktop" || apps.some(([key]) => key === id)) route(id)
      else if (!id) route("office")
    }
    function keys(e: KeyboardEvent) {
      if (e.defaultPrevented || e.isComposing) return
      if (e.key === "Escape" && !e.repeat && document.querySelector(".crt-interview")) {
        e.preventDefault()
        document.querySelector<HTMLButtonElement>(".crt-interview [data-return-office]")?.click()
        return
      }
      const computer = document.querySelector(".crt-view.crt-on:not(.crt-interview)")
      const office = document.querySelector(".officewrap:not([inert])")
      if (!computer && !office) return
      if (e.key === "Escape" && !e.repeat) {
        if (document.querySelector(".veil")) {
          open("")
          return
        }
        if (
          !computer ||
          [
            ...computer.querySelectorAll("dialog[open], [role=dialog], .cm-tooltip-autocomplete, .cm-search"),
          ].some((el) => el.getClientRects().length)
        )
          return
        e.preventDefault()
        go("office")
        return
      }
      if (
        e.code === "KeyQ" &&
        !e.repeat &&
        !e.ctrlKey &&
        !e.altKey &&
        !e.metaKey &&
        !["INPUT", "TEXTAREA", "SELECT"].includes((e.target as HTMLElement)?.tagName) &&
        office &&
        !(e.target as HTMLElement)?.isContentEditable
      )
        open((v) => (v === "ping" ? "" : v || "ping"))
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault()
        if (office) go("desktop")
        find("")
        open("search")
      }
    }
    function update(next: any) {
      const inc = next.incidents[0]
      const current = inc?.id || "none"
      if (previous.current && previous.current !== current && inc?.phase === "triggered") {
        notify(inc.id + " · " + inc.title)
        chime("page")
      }
      if (previous.current && next.callout && lastPing.current !== next.callout.id) {
        notify(next.callout.user + " · " + next.callout.text)
        chime()
      }
      lastPing.current = next.callout?.id
      if (previous.current && next.game.done.length > done.current) {
        notify((next.journal ? "Lesson complete · " : "Objective complete · ") + next.score + " pts")
        chime("win")
      }
      if (next.game.outcome && !outcome.current && previous.current && !next.journal) open("goals")
      done.current = next.game.done.length
      outcome.current = next.game.outcome
      previous.current = current
      set(next)
    }
    async function boot() {
      try {
        const online = new URLSearchParams(location.search).get("online")
        if (online !== null) {
          guest.current = playOnline(
            online,
            (data) => {
              if (stopped) return
              if (data.movement) set((old: any) => (old ? { ...old, positions: data.movement } : old))
              else update(data)
            },
            (status) => {
              if (stopped) return
              setRemote(status)
              connect(status.step === "live")
              if (status.step !== "live" && document.pointerLockElement) document.exitPointerLock()
            },
          )
          return
        }
        if (process.env.NEXT_PUBLIC_GUEST_ONLY === "yes" || location.protocol === "file:") {
          setEntry("joinRoom")
          ask({ standalone: true, login: true, guestOnly: true })
          return
        }
        const params = new URLSearchParams(location.hash.slice(1))
        const key = params.get("invite")
        if (key) {
          enter(key)
          history.replaceState(null, "", location.pathname)
        }
        const state = await api("state")
        if (stopped) return
        if (state.login) {
          if (state.roomMissing) setEntry("joinRoom")
          ask(state)
          return
        }
        if (stopped) return
        ask(null)
        update(state)
        socket = new WebSocket(
          (location.protocol === "https:" ? "wss://" : "ws://") + location.host + "/live" + roomQuery(),
        )
        wsRef.current = socket
        socket.onmessage = (e) => {
          if (!stopped) {
            connect(true)
            const data = JSON.parse(e.data)
            if (data.movement) {
              set((old: any) => (old ? { ...old, positions: data.movement } : old))
            } else update(data)
          }
        }
        socket.onclose = () => {
          connect(false)
          if (!stopped) retry = setTimeout(boot, 2200)
        }
      } catch (e: any) {
        if (!stopped) {
          notify(e.message)
          retry = setTimeout(boot, 3300)
        }
      }
    }
    const params = new URLSearchParams(location.search)
    if (
      !roomQuery() &&
      !params.has("online") &&
      (params.has("menu") || params.has("host") || params.has("join") || params.has("sandbox"))
    ) {
      setEntry(
        params.has("host")
          ? "hostRoom"
          : params.has("join")
            ? "joinRoom"
            : params.has("sandbox")
              ? "sandbox"
              : "",
      )
      open("title")
      history.replaceState(null, "", location.pathname + location.hash)
    }
    change()
    void boot()
    const pageHide = () => guest.current?.dispose()
    const pageShow = (e: PageTransitionEvent) => {
      if (e.persisted) location.reload()
    }
    window.addEventListener("pagehide", pageHide)
    window.addEventListener("pageshow", pageShow)
    window.addEventListener("hashchange", change)
    window.addEventListener("keydown", keys)
    return () => {
      stopped = true
      guest.current?.dispose()
      guest.current = null
      window.removeEventListener("pagehide", pageHide)
      window.removeEventListener("pageshow", pageShow)
      socket?.close()
      clearTimeout(retry)
      window.removeEventListener("hashchange", change)
      window.removeEventListener("keydown", keys)
    }
  }, [])
  async function act(type: string, body: any = {}) {
    try {
      const result = guest.current
        ? await guest.current.action(type, body)
        : await api("action", { type, body })
      if (type === "room.leave" && hostRoom) disable()
      if (result?.message && type !== "repo.check") notify(result.message)
      return result
    } catch (e: any) {
      notify(e.message)
      throw e
    }
  }
  const button = async (fn: () => Promise<any>, done = "") => {
    if (busy) return
    working(true)
    try {
      await fn()
      if (done) notify(done)
    } catch {
    } finally {
      working(false)
    }
  }
  useEffect(() => {
    document.querySelector(".os-scroll")?.scrollTo(0, 0)
  }, [lastApp])
  const snack = toast && (
    <div role="status" className="toast">
      {toast}
      <button aria-label="Dismiss" onClick={() => say("")}>
        <X size={15} />
      </button>
    </div>
  )
  const firstWeek =
    !s?.room && (modal === "firstWeek" || (tab === "internship" && !s?.journal && (login?.first || s?.host)))
  if (remote && remote.step !== "live")
    return <InternetStatus status={remote} retry={() => guest.current?.retry()} back={returnToJoin} />
  if (!s && !login) return <div className="splash">Starting On Call…{snack}</div>
  if (!login && s?.room && !s.room.started)
    return (
      <>
        <RoomLobby state={s} act={act} live={live} notify={notify} internet={internet} />
        {snack}
      </>
    )
  if (login || modal === "title" || firstWeek)
    return (
      <>
        <TitleScreen
          key={entry + roomCode}
          entry={entry}
          initialRoomCode={roomCode}
          login={login}
          current={login ? null : s}
          api={api}
          invite={code}
          firstWeek={firstWeek}
          back={() => {
            setEntry("")
            setRoomCode("")
            go("office")
          }}
          office={() => {
            setEntry("")
            setRoomCode("")
            go("office")
          }}
          notify={notify}
        />
        {snack}
      </>
    )
  const sandbox = s.game.mode === "sandbox"
  const inc = s.incidents.find((i: any) => !i.end)
  const counts: any = {
    incidents: inc ? 1 : 0,
    inbox: s.team.unread,
    code: s.repo.prs.filter((p: any) => p.status === "open").length,
  }
  const computer = tab !== "office"
  const desktop = screen === "desktop"
  const app = desktop ? lastApp : screen
  const props = {
    state: s,
    handoff,
    act,
    tab: app,
    go,
    open: (key: string) => {
      if (s.journal && key === "goals") return go("internship")
      if (key === "search") find("")
      open(key)
    },
    notify,
  }
  const matches = [
    ["desktop", "Desktop", Monitor, "", "See all the apps on your computer."],
    ["office", "Return to office", DoorOpen, "", "Step away and walk around."],
    ...appsFor(!!s.journal),
  ].filter((t) => (t[1] + " " + (t[4] || "")).toLowerCase().includes(query.trim().toLowerCase()))
  const overlay = (
    <>
      {modal && (
        <Modal
          close={() => open("")}
          title={
            (
              {
                ping: "Call out to the office",
                mentor: "Meet your mentor",
                goals: sandbox ? "Sandbox" : "Performance review",
                game: "Game menu",
                drill: "Start an incident drill",
                players: s.room ? "Room and players" : "Multiplayer",
                settings: "Simulation settings",
                clock: "Simulation clock",
                search: "Jump to",
                help: "Your first shift",
              } as any
            )[modal]
          }
        >
          {modal === "ping" && (
            <>
              <p>Send a quick message to everyone in the office and post it in Slack.</p>
              {[
                "I’ve got the incident.",
                "Can someone check the logs?",
                "Hold deployments!",
                "Rolling back now.",
                "Works on my machine.",
                "This meeting could have been a pull request.",
              ].map((text) => (
                <button
                  key={text}
                  className="choice"
                  onClick={() =>
                    button(async () => {
                      await act("ping", { text })
                      open("")
                    })
                  }
                >
                  <span>{text}</span>
                  <MessageSquare size={16} />
                </button>
              ))}
            </>
          )}
          {modal === "mentor" && s.journal && <Mentor {...props} />}
          {modal === "goals" && (sandbox ? <Sandbox {...props} /> : <Goals {...props} />)}
          {modal === "game" && (
            <>
              {s.host && !s.journal && !s.room && (
                <button className="choice" onClick={() => open("firstWeek")}>
                  <GraduationCap size={18} />
                  <span>
                    <b>Start a guided internship</b>
                    <small>Five workdays with Nina in a new save.</small>
                  </span>
                  <ChevronRight size={16} />
                </button>
              )}
              <p>
                {s.company.name} · Seed {s.company.seed} · {s.speed ? s.speed + "× speed" : "Paused"} ·
                Autosave on
              </p>
              {[
                ["office", "Return to office"],
                [
                  "goals",
                  sandbox ? "Sandbox controls" : s.journal ? "Your first week" : "Objectives and performance",
                ],
                ["clock", "Simulation clock"],
                ["players", s.room ? "Room and players" : "Multiplayer"],
                [s.journal ? "mentor" : "settings", s.journal ? "Talk to Nina" : "Simulation settings"],
                [s.journal ? "weekGuide" : "help", "How to play"],
                [
                  "title",
                  remote
                    ? "Return to Join room · keep my seat"
                    : s.room
                      ? "Title screen · keep my seat"
                      : "Title screen and saved games",
                ],
              ].map(([key, label]) => (
                <button
                  key={key}
                  className="choice"
                  onClick={() =>
                    key === "title" && s.room
                      ? remote
                        ? returnToJoin()
                        : (disable(), location.assign("/?menu=1"))
                      : key === "office"
                        ? go(key)
                        : props.open(key === "weekGuide" ? "mentor" : key)
                  }
                >
                  <span>{label}</span>
                  <ChevronRight size={16} />
                </button>
              ))}
              <p>The simulation keeps running while menus are open. Pause the clock to take a break.</p>
            </>
          )}
          {modal === "drill" && (
            <>
              <p>
                Start a failure inside {s.company.name}. Everyone shares the consequences.
                {sandbox ? " Phone alerts are off in Sandbox." : " Enabled phone alerts will fire."}
              </p>
              {[
                {
                  id: "surprise",
                  title: "Surprise me",
                  description: "Investigate a failure without knowing its cause.",
                },
                ...s.business.scenarios,
              ].map((x: any) => (
                <button
                  className="choice"
                  disabled={busy}
                  key={x.id}
                  onClick={() =>
                    button(async () => {
                      await act("drill", { id: x.id })
                      go("incidents")
                    })
                  }
                >
                  <span>
                    <b>{x.title}</b>
                    <small>{x.description}</small>
                  </span>
                  <ChevronRight size={17} />
                </button>
              ))}
            </>
          )}
          {modal === "players" && s.room && (
            <RoomPanel state={s} act={act} live={live} notify={notify} internet={internet} />
          )}
          {modal === "players" && !s.room && (
            <>
              {[
                ["hostRoom", "Host room", "Create a separate company and invite up to seven teammates."],
                ["joinRoom", "Join room", "Enter a room code or paste an invite link."],
                ["rooms", "Your rooms", "Return to a room saved in this browser."],
              ].map(([key, label, detail]) => (
                <button
                  key={key}
                  className="choice"
                  onClick={() => {
                    setEntry(key)
                    open("title")
                  }}
                >
                  <span>
                    <b>{label}</b>
                    <small>{detail}</small>
                  </span>
                  <ChevronRight size={16} />
                </button>
              ))}
              <p>{s.players.length} of 8 seats filled · One shared production environment</p>
              {s.players.map((x: string) => (
                <div key={x} className="personrow">
                  <Avatar name={x} />
                  <b>
                    {x}
                    {x === s.user ? " (you)" : ""}
                  </b>
                  <small>
                    {x === s.onCall ? "Primary · " : ""}
                    {s.online.includes(x) ? "Online" : "Offline"}
                  </small>
                </div>
              ))}
              {s.host && s.players.length < 8 && (
                <>
                  <p>
                    Each invite works once for 30 minutes. Remote players need a reachable server address.
                  </p>
                  {invite && (
                    <Field label="Invite link">
                      <input readOnly value={invite} onFocus={(e) => e.target.select()} />
                    </Field>
                  )}
                  <Button
                    primary
                    onClick={() =>
                      button(async () => {
                        const r = await act("invite")
                        const url = location.origin + "/#invite=" + r.code
                        link(url)
                        try {
                          await navigator.clipboard.writeText(url)
                          notify("Invite copied")
                        } catch {}
                      })
                    }
                  >
                    <UserRoundPlus size={16} />
                    Create invite
                  </Button>
                  {["localhost", "127.0.0.1"].includes(location.hostname) && (
                    <p>
                      This server is local. To invite friends on other computers, follow the multiplayer setup
                      in the README.
                    </p>
                  )}
                </>
              )}
            </>
          )}
          {modal === "clock" && (
            <>
              <p>
                {new Date(s.now).toLocaleString()} · Shared by the whole team. Alerts follow simulated time.
              </p>
              {[
                [0, "Pause", "Stop traffic and freeze incident timers."],
                [1, "Real time", "One simulated second per second."],
                [4, "Accelerated", "Finish a workday in two hours."],
                [12, "Career mode", "A simulated hour every five minutes."],
              ].map(([v, label, desc]) => (
                <button
                  key={v}
                  disabled={!s.host}
                  className="choice"
                  onClick={() =>
                    button(async () => {
                      await act("clock", { speed: v })
                      open("")
                    })
                  }
                >
                  <b>{v ? v + "×" : <Pause size={15} />}</b>
                  <span>
                    <b>{label}</b>
                    <small>{desc}</small>
                  </span>
                  {s.speed === v && <Check size={18} />}
                </button>
              ))}
              {!s.host && <p>Only the host can change the clock.</p>}
            </>
          )}
          {modal === "settings" && (
            <>
              <p>These options affect everyone at {s.company.name}.</p>
              {(
                [
                  [
                    "random",
                    "Surprise incidents",
                    "Inject a random production fault on the shift schedule and then every 2–6 simulated hours.",
                  ],
                  [
                    "autopilot",
                    "Coworker deployments",
                    "Allow Alex and Nina to merge and deploy their own changes. They can break checkout.",
                  ],
                  ["freeze", "Release freeze", "Prevent new deployments while keeping rollbacks available."],
                ] as const
              )
                .filter(([k]) => !sandbox || k === "freeze")
                .map(([k, l, d]) => (
                  <label key={k} className="choice">
                    <span>
                      <b>{l}</b>
                      <small>{d}</small>
                    </span>
                    <input
                      type="checkbox"
                      checked={s[k]}
                      disabled={k !== "freeze" && !s.host}
                      onChange={(e) =>
                        void act(k === "freeze" ? "freeze" : "automation", {
                          enabled: e.target.checked,
                          random: s.random,
                          autopilot: s.autopilot,
                          [k]: e.target.checked,
                        }).catch(() => {})
                      }
                    />
                  </label>
                ))}
              {s.host && (
                <Button
                  onClick={() =>
                    button(async () => {
                      await act("coworker")
                      go("code")
                    })
                  }
                >
                  Request a coworker PR
                </Button>
              )}{" "}
              {!sandbox && !remote && <Button onClick={() => go("pager")}>Phone alerts</Button>}
            </>
          )}
          {modal === "search" && (
            <>
              <input
                className="searchbar"
                placeholder="Find a workspace tool…"
                autoFocus
                aria-label="Find a workspace tool"
                onKeyDown={(e) => {
                  if (e.key === "Enter" && matches.length && !e.nativeEvent.isComposing)
                    go(String(matches[0][0]))
                }}
                value={query}
                onChange={(e) => find(e.target.value)}
              />
              {!matches.length && <p>No matches. Try “ticket”, “order” or “code”.</p>}
              {matches.map(([id, l, I, , description]: any) => (
                <button className="choice" aria-label={l} onClick={() => go(id)} key={id}>
                  <I size={17} />
                  <span>
                    <b>{l}</b>
                    <small>{description}</small>
                  </span>
                  <ChevronRight size={15} />
                </button>
              ))}
            </>
          )}
          {modal === "help" && (
            <>
              <p>
                Move the mouse to look around. Hold Alt to use the cursor. On a touchscreen, drag on the right
                to look.
              </p>
              <p>
                Use Desktop to switch apps. Press Esc or choose Back to office to stand up. Your work stays on
                the computer while you walk around.
              </p>
              {[
                [
                  "store",
                  "1. Make a test sale",
                  "Pick an item in Storefront and place an order. No real money changes hands.",
                ],
                [
                  "board",
                  "2. Pick up a ticket",
                  "Choose a card in Backlog, assign it to yourself, and move it into progress.",
                ],
                [
                  "code",
                  "3. Ship a change",
                  "Edit checkout rules, run CI, ask for a review, merge and deploy.",
                ],
                [
                  "pager",
                  "4. Set up your phone (optional)",
                  "Subscribe to a private random topic and send a test page.",
                ],
                [
                  "incidents",
                  "5. Take command",
                  "Start a drill, acknowledge it, use Service logs or SQL to repair it, and verify recovery.",
                ],
                ["incidents", "6. Learn from the incident", "File a retrospective and track your progress."],
              ]
                .filter(([id]) => !(sandbox || remote) || id !== "pager")
                .map(([id, l, d]) => (
                  <button key={id} className="choice" onClick={() => go(id)}>
                    <span>
                      <b>{l}</b>
                      <small>{d}</small>
                    </span>
                    <ChevronRight size={17} />
                  </button>
                ))}
            </>
          )}
        </Modal>
      )}
      {snack}
    </>
  )
  function officeAction(id: string) {
    go(id === "overview" ? screen : id)
  }
  return (
    <div className="shell">
      <PlayOffice
        {...props}
        go={officeAction}
        move={move}
        blocked={!!modal || computer}
        computer={computer}
      />
      <Workstation
        {...props}
        active={computer}
        desktop={desktop}
        counts={counts}
        live={live}
        overlay={computer ? overlay : null}
      >
        {app === "ide" ? (
          <Studio key={s.ide?.workspace} {...props} />
        ) : app ? (
          <div className="os-scroll" data-app={app}>
            <main className="canvas">
              {s.journal && app !== "internship" && <GuideStrip key={app} {...props} />}
              {app === "internship" && s.journal ? (
                <Internship {...props} />
              ) : app === "overview" || app === "internship" ? (
                <Dashboard {...props} />
              ) : app === "incidents" ? (
                <IncidentDesk {...props} />
              ) : app === "pager" ? (
                remote ? (
                  <section className="panel">
                    <h2>In-game alerts</h2>
                    <p>
                      Internet guests get incident alerts in the office and on the computer. Personal phone
                      settings stay on the host’s machine.
                    </p>
                    <Button onClick={() => go("incidents")}>Open Incidents</Button>
                  </section>
                ) : sandbox ? (
                  <section className="panel">
                    <h2>Sandbox alerts</h2>
                    <p>Outages stay in the game. No notifications go to real phones.</p>
                    <Button onClick={() => open("goals")}>Open Sandbox</Button>
                  </section>
                ) : (
                  <Pager {...props} />
                )
              ) : ["code", "deploys"].includes(app) ? (
                <RepoView {...props} />
              ) : ["store", "logs", "sql"].includes(app) ? (
                <BusinessView {...props} />
              ) : (
                <TeamView {...props} />
              )}
            </main>
          </div>
        ) : null}
      </Workstation>
      {!computer && overlay}
    </div>
  )
}
