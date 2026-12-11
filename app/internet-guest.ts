import type { Peer } from "./private-relay"
import { lookup, randomId, label, securePipe, peerOptions, supported, validCode } from "./internet-wire"

export type Connection = {
  step: "locating" | "connecting" | "reconnecting" | "error" | "live"
  message: string
}
const sessionKey = "on-call:online:"
export function joinInternet(code: string, name: string) {
  if (!supported())
    throw Error("Open the game on localhost, over HTTPS or in the guest file in a current browser.")
  if (!validCode(code)) throw Error("Check all 16 characters of the internet code.")
  const id = randomId()
  try {
    sessionStorage.setItem(sessionKey + id, JSON.stringify({ code, name }))
  } catch {
    throw Error("Allow session storage in this browser to join an internet game.")
  }
  // Only a per-tab reference goes into history. A pasted URL cannot sign another person in.
  location.assign(location.pathname + "?online=" + id + "#office")
}
export function returnToJoin() {
  location.replace(location.pathname + "?join=1")
}
export function playOnline(
  id: string,
  onUpdate: (snapshot: any) => void,
  display: (status: Connection) => void,
) {
  let peer: Peer | undefined, pipe: ReturnType<typeof securePipe> | undefined
  let disposed = false,
    ready = false,
    attempts = 0,
    version = 0
  let retry: ReturnType<typeof setTimeout>, timeout: ReturnType<typeof setTimeout>
  let token = "",
    key = ""
  let game: { code: string; name: string }
  const pending = new Map<
    string,
    { timer: ReturnType<typeof setTimeout>; resolve: (result: any) => void; reject: (e: Error) => void }
  >()
  function reset() {
    ++version
    ready = false
    clearTimeout(retry)
    clearTimeout(timeout)
    pipe?.close()
    pipe = undefined
    peer?.destroy()
    peer = undefined
    for (const req of pending.values()) {
      clearTimeout(req.timer)
      req.reject(Error("Disconnected. Check the room before trying that action again."))
    }
    pending.clear()
  }
  function end(message: string, recover = false) {
    if (disposed) return
    reset()
    if (recover && attempts < 4) {
      display({ step: "reconnecting", message: "Connection interrupted. Trying to rejoin your seat…" })
      retry = setTimeout(() => start(true), Math.min(2000 * ++attempts, 6500))
    } else display({ step: "error", message })
  }
  const lost = "Lost contact with the room. Check that the host still has internet play on."
  const noRoom = "Couldn’t find that room. Check the internet code and ask the host to keep the game open."
  const blocked =
    "The browsers couldn’t connect. Check your networks, then try again. Check that both players have updated the game."
  const unavailable =
    "Couldn’t reach the room discovery service. Check your internet connection and try again."
  async function start(again = false) {
    if (disposed) return
    reset()
    const run = version
    try {
      game = JSON.parse(sessionStorage.getItem(sessionKey + id) || "null")
      if (!game || typeof game.name !== "string" || !validCode(game.code)) throw Error()
    } catch {
      return end("This tab has no saved invitation. Enter the host’s internet code to join.")
    }
    if (!supported()) return end("Use an up-to-date browser on localhost, HTTPS or the guest file to join.")
    if (!again) display({ step: "locating", message: "Looking for the host…" })
    timeout = setTimeout(() => end(unavailable, again), 14000)
    try {
      const [{ Peer }, options, target] = await Promise.all([
        import("./private-relay"),
        peerOptions(),
        lookup(game.code),
      ])
      if (disposed || run !== version) return
      const client = (peer = new Peer("player-" + randomId(), options))
      client.on("connection", (dc: any) => dc.close())
      client.on("open", () => {
        if (run !== version) return
        clearTimeout(timeout)
        timeout = setTimeout(() => end(blocked, again), 22000)
        if (!again) display({ step: "connecting", message: "Connecting to the host’s browser…" })
        const dc = client.connect(target, { label, reliable: true, serialization: "raw" })
        if (!dc) return end(blocked, again)
        pipe = securePipe(dc, game.code, false, {
          open(identity) {
            key = "on-call:verified-seat:" + identity
            try {
              token = localStorage.getItem(key) || ""
            } catch {}
            if (run === version)
              pipe!.send(JSON.stringify({ kind: "join", name: game.name, token: token || undefined }))
          },
          packet(message) {
            if (run !== version) return
            const data = JSON.parse(message)
            if (data.kind === "error") return end(String(data.message || noRoom))
            if (data.kind === "offline")
              return end("The host stopped internet play. You can rejoin when the room is online again.")
            if (data.kind === "joined") {
              if (typeof data.token !== "string" || !/^[a-f0-9]{48}$/.test(data.token)) throw Error()
              token = data.token
              try {
                localStorage.setItem(key, token)
              } catch {}
              return
            }
            if (data.kind === "result") {
              const req = pending.get(data.id)
              if (!req) return
              clearTimeout(req.timer)
              pending.delete(data.id)
              if (data.error) req.reject(Error(String(data.error)))
              else req.resolve(data.value || {})
              return
            }
            if (data.movement) {
              if (ready) onUpdate(data)
              return
            }
            if (
              !token ||
              !data.room?.remote ||
              data.host !== false ||
              !data.game ||
              !Array.isArray(data.players)
            )
              throw Error()
            clearTimeout(timeout)
            if (!ready) {
              attempts = 0
              ready = true
              display({ step: "live", message: "" })
            }
            onUpdate(data)
          },
          close(reason) {
            if (run !== version) return
            end(ready || again ? lost : reason === "Connection closed." ? noRoom : reason, ready || again)
          },
        })
      })
      client.on("error", (e: any) => {
        if (run !== version || ready) return
        end(e.type === "peer-unavailable" ? noRoom : e.type === "webrtc" ? blocked : unavailable, again)
      })
      client.on("close", () => {
        if (run === version) end(lost, ready || again)
      })
    } catch {
      if (run === version) end(unavailable, again)
    }
  }
  function action(type: string, body: any) {
    return new Promise<any>((resolve, reject) => {
      if (!ready || !pipe) return reject(Error("Waiting for the host to reconnect."))
      const request = randomId()
      const timer = setTimeout(() => {
        pending.delete(request)
        reject(Error("No reply from host. Check the result before retrying."))
      }, 30000)
      pending.set(request, { timer, resolve, reject })
      try {
        pipe.send(JSON.stringify({ kind: "action", id: request, type, body }))
      } catch (e) {
        clearTimeout(timer)
        pending.delete(request)
        reject(e)
      }
    })
  }
  function move(position: any) {
    if (ready && pipe) {
      try {
        pipe.send(JSON.stringify({ kind: "move", x: position.x, z: position.z, yaw: position.yaw }))
      } catch {}
    }
  }
  void start()
  return {
    action,
    move,
    retry: () => {
      attempts = 0
      void start()
    },
    dispose: () => {
      disposed = true
      reset()
    },
  }
}
