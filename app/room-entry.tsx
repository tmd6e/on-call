"use client"

import React, { useId, useState } from "react"
import { ArrowLeft, ArrowRight, Building2, Check, Dices, ExternalLink, Network, Users } from "lucide-react"
import { generateCompany } from "../company"
import { rules, type Mode } from "../game"
import { joinInternet } from "./internet-guest"
import { validCode } from "./internet-wire"
import "./room-entry.css"

type RoomEntryProps = {
  kind: "host" | "join"
  current?: { user?: string } | null
  login?: { standalone?: boolean }
  api: (route: string, body: object) => Promise<{ id: string }>
  notify?: (text: string) => void
  back: () => void
  initialCode?: string
}

type Invite = { code: string; server?: string; error?: string }
const invalidLink = "Paste a valid room invitation or enter the code."
const invalidCode = "Enter a 16-character internet code or an 8-character local code."

function parseInvite(raw: string): Invite {
  let value = raw.trim()
  let server: string | undefined
  if (value.startsWith("#") || value.includes(":")) {
    try {
      if ((!value.startsWith("#") && !/^https?:\/\//i.test(value)) || /[\\\x00-\x1f]/.test(value))
        return { code: "", error: invalidLink }
      const url = new URL(value, location.origin)
      if (!["http:", "https:"].includes(url.protocol) || url.username || url.password)
        return { code: "", error: invalidLink }
      const codes = new URLSearchParams(url.hash.slice(1)).getAll("room")
      if (codes.length !== 1) return { code: "", error: invalidLink }
      value = codes[0]
      // Keep only the canonical host. No supplied path, query, user info or
      // additional fragment parameters reach the link or our API client.
      if (url.origin !== location.origin) server = url.origin
    } catch {
      return { code: "", error: invalidLink }
    }
  }
  const code = value.replace(/[\s–—-]/g, "").toUpperCase()
  if (validCode(code)) return { code }
  if (!/^[A-Z0-9]{8}$/.test(code)) return { code: "", error: invalidCode }
  return { code, server }
}

const roll = () => crypto.getRandomValues(new Uint32Array(1))[0]
const modes = Object.keys(rules) as Mode[]

export function RoomEntry({ kind, current, login, api, back, initialCode }: RoomEntryProps) {
  const host = kind === "host"
  const standalone = !!login?.standalone
  const prefix = useId()
  const [name, setName] = useState(current?.user || "")
  const [seed, setSeed] = useState(roll)
  const [mode, setMode] = useState<Mode>("career")
  const [customRoom, setCustomRoom] = useState<string | null>(null)
  const [raw, setRaw] = useState(initialCode || "")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const company = generateCompany(seed)
  const roomName = customRoom ?? company.name + " HQ"
  const invite = host ? { code: "" } : parseInvite(raw)
  const external = invite.server
  const title = host ? "Host a room" : "Join a room"

  function reroll() {
    let next = roll()
    // Different seeds can generate the same company name.
    for (let i = 0; i < 8 && generateCompany(next).name === company.name; i++) next = roll()
    setSeed(next)
    setError("")
  }

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (busy || external) return
    if (!host && invite.error) return setError(invite.error)
    if (standalone && invite.code.length !== 16)
      return setError("Ask the host to enable internet play and share their 16-character code.")
    if (host && (!roomName.trim() || roomName.trim().length > 40 || /[\x00-\x1f\x7f-\x9f]/.test(roomName)))
      return setError("Choose a room name between 1 and 40 characters.")
    const player = name.trim()
    if (!/^[\p{L}\p{N} ._-]{1,28}$/u.test(player))
      return setError(
        "Use 1–28 letters, numbers, spaces, periods, underscores or hyphens for your player name.",
      )
    setBusy(true)
    setError("")
    try {
      if (!host && validCode(invite.code)) return joinInternet(invite.code, player)
      const result = host
        ? await api("rooms/create", { roomName: roomName.trim(), name: player, mode, seed })
        : await api("rooms/join", { name: player, code: invite.code })
      if (!result?.id || typeof result.id !== "string") throw Error("The server did not return a room ID.")
      location.assign("/?room=" + encodeURIComponent(result.id) + "#office")
    } catch (e) {
      setBusy(false)
      setError(e instanceof Error ? e.message : "Couldn’t open the room. Check the server and try again.")
    }
  }

  return (
    <form
      className="paper room-entry"
      aria-label={title}
      aria-busy={busy}
      onSubmit={submit}
      onInput={() => setError("")}
      noValidate
      autoComplete="off"
    >
      <div className="sheethead">
        {!standalone && (
          <button type="button" onClick={back} disabled={busy}>
            <ArrowLeft size={19} /> Back
          </button>
        )}
        <span>
          <Network size={15} aria-hidden /> MULTIPLAYER
        </span>
      </div>
      <h2>{title}</h2>
      <p className="room-lead">
        {host
          ? "Start a shift for up to 8 players. Enable internet play in the lobby to invite friends on other networks."
          : standalone
            ? "Ask your host to enable internet play, then enter the four groups of letters and numbers they share with you."
            : "Use the 16-character internet code to play from anywhere. On the same server, use an 8-character code or paste a link."}
      </p>
      {host ? (
        <div className="room-company">
          <div className="room-logo" style={{ background: company.color }}>
            <Building2 size={23} />
          </div>
          <div aria-live="polite">
            <strong>{company.name}</strong>
            <small>{company.sector}</small>
          </div>
          <button className="dice" type="button" onClick={reroll} disabled={busy}>
            <Dices size={17} /> Reroll
          </button>
        </div>
      ) : (
        <div className="room-code">
          <label htmlFor={prefix + "-code"}>Room code</label>
          <input
            id={prefix + "-code"}
            value={raw}
            disabled={busy}
            spellCheck={false}
            required
            autoCapitalize="characters"
            autoCorrect="off"
            placeholder="ABCD-EFGH-JKLM-NPQR"
            className={raw.includes(":") || raw.startsWith("#") ? "room-url" : ""}
            onChange={(e) => setRaw(e.target.value)}
            onBlur={() => {
              if (invite.code && !external) setRaw(invite.code)
            }}
          />
        </div>
      )}
      {external ? (
        <div className="room-external" role="status">
          <strong>This invite is for another server.</strong>
          <p>
            Check the address with your host before continuing. You’ll enter your player name on that server.
          </p>
          <a
            href={external + "/#room=" + invite.code}
            target="_blank"
            rel="noopener noreferrer"
            referrerPolicy="no-referrer"
          >
            <span>Open {external}</span>
            <ExternalLink size={16} />
          </a>
        </div>
      ) : (
        <>
          <div className={"room-fields" + (host ? " room-fields-pair" : "")}>
            {host && (
              <div>
                <label htmlFor={prefix + "-room"}>Room name</label>
                <input
                  id={prefix + "-room"}
                  value={roomName}
                  required
                  disabled={busy}
                  maxLength={40}
                  onChange={(e) => setCustomRoom(e.target.value)}
                  placeholder="Night shift"
                />
              </div>
            )}
            <div>
              <label htmlFor={prefix + "-name"}>Player name</label>
              <input
                id={prefix + "-name"}
                value={name}
                required
                disabled={busy}
                maxLength={28}
                onChange={(e) => setName(e.target.value)}
                placeholder="Sam Rivera"
              />
            </div>
          </div>
          {host ? (
            <fieldset className="room-options" disabled={busy}>
              <legend>Game mode</legend>
              <div>
                {modes.map((key) => (
                  <label key={key}>
                    <input
                      type="radio"
                      name={prefix + "-mode"}
                      value={key}
                      checked={mode === key}
                      onChange={() => {
                        setMode(key)
                        setError("")
                      }}
                    />
                    <span>
                      {rules[key].name}
                      {mode === key && <Check size={15} strokeWidth={2.7} aria-hidden />}
                    </span>
                  </label>
                ))}
              </div>
              <p aria-live="polite">{rules[mode].blurb}</p>
            </fieldset>
          ) : standalone || invite.code.length === 16 ? (
            <p className="room-privacy">
              Only join people you trust. PeerJS introduces your browsers. Players may see each other’s IP
              address. The host needs to stay online.
            </p>
          ) : (
            <details className="room-rejoin">
              <summary>Returning to a room?</summary>
              <p>
                Use the same browser and open Your rooms or revisit the room URL. Disconnecting keeps your
                seat, even when the host locks the room.
              </p>
              <p>
                Leave room releases a guest seat. To come back, use a valid code while the room is unlocked.
              </p>
            </details>
          )}
          {error && (
            <p className="room-error" role="alert">
              {error}
            </p>
          )}
          <button className="startbtn" type="submit" disabled={busy}>
            <Users size={19} aria-hidden />
            {busy ? (host ? "Creating room…" : "Joining room…") : host ? "Create room" : "Join room"}
            <ArrowRight size={18} aria-hidden />
          </button>
        </>
      )}
      <p className="room-note">
        {standalone ? "On Call · Internet guest" : "Your solo save stays separate."}
      </p>
    </form>
  )
}
