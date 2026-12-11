import React, { useState, useEffect } from "react"
import dynamic from "next/dynamic"
import {
  MessageSquare,
  ArrowRight,
  Dices,
  FolderOpen,
  Gamepad2,
  Users,
  BriefcaseBusiness,
  FileBadge,
  GraduationCap,
  ArrowLeft,
  UserRound,
  PhoneCall,
  Volume2,
  VolumeX,
  Monitor,
  ClipboardList,
  Building2,
  Check,
  Network,
  FlaskConical,
  DoorOpen,
  Timer,
  Pause,
  Play,
  Settings2,
  LogOut,
  CheckCircle2,
  ChevronRight,
} from "lucide-react"
import { generateCompany } from "../company"
import { rules, missions, type Mode } from "../game"
import { Interview } from "./interview"
import { MonitorFrame } from "./computer"
import { RoomEntry } from "./room-entry"
import "./menu.css"
const Office = dynamic<any>(() => import("../office").then((m) => m.Office), { ssr: false })
const roll = () => crypto.getRandomValues(new Uint32Array(1))[0]
export function chime(type = "key") {
  if (typeof window === "undefined" || localStorage.getItem("silent") === "1" || !window.AudioContext) return
  try {
    const ctx = new AudioContext()
    const notes = type === "page" ? [620, 480, 620, 480] : type === "win" ? [392, 523, 659, 784] : [360, 520]
    notes.forEach((v, i) => {
      const osc = ctx.createOscillator(),
        gain = ctx.createGain()
      osc.type = "triangle"
      osc.frequency.value = v
      osc.connect(gain)
      gain.connect(ctx.destination)
      const start = ctx.currentTime + i * (type === "key" ? 0.055 : 0.13)
      gain.gain.setValueAtTime(0.09, start)
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.21)
      osc.start(start)
      osc.stop(start + 0.23)
    })
    setTimeout(() => void ctx.close(), 1400)
  } catch {}
}
function Sound() {
  const [silent, set] = useState(() => localStorage.getItem("silent") === "1")
  return (
    <button
      title={silent ? "Turn sound on" : "Mute game"}
      aria-label="Toggle game sound"
      className="sfx"
      onClick={() => {
        localStorage.setItem("silent", silent ? "0" : "1")
        set(!silent)
        chime()
      }}
    >
      {silent ? <VolumeX /> : <Volume2 />}
    </button>
  )
}
export function TitleScreen({
  login,
  api,
  current,
  back,
  office,
  invite,
  notify,
  firstWeek = false,
  entry,
  initialRoomCode,
}: any) {
  const available = !!current?.host || !!login?.first
  const firstPage =
    entry === "sandbox"
      ? available
        ? "offer"
        : "home"
      : login?.guestOnly && entry === "hostRoom"
        ? "joinRoom"
        : entry
  const [page, show] = useState(invite ? "join" : firstWeek ? "offer" : firstPage || "home"),
    [seed, reroll] = useState(roll),
    [name, player] = useState(current?.user || ""),
    [key, code] = useState(invite || ""),
    [mode, choose] = useState<Mode>(firstWeek ? "internship" : entry === "sandbox" ? "sandbox" : "career"),
    [rooms, setRooms] = useState<any[]>([]),
    [busy, setBusy] = useState(false),
    [slots, list] = useState<any[]>([])
  const company = generateCompany(seed)
  useEffect(() => {
    if (login?.standalone) return
    let live = true
    api("rooms/mine")
      .then((items: any[]) => {
        if (live) setRooms(items)
      })
      .catch(() => {})
    return () => {
      live = false
    }
  }, [api, login?.standalone])
  const change = (p: string) => {
    chime()
    show(p)
  }
  const launch = async (save?: string) => {
    if (busy) return
    setBusy(true)
    chime("win")
    try {
      await api(current ? "game" : "session", {
        seed,
        mode,
        save,
        name: name.trim() || "Sam Rivera",
        code: key.trim(),
      })
      location.replace(location.pathname + "#office")
      location.reload()
    } catch (e: any) {
      notify(e.message)
      setBusy(false)
    }
  }
  const title = (t: string) => (
    <div className="sheethead">
      <button onClick={() => change("home")} type="button">
        <ArrowLeft size={20} /> Back
      </button>
      <span>{t}</span>
    </div>
  )
  return (
    <div className={"title-scene" + (page === "interview" ? " in-interview" : "")}>
      <Office
        preview
        state={{ company, online: [], players: [], incidents: [], user: "", positions: {} }}
        go={() => {}}
        move={() => {}}
        open={() => {}}
      />
      <div className="shade" />
      <div className="title-top">
        <span>
          <PhoneCall size={18} /> RELAY <b>/</b> INTERACTIVE
        </span>
        <Sound />
      </div>
      {page === "home" && (
        <div className="mainmenu">
          <div className="eyebrow">A CO-OP ENGINEERING GAME</div>
          <h1>
            ON <em>CALL</em>
          </h1>
          <p>
            Ship code. Save production.
            <br />
            Keep your job.
          </p>
          <div className="menulist">
            {current && (
              <button className="startbtn" onClick={back}>
                <Play size={20} fill="currentColor" />
                Resume shift
                <ArrowRight />
              </button>
            )}
            {available && (
              <button
                className={!current ? "startbtn" : ""}
                onClick={() => {
                  choose("career")
                  change("offer")
                }}
              >
                <BriefcaseBusiness />
                New game
                <ArrowRight />
              </button>
            )}
            {available && (
              <button
                onClick={() => {
                  choose("internship")
                  change("offer")
                }}
              >
                <GraduationCap />
                Internship <small className="title-beginner">Learn with Nina</small>
                <ArrowRight />
              </button>
            )}
            {!login?.guestOnly && (
              <button onClick={() => change("tracks")}>
                <FileBadge />
                Interview Mode
                <ArrowRight />
              </button>
            )}
            {available && (
              <button
                onClick={() => {
                  choose("sandbox")
                  change("offer")
                }}
              >
                <FlaskConical />
                Sandbox
                <ArrowRight />
              </button>
            )}
            <div className="coop-row">
              {!login?.guestOnly && (
                <button onClick={() => change("hostRoom")}>
                  <Users />
                  Host room
                </button>
              )}
              <button onClick={() => change("joinRoom")}>
                <DoorOpen />
                Join room
              </button>
            </div>
            <div className="coop-row">
              {rooms.length > 0 && (
                <button onClick={() => change("rooms")}>
                  <Network />
                  Your rooms
                </button>
              )}
              {current?.host && (
                <button
                  onClick={async () => {
                    try {
                      list(await api("saves", {}))
                      change("saves")
                    } catch (e: any) {
                      notify(e.message)
                    }
                  }}
                >
                  <FolderOpen />
                  Saved games
                </button>
              )}
            </div>
          </div>
          {current && (
            <small>
              Active shift · {current.company.name} · {current.speed ? current.speed + "× speed" : "Paused"}
            </small>
          )}
          {!login?.guestOnly && !current && (
            <button className="recover" onClick={() => change("join")}>
              Use a one-time invite or host key
            </button>
          )}
        </div>
      )}
      {(page === "hostRoom" || page === "joinRoom") && (
        <RoomEntry
          key={page}
          kind={page === "hostRoom" ? "host" : "join"}
          api={api}
          login={login}
          initialCode={initialRoomCode}
          current={current}
          notify={notify}
          back={() => (login?.roomMissing ? location.assign("/?menu=1") : change("home"))}
        />
      )}
      {page === "rooms" && (
        <div className="paper">
          {title("MULTIPLAYER")}
          <h2>Your rooms</h2>
          <p>
            {rooms.length
              ? "Resume a room saved in this browser."
              : "Host a room or join with a code to save a seat here."}
          </p>
          {rooms.map((room: any) => (
            <button
              className="trackpick"
              key={room.id}
              onClick={() => location.assign("/?room=" + room.id + "#office")}
            >
              <Network />
              <span>
                <b>{room.name}</b>
                <small>
                  {room.host ? "Host" : "Guest"} · {rules[room.mode as Mode].name} ·{" "}
                  {room.started ? "In progress" : "Lobby"}
                </small>
              </span>
              <ArrowRight />
            </button>
          ))}
          <button className="startbtn" onClick={() => change("joinRoom")}>
            Join room <ArrowRight />
          </button>
        </div>
      )}
      {page === "tracks" && (
        <div className="paper">
          {title("INTERVIEW MODE")}
          <h2>Choose your role</h2>
          <p>
            Interview with Sarah Park at {company.name}. Each track has four rounds, feedback and a hiring
            decision.
          </p>
          <button
            className="trackpick"
            onClick={() => {
              choose("internship")
              change("interview")
            }}
          >
            <GraduationCap />
            <span>
              <b>Intern interview</b>
              <small>
                Student projects, clarifying a task, tracing a loop and asking for help. Hints included.
              </small>
            </span>
            <ArrowRight />
          </button>
          <button
            className="trackpick"
            onClick={() => {
              choose("career")
              change("interview")
            }}
          >
            <BriefcaseBusiness />
            <span>
              <b>Junior engineer interview</b>
              <small>Team fit, code review, live SQL and an on-call decision.</small>
            </span>
            <ArrowRight />
          </button>
        </div>
      )}
      {page === "offer" && (
        <form
          className="paper"
          onSubmit={(e) => {
            e.preventDefault()
            void launch()
          }}
        >
          {title(
            mode === "sandbox" ? "SANDBOX" : mode === "internship" ? "INTERNSHIP OFFER" : "EMPLOYMENT OFFER",
          )}
          <div className="offername">
            <div>
              <h2>{company.name}</h2>
              <b>{company.sector}</b>
            </div>
            <button
              type="button"
              className="dice"
              onClick={() => {
                reroll(roll())
                chime()
              }}
            >
              <Dices size={20} />
              Reroll
            </button>
          </div>
          <p className="tagline">“{company.tagline}”</p>
          <div className="offerinfo">
            <span>
              {mode === "sandbox"
                ? "Free play"
                : mode === "internship"
                  ? "Engineering intern"
                  : "Junior engineer"}
            </span>
            <code>{company.repo}</code>
          </div>
          <label>
            Player name
            <input
              placeholder="Sam Rivera"
              maxLength={28}
              value={name}
              onChange={(e) => player(e.target.value)}
            />
          </label>
          {!current && !login?.auto && (
            <label>
              Server host key
              <input type="password" required value={key} onChange={(e) => code(e.target.value)} />
            </label>
          )}
          <div className="modes">
            {(Object.keys(rules) as Mode[]).map((k) => (
              <button type="button" key={k} className={k === mode ? "pick" : ""} onClick={() => choose(k)}>
                {rules[k].name}
              </button>
            ))}
          </div>
          {mode === "internship" && (
            <button type="button" className="tryintern" onClick={() => change("interview")}>
              <GraduationCap size={17} />
              Try the intern interview first
              <ArrowRight size={15} />
            </button>
          )}
          <p>
            {rules[mode].blurb} {current && "Switching saves this game and disconnects other players."}
          </p>
          <button className="startbtn" disabled={busy}>
            {busy ? "Setting up your desk…" : mode === "sandbox" ? "Open Sandbox" : "Accept offer"}
            <ArrowRight />
          </button>
        </form>
      )}
      {page === "saves" && (
        <div className="paper">
          {title("SAVED GAMES")}
          <h2>Employment history</h2>
          <p>Loading a shift saves the current company and disconnects the team.</p>
          {slots.map((slot: any, i: number) => (
            <button
              className="saved"
              key={slot.id}
              disabled={busy || i === 0}
              onClick={() => launch(slot.id)}
            >
              <b>{slot.company}</b> {i === 0 ? "Current" : rules[slot.mode as Mode].name}{" "}
              <ArrowRight size={16} />
            </button>
          ))}
        </div>
      )}
      {page === "join" && (
        <form
          className="paper"
          onSubmit={(e) => {
            e.preventDefault()
            void launch()
          }}
        >
          {title("STAFF ENTRANCE")}
          <h2>Join {login?.company || "your team"}</h2>
          <p>Use a one-time invitation from the host. Hosts can sign back in with the server key.</p>
          <label>
            Player name
            <input
              maxLength={28}
              placeholder="Sam Rivera"
              value={name}
              onChange={(e) => player(e.target.value)}
            />
          </label>
          <label>
            Invite or host key
            <input type="password" required value={key} onChange={(e) => code(e.target.value)} />
          </label>
          <button className="startbtn" disabled={busy}>
            Clock in <ArrowRight />
          </button>
        </form>
      )}
      {page === "interview" && (
        <MonitorFrame
          active
          mode="interview"
          name="Interview computer"
          label={current ? "Back to office" : "Back to menu"}
          exit={current ? office : () => change("home")}
        >
          <Interview
            key={seed}
            intern={mode === "internship"}
            company={company}
            back={() => change("home")}
            accept={() => (available ? change("offer") : current ? back() : change("join"))}
          />
        </MonitorFrame>
      )}
      {page !== "interview" && (
        <div className="title-bottom">
          <span>1–8 PLAYERS</span>
          <i /> <span>AUTOSAVE ON</span>
        </div>
      )}
    </div>
  )
}
export function Goals({ state: s, go }: any) {
  const g = s.game,
    r = rules[g.mode as Mode]
  return (
    <>
      <div className="scorehead">
        <strong>
          {g.outcome ? (g.outcome === "won" ? "Promotion approved" : "Performance plan") : r.name}
        </strong>
        <b>{s.score} pts</b>
      </div>
      <p>
        {g.outcome
          ? g.outcome === "won"
            ? "Management has rewarded your hard work with more work. Continue in free play or start another game."
            : "HR printed the chart upside down. Your score is final, but you can keep practicing."
          : "Finish " +
            r.target +
            " objectives with no open incidents. Each is worth 250 points. Missed pages and lost sales cost points."}
      </p>
      {missions.map((m) => (
        <button className="choice" key={m.id} onClick={() => go(m.tab)}>
          {g.done.includes(m.id) ? <CheckCircle2 color="#119366" size={18} /> : <div className="circlebox" />}
          <span>
            <b>{m.title}</b>
            <small>{m.detail}</small>
          </span>
          <ChevronRight size={17} />
        </button>
      ))}
    </>
  )
}
export function PlayOffice({ state: s, go, move, open, act, blocked, computer }: any) {
  const g = s.game,
    r = rules[g.mode as Mode],
    t = Math.max(0, Math.ceil((g.deadline - s.now) / 1000)),
    inc = s.incidents.find((i: any) => !i.end)
  return (
    <div className="officewrap" inert={computer} aria-hidden={computer}>
      <Office state={s} go={go} move={move} open={open} blocked={blocked} computer={computer} />
      {!computer && (
        <>
          {s.journal && !s.journal.done.length && !blocked && (
            <button className="welcome-nina" onClick={() => open("mentor")}>
              <b>FIRST WEEK · MONDAY</b>
              <span>Hi, {s.user.split(" ")[0]}! I’m Nina. Ready for the office tour?</span>
              <strong>
                Meet your mentor <ArrowRight size={15} />
              </strong>
            </button>
          )}
          <div className="gamehud">
            {g.mode === "sandbox" ? (
              <button className="quotahud" onClick={() => open("goals")} title="Sandbox controls">
                <span>
                  <FlaskConical size={18} />
                  Sandbox
                </span>
                <strong>
                  Code &amp; outages <ChevronRight size={16} />
                </strong>
              </button>
            ) : (
              <button onClick={() => (s.journal ? go("internship") : open("goals"))} className="quotahud">
                <span>
                  <ClipboardList size={18} />
                  {s.journal ? "Internship · Day " + s.journal.day : r.name}{" "}
                  {g.deadline > 0 && !g.outcome && (
                    <b>
                      {Math.floor(t / 60)}:{String(t % 60).padStart(2, "0")}
                    </b>
                  )}
                </span>
                <strong>
                  {s.journal
                    ? s.journal.finished
                      ? "Week complete"
                      : g.done.length + " / 8 lessons"
                    : g.outcome
                      ? g.outcome === "won"
                        ? "Shift cleared"
                        : "Shift ended"
                      : g.done.length + " / " + r.target + " objectives"}
                  <em>{s.score} pts</em>
                </strong>
                <div>
                  {Array.from({ length: r.target }, (_, j) => (
                    <i key={j} className={g.done.length > j ? "on" : ""} />
                  ))}
                </div>
              </button>
            )}
            <div className="gameactions">
              {s.journal && (
                <button title="Talk to Nina" onClick={() => open("mentor")}>
                  <GraduationCap />
                  <span>Nina</span>
                </button>
              )}
              <button title="Use computer" onClick={() => go("overview")}>
                <Monitor />
                <span>Computer</span>
              </button>
              <button title="Quick message (Q)" onClick={() => open("ping")}>
                <MessageSquare />
              </button>
              <button title="Invite players" onClick={() => open("players")}>
                <Users />
                {s.online.length}
              </button>
              <button title="Clock speed" onClick={() => open("clock")}>
                {s.speed ? s.speed + "×" : "Paused"}
              </button>
              <button title="Game menu" onClick={() => open("game")}>
                <Settings2 />
              </button>
            </div>
          </div>
          {inc && (
            <button className="gamepage" onClick={() => go("incidents")}>
              <PhoneCall size={19} />
              <b>{inc.severity}</b> {inc.title} <ArrowRight size={17} />
            </button>
          )}
        </>
      )}
    </div>
  )
}
