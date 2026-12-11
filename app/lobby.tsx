"use client"

import React, { useEffect, useRef, useState } from "react"
import dynamic from "next/dynamic"
import {
  ArrowRight,
  Check,
  ChevronDown,
  CircleCheck,
  Copy,
  Crown,
  DoorOpen,
  Globe2,
  Link2,
  LoaderCircle,
  Lock,
  LockOpen,
  Monitor,
  Network,
  PhoneCall,
  Play,
  RotateCw,
  TriangleAlert,
  Users,
  Wifi,
  WifiOff,
  Download,
} from "lucide-react"
import { rules, type Mode } from "../game"
import "./lobby.css"

const Office = dynamic<any>(() => import("../office").then((m) => m.Office), { ssr: false })
const tones = ["#e99a4b", "#77a2e4", "#eb7786", "#40b4a3", "#a997e9", "#e0bd55", "#7fcf81", "#64b5ca"]

// Match the shirt colors and angular silhouettes of the office figures.
function Badge({ seat }: { seat: number }) {
  const shirt = tones[seat % tones.length]
  const skin = ["#e8ac83", "#ab6f50", "#e8b79a", "#c68b62"][seat % 4]
  const hair = ["#304052", "#5a3833", "#432f28", "#2b3746"][seat % 4]
  return (
    <svg className="rm-face" viewBox="0 0 42 44" aria-hidden="true">
      <path fill={shirt} d="M1 44 4 34 15 29H27L38 34 41 44Z" />
      <path fill="#000" opacity=".16" d="m29 30 9 4 3 10H26Z" />
      <path fill="#fff8e4" d="m14 30 7 13 7-13-7-2Z" />
      <path fill={skin} d="M16 25h10v7l-5 4-5-4Z" />
      <path
        fill={hair}
        d={seat % 2 ? "M6 29V13L11 5 21 2l10 3 5 8v16l-13 3Z" : "M7 21 6 8 16 3 28 4 36 11 34 22Z"}
      />
      <path fill={skin} d="m9 14 7-6 15 3 2 10-3 7-9 4-9-4-3-7Z" />
      <path fill="#7f3929" opacity=".22" d="M28 11 33 14V21L30 28 21 32 27 26Z" />
      <path
        fill={hair}
        d={seat % 3 ? "M8 17 9 7 20 4l11 3 3 10-7-2-5-5-4 5Z" : "M8 17 8 8l14-5 9 5 3 9-6-4-10 2Z"}
      />
      <path d="M16 19v2m10-2v2" stroke="#1d2a38" strokeWidth="2.3" strokeLinecap="round" />
      <path d="M18 25q3 2 6 0" stroke="#874c41" fill="none" strokeWidth="1.3" strokeLinecap="round" />
      {seat % 3 === 0 && (
        <path d="M10 17h9v5h-8Zm9 1h4m0-1h9l-1 5h-8Z" stroke="#2d3949" fill="none" strokeWidth="1.15" />
      )}
    </svg>
  )
}

function copyLegacy(value: string, area: HTMLElement) {
  const previous = document.activeElement
  const input = document.createElement("textarea")
  input.value = value
  input.readOnly = true
  input.style.cssText =
    "position:fixed;inset:0 auto auto 0;width:1px;height:1px;opacity:0;pointer-events:none"
  area.appendChild(input)
  try {
    input.focus({ preventScroll: true })
    input.select()
    return document.execCommand("copy")
  } catch {
    return false
  } finally {
    input.remove()
    if (previous instanceof HTMLElement) previous.focus({ preventScroll: true })
  }
}

type Internet = {
  status: "off" | "connecting" | "online" | "error" | "reconnecting"
  code: string
  error: string
  enable: () => void
  disable: () => void
  remote: boolean
  supported: boolean
}
type CopyKind = "code" | "link" | "internet"
type RoomProps = {
  state: any
  act: any
  live: boolean
  notify?: (message: string) => void
  internet?: Internet
  compact?: boolean
}

function Room({ state: s, act, live, notify, internet, compact = false }: RoomProps) {
  const r = s.room
  const [busy, working] = useState("")
  const [error, fail] = useState("")
  const [confirmLan, confirm] = useState(false)
  const [confirmInternet, askInternet] = useState(false)
  const [copied, mark] = useState("")
  const [manual, showManual] = useState<{ type: CopyKind; value: string } | null>(null)
  const container = useRef<HTMLDivElement>(null)
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const locked = useRef(false)
  useEffect(
    () => () => {
      if (copyTimer.current) clearTimeout(copyTimer.current)
    },
    [],
  )
  useEffect(() => {
    showManual(null)
    mark("")
    confirm(false)
    askInternet(false)
  }, [r?.origin, r?.code, r?.lanEnabled, internet?.status, internet?.code])
  if (!r) return null
  const remote = !!(internet?.remote || r.remote)
  const code = remote ? "" : String(r.code).replace(/[\s-]/g, "")
  const internetCode = remote ? "" : (internet?.code || "").replace(/[\s-]/g, "")
  const link = r.origin + "/#room=" + code
  const ready = r.ready.includes(s.user)
  const people: string[] = s.players
  const online = new Set<string>(s.online)
  const slots = Math.max(0, r.capacity - people.length)
  const canManage = !!s.host && !remote
  const hostInternet = canManage && !!internet && internet.status !== "off"
  const sharing = hostInternet && internet?.status === "online" && internetCode.length === 16
  const failed = internet?.status === "error"
  const reconnecting = internet?.status === "reconnecting"
  const connected = live && (!remote || !(reconnecting || failed || internet?.status === "connecting"))
  const local = r.localOnly && !r.lanEnabled
  const mode = rules[s.game.mode as Mode]?.name || s.game.mode
  const full = people.length >= r.capacity
  const connection =
    remote && failed
      ? "Connection lost"
      : !connected
        ? "Reconnecting…"
        : remote || sharing
          ? "Internet"
          : hostInternet
            ? failed
              ? "Internet unavailable"
              : reconnecting
                ? "Reconnecting…"
                : "Going online…"
            : r.lanEnabled
              ? "Local network"
              : local
                ? "This computer"
                : "Connected"

  async function copy(type: CopyKind) {
    const value = type === "internet" ? internetCode : type === "code" ? code : link
    let success = false
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(value)
        success = true
      }
    } catch {
      /* Plain HTTP and restricted browsers can block the Clipboard API. */
    }
    if (!success && container.current) success = copyLegacy(value, container.current)
    if (!success) {
      showManual({ type, value })
      mark("")
      return
    }
    showManual(null)
    mark(type)
    notify?.(
      type === "internet"
        ? "Internet code copied"
        : type === "code"
          ? "Room code copied"
          : "Room link copied",
    )
    if (copyTimer.current) clearTimeout(copyTimer.current)
    copyTimer.current = setTimeout(() => mark(""), 2100)
  }
  const manualCopy = (onlineCode: boolean) =>
    manual &&
    (manual.type === "internet") === onlineCode && (
      <label className="rm-manual">
        Select and copy manually
        <input
          readOnly
          autoFocus
          onFocus={(e) => e.currentTarget.select()}
          onClick={(e) => e.currentTarget.select()}
          value={manual.value}
        />
      </label>
    )
  async function run(type: string, body: any = {}) {
    if (locked.current) return
    locked.current = true
    working(type)
    fail("")
    try {
      await act(type, body)
      if (type === "room.rotate") {
        localStorage.removeItem("on-call:private-host:" + r.id)
        if (sharing) internet?.enable()
        notify?.("Room codes replaced. Share the new code privately.")
      }
      if (type === "room.leave") {
        window.location.assign(location.protocol === "file:" ? location.pathname + "?menu=1" : "/?menu=1")
        return
      }
      if (type === "room.lan") confirm(false)
    } catch (e: any) {
      fail(e?.message || "The room didn’t update. Try again.")
    } finally {
      locked.current = false
      working("")
    }
  }
  const controls = (
    <div className="rm-controls">
      {canManage && (
        <button className="rm-lock" onClick={() => run("room.lock", { locked: !r.locked })} disabled={!!busy}>
          {r.locked ? <LockOpen /> : <Lock />}
          {r.locked ? "Unlock room" : "Lock room"}
        </button>
      )}
      {canManage && (
        <button
          disabled={!!busy}
          onClick={() =>
            window.confirm(
              "Replace both room codes? Internet guests will disconnect and need the new code.",
            ) && run("room.rotate")
          }
        >
          Rotate codes
        </button>
      )}
      <button className="rm-leave" onClick={() => run("room.leave")} disabled={!!busy}>
        <DoorOpen />
        {busy === "room.leave" ? "Leaving…" : "Leave room"}
      </button>
    </div>
  )
  const roster = (
    <section className="rm-roster" aria-label="Players">
      <div className="rm-heading">
        <h3>
          <Users size={18} />
          Team
        </h3>
        <span>
          {people.length} / {r.capacity} seats
        </span>
      </div>
      <ul>
        {people.map((name, i) => {
          const host = name === r.host
          const here = connected && online.has(name)
          const checked = r.ready.includes(name)
          const status = !connected
            ? "Connecting"
            : !here
              ? "Offline"
              : r.started
                ? "Online"
                : host
                  ? "Host"
                  : checked
                    ? "Ready"
                    : "Waiting"
          return (
            <li key={name}>
              <div className="rm-avatar" style={{ backgroundColor: tones[i % tones.length] + "33" }}>
                <Badge seat={i} />
                <i className={here ? "rm-online" : ""} />
              </div>
              <div className="rm-name">
                <strong>{name}</strong>
                {name === s.user && <small>you</small>}
                {canManage && !host && (
                  <span className="rm-moderate">
                    {["Kick", "Ban"].map((a) => (
                      <button
                        key={a}
                        disabled={!!busy}
                        onClick={() =>
                          window.confirm(
                            a +
                              " " +
                              name +
                              "? " +
                              (a === "Ban"
                                ? "This blocks their current identity and locks the room."
                                : "They can rejoin an unlocked room."),
                          ) && run("room." + a.toLowerCase(), { name })
                        }
                      >
                        {a}
                      </button>
                    ))}
                  </span>
                )}
              </div>
              <span
                className={
                  "rm-presence " +
                  (!here ? "rm-off" : host ? "rm-host" : checked || r.started ? "rm-ready" : "")
                }
              >
                {host ? (
                  <Crown size={14} />
                ) : here && (checked || r.started) ? (
                  <CircleCheck size={14} />
                ) : null}
                {host && status !== "Host" ? "Host · " : ""}
                {status}
              </span>
            </li>
          )
        })}
      </ul>
      <div className="rm-vacant">
        <div aria-hidden="true" className="rm-seats">
          {Array.from({ length: r.capacity }, (_, i) => (
            <i key={i} className={i < people.length ? "rm-filled" : ""} />
          ))}
        </div>
        <span>
          {r.locked
            ? "Closed to new players"
            : full
              ? "All seats filled"
              : slots + " open " + (slots === 1 ? "seat" : "seats")}
        </span>
      </div>
    </section>
  )
  const admission = (
    <span className={"rm-status" + (r.locked ? " rm-closed" : "")}>
      {r.locked ? <Lock size={12} /> : <LockOpen size={12} />}
      {r.locked ? "Locked" : full ? "Full" : "Open"}
    </span>
  )
  const hold = r.locked
    ? "Invitations are on hold. Unlocking lets new players join again."
    : full
      ? "A player must leave before a new teammate can join."
      : ""
  const localInvite = (
    <div className="rm-local">
      <div className="rm-heading">
        <h3>{hostInternet || confirmInternet ? "Local room code" : "Room code"}</h3>
        {!hostInternet && admission}
      </div>
      <div className="rm-code" aria-label={"Room code " + code}>
        <span>{code.slice(0, 4)}</span>
        <b>–</b>
        <span>{code.slice(4)}</span>
      </div>
      <div className="rm-copy">
        <button onClick={() => copy("code")} aria-label={hostInternet ? "Copy local code" : "Copy code"}>
          {copied === "code" ? <Check /> : <Copy />}
          {copied === "code" ? "Copied" : "Copy code"}
        </button>
        <button onClick={() => copy("link")} aria-label={hostInternet ? "Copy local link" : "Copy link"}>
          {copied === "link" ? <Check /> : <Link2 />}
          {copied === "link" ? "Copied" : "Copy link"}
        </button>
      </div>
      {manualCopy(false)}
      <p>
        {hold ||
          "Share privately. Friends can open the link or enter this code in Join room on the same server."}
      </p>
      <div className={"rm-network" + (r.lanEnabled ? " rm-warning" : "")}>
        {r.lanEnabled ? <TriangleAlert /> : local ? <Monitor /> : <Globe2 />}
        <div>
          <strong>
            {r.lanEnabled ? "Local network · unencrypted" : local ? "Same computer only" : "Game server"}
          </strong>
          <p>
            {r.lanEnabled
              ? "Keep this on a trusted private network. Traffic and session cookies travel over plain HTTP."
              : local
                ? "Open the link in another browser profile on this computer. It won’t work on another device."
                : r.origin}
          </p>
          {r.lanEnabled && <code>{r.origin}</code>}
          {canManage && (r.lanAvailable || r.lanEnabled) && !confirmLan && (
            <button
              className="rm-network-action"
              disabled={!!busy}
              onClick={() => {
                askInternet(false)
                if (r.lanEnabled) void run("room.lan", { enabled: false })
                else confirm(true)
              }}
            >
              <Network />
              {r.lanEnabled ? "Turn off LAN" : "Enable LAN play"}
            </button>
          )}
        </div>
      </div>
      {canManage && r.lanAvailable && !r.lanEnabled && confirmLan && (
        <div className="rm-consent" role="group" aria-label="Confirm LAN sharing">
          <strong>Allow devices on your network?</strong>
          <p>
            This opens the game server to other devices. HTTP is unencrypted. Someone on the network could
            read or change traffic, including room codes, messages and session cookies. Only enable this on a
            trusted private network. Avoid public Wi-Fi.
          </p>
          <div>
            <button onClick={() => confirm(false)} disabled={!!busy}>
              Cancel
            </button>
            <button
              className="rm-confirm"
              onClick={() => run("room.lan", { enabled: true })}
              disabled={!!busy}
            >
              Enable LAN
            </button>
          </div>
        </div>
      )}
    </div>
  )
  const internetSetup =
    canManage &&
    internet &&
    !hostInternet &&
    (confirmInternet ? (
      <div className="rm-consent rm-internet-consent" role="group" aria-label="Confirm internet play">
        <strong>Invite friends over the internet?</strong>
        <p>
          Friends can use <b>Join room</b> in their game or open the guest website. Keep this host tab open
          while you play.
        </p>
        <p>
          An encrypted relay keeps player IP addresses hidden from other players. Share the code privately
          with people you trust.
        </p>
        <div>
          <button onClick={() => askInternet(false)}>Cancel</button>
          <button
            className="rm-confirm"
            disabled={!live || !!busy}
            onClick={() => {
              askInternet(false)
              internet.enable()
            }}
          >
            <Globe2 /> Go online
          </button>
        </div>
      </div>
    ) : (
      <div className="rm-online-setup">
        {internet.supported ? (
          <>
            <button
              className="rm-enable"
              disabled={!live || !!busy}
              onClick={() => {
                confirm(false)
                askInternet(true)
              }}
            >
              <Globe2 /> Enable internet play
            </button>
            <p>Get a 16-character code for friends on other networks. They can join from a browser.</p>
          </>
        ) : (
          <p>Internet hosting is unavailable here. You can still share this room on the same game server.</p>
        )}
      </div>
    ))
  const internetInvite = hostInternet && internet && (
    <div className="rm-online-invite">
      <div className="rm-heading">
        <h3>
          <Globe2 size={18} />
          {sharing ? "Internet code" : "Internet play"}
        </h3>
        {admission}
      </div>
      {sharing ? (
        <>
          <div
            className="rm-code rm-internet-code"
            data-internet-code={internetCode}
            aria-label={"Internet code " + internetCode}
          >
            {internetCode.match(/.{4}/g)?.join(" ")}
          </div>
          <button className="rm-copy-net" onClick={() => copy("internet")} aria-label="Copy code">
            {copied === "internet" ? <Check /> : <Copy />}
            {copied === "internet" ? "Copied" : "Copy code"}
          </button>
          {manualCopy(true)}
          <p>
            {hold || (
              <>
                Share this code privately and send friends the{" "}
                <a
                  href="https://join-on-call-tmd6e.silveryshrew.chatgpt.site"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  guest website
                </a>
                .
              </>
            )}
          </p>
          <a className="rm-guest-file" href="/Join-On-Call.html" download="Join On Call.html">
            <Download size={16} /> Download guest file
          </a>
          <p className="rm-keep-open">
            <Monitor size={16} />
            Keep this host tab open while friends play.
          </p>
        </>
      ) : failed ? (
        <div className="rm-net-status rm-net-failed" role="alert">
          <TriangleAlert size={19} />
          <div>
            <strong>Couldn’t get online</strong>
            <p>
              {internet.error || "Check your connection and try again. The local room is still available."}
            </p>
          </div>
        </div>
      ) : (
        <div className="rm-net-status" role="status">
          <LoaderCircle size={19} className="rm-spinner" />
          <div>
            <strong>{reconnecting ? "Reconnecting to internet play…" : "Creating an internet code…"}</strong>
            <p>Keep this tab open. You can use your local room in the meantime.</p>
          </div>
        </div>
      )}
      <div className="rm-internet-actions">
        {failed && (
          <button className="rm-retry" disabled={!live || !!busy} onClick={() => internet.enable()}>
            <RotateCw />
            Retry
          </button>
        )}
        <button className="rm-stop" onClick={() => internet.disable()}>
          Stop internet play
        </button>
      </div>
      {sharing && <p className="rm-disconnect">Stopping disconnects internet guests.</p>}
    </div>
  )
  const invite = remote ? (
    <section className="rm-invite rm-remote" aria-label="Internet connection">
      <div className="rm-heading">
        <h3>
          <Globe2 size={18} />
          Internet play
        </h3>
        {admission}
      </div>
      <div className={"rm-net-status" + (failed ? " rm-net-failed" : "")} role="status">
        {connected ? (
          <Wifi size={19} />
        ) : failed ? (
          <WifiOff size={19} />
        ) : (
          <LoaderCircle size={19} className="rm-spinner" />
        )}
        <div>
          <strong>
            {connected
              ? "Connected to " + r.host
              : failed
                ? "Connection lost"
                : "Reconnecting to " + r.host + "…"}
          </strong>
          <p>
            {connected
              ? "Your host manages invitations. Keep this tab open to stay in the room."
              : internet?.error || "Keep this tab open while we reconnect to the host."}
          </p>
        </div>
      </div>
    </section>
  ) : (
    <section className="rm-invite" aria-label="Room invitations">
      {internetSetup}
      {internetInvite}
      {hostInternet ? (
        <details className="rm-local-details">
          <summary>
            <Network size={16} />
            {r.lanEnabled ? "Local code · LAN on" : "Local code & LAN"}
            <ChevronDown size={15} />
          </summary>
          {localInvite}
        </details>
      ) : (
        localInvite
      )}
      {hostInternet && r.lanEnabled && (
        <p className="rm-lan-reminder">LAN is also on. Local traffic uses unencrypted HTTP.</p>
      )}
    </section>
  )
  const action =
    !r.started &&
    (canManage ? (
      <button className="rm-primary" onClick={() => run("room.start")} disabled={!!busy}>
        <Play fill="currentColor" />
        {busy === "room.start" ? "Starting…" : "Start shift"}
        <ArrowRight />
      </button>
    ) : (
      <button
        className={"rm-primary" + (ready ? " rm-checked" : "")}
        onClick={() => run("room.ready", { ready: !ready })}
        disabled={!!busy}
        aria-pressed={ready}
      >
        <Check />
        {ready ? "Not ready" : "Ready"}
      </button>
    ))

  return (
    <div ref={container} className={"rm-room " + (compact ? "rm-compact" : "rm-full")}>
      <div className="rm-titleline">
        {!compact && (
          <span className="rm-wordmark">
            <PhoneCall size={15} />
            <b>ON CALL</b>
            <i>/</i> MULTIPLAYER
          </span>
        )}
        {compact && <strong>{r.name}</strong>}
        <span className={"rm-connection" + (!connected || (hostInternet && !sharing) ? " rm-offline" : "")}>
          {!connected ? <WifiOff /> : remote || hostInternet ? <Globe2 /> : local ? <Monitor /> : <Wifi />}
          {connection}
        </span>
      </div>
      {!compact && (
        <div className="rm-title">
          <div className="rm-kicker">
            <span />
            Shift lobby
          </div>
          <h1>{r.name}</h1>
          <p>
            {s.company.name} <b>·</b> {mode} <b>·</b> Hosted by {r.host}
          </p>
        </div>
      )}
      <div className="rm-paper">
        <div className="rm-columns">
          {invite}
          {roster}
        </div>
        {error && (
          <p className="rm-error" role="alert">
            {error}
          </p>
        )}
        <div className="rm-footer">
          <div className="rm-foot-actions">
            {controls}
            {action}
          </div>
          <p className="rm-note">
            {canManage
              ? (r.started ? "" : "Start anytime. Guests can join mid-shift while the room is open. ") +
                (hostInternet
                  ? "Leaving disconnects internet guests and saves your room. "
                  : "Leaving saves your room. ") +
                "It pauses when empty and you can resume later."
              : (r.started
                  ? ""
                  : ready
                    ? "You’re ready. Waiting for " + r.host + " to start the shift. "
                    : "Ready up so " + r.host + " knows you’re here. ") + "Leaving frees your seat."}
          </p>
        </div>
      </div>
    </div>
  )
}

export function RoomLobby({ state: s, act, live, notify, internet }: RoomProps) {
  return (
    <main className="rm-lobby" aria-label="Multiplayer lobby">
      <div aria-hidden="true" className="rm-office">
        <Office preview state={s} go={() => {}} open={() => {}} move={() => {}} />
      </div>
      <Room state={s} act={act} live={live} notify={notify} internet={internet} />
    </main>
  )
}

export function RoomPanel({ state: s, act, live, notify, internet }: RoomProps) {
  return <Room state={s} act={act} live={live} notify={notify} internet={internet} compact />
}
