import type { Peer, Link as DataConnection } from "./private-relay"
import { roomIdentity, validCode, newCode, lookup, securePipe, peerOptions, label } from "./internet-wire"

export type HostState = {
  status: "off" | "connecting" | "online" | "reconnecting" | "error"
  code: string
  error: string
}
export const offline: HostState = { status: "off", code: "", error: "" }
const prefix = "on-call:sharing:"
export function wasHosting(room: string) {
  try {
    return sessionStorage.getItem(prefix + room) === "on"
  } catch {
    return false
  }
}
export function stopSharing(room: string) {
  try {
    sessionStorage.removeItem(prefix + room)
  } catch {}
}
export function hostInternet(room: string, render: (value: HostState) => void) {
  let peer: Peer | undefined,
    shutdown = false,
    online = false,
    retries = 0
  const handles = new Set<ReturnType<typeof securePipe>>()
  const addressKey = "on-call:private-host:" + room
  const sign = roomIdentity(room)
  let code = newCode()
  try {
    const known = localStorage.getItem(addressKey)
    if (known && validCode(known)) code = known
    localStorage.setItem(addressKey, code)
    sessionStorage.setItem(prefix + room, "on")
  } catch {}
  let timer: ReturnType<typeof setTimeout>
  function stop() {
    if (shutdown) return
    shutdown = true
    clearTimeout(timer)
    for (const pipe of handles) {
      try {
        pipe.send(JSON.stringify({ kind: "offline" }))
      } catch {}
      pipe.close()
    }
    peer?.destroy()
  }
  function fail(error: string) {
    if (shutdown) return
    stop()
    stopSharing(room)
    render({ status: "error", code: "", error })
  }
  function incoming(dc: DataConnection) {
    if (shutdown || dc.label !== label || !dc.reliable || dc.serialization !== "raw" || handles.size >= 12) {
      dc.close()
      return
    }
    let local: WebSocket | undefined
    let pending: string | undefined
    let count = 0,
      started = performance.now()
    const pipe = securePipe(dc, code, true, {
      sign,
      open() {
        if (shutdown) return
        const socket = (local = new WebSocket(
          (location.protocol === "https:" ? "wss://" : "ws://") +
            location.host +
            "/bridge?room=" +
            encodeURIComponent(room),
        ))
        socket.onopen = () => {
          if (pending) {
            socket.send(pending)
            pending = undefined
          }
        }
        socket.onmessage = (event) => {
          if (shutdown) return
          try {
            pipe.send(event.data)
          } catch {
            pipe.close()
          }
        }
        socket.onclose = () => {
          // Let the last reply (e.g. room locked or seat released) reach the guest.
          const until = performance.now() + 500
          function drain() {
            if (!shutdown && dc.open && dc.dataChannel.bufferedAmount && performance.now() < until)
              setTimeout(drain, 20)
            else pipe.close()
          }
          drain()
        }
        socket.onerror = () => pipe.close()
      },
      packet(message) {
        if (!local || shutdown) return pipe.close()
        const now = performance.now()
        if (now - started >= 1000) {
          started = now
          count = 0
        }
        if (++count > 75 || local.bufferedAmount > 512000) return pipe.close()
        if (local.readyState === WebSocket.OPEN) local.send(message)
        else if (local.readyState === WebSocket.CONNECTING && pending === undefined) pending = message
        else pipe.close()
      },
      close() {
        handles.delete(pipe)
        local?.close()
      },
    })
    handles.add(pipe)
  }
  const unavailable = "Couldn’t reach room discovery. Check your internet connection and try again."
  render({ status: "connecting", code: "", error: "" })
  timer = setTimeout(() => fail(unavailable), 18000)
  async function start() {
    const [{ Peer }, options, id] = await Promise.all([
      import("./private-relay"),
      peerOptions(room),
      lookup(code),
    ])
    if (shutdown) return
    const host = (peer = new Peer(id, options))
    host.on("open", () => {
      if (shutdown) return
      clearTimeout(timer)
      retries = 0
      online = true
      render({ status: "online", code, error: "" })
    })
    host.on("connection", incoming)
    host.on("error", (err: any) => {
      if (shutdown) return
      if (err.type === "unavailable-id")
        return fail(
          "This room is already online in another tab. Close it there or try again in a few seconds.",
        )
      if (!online && !retries) fail(unavailable)
    })
    host.on("disconnected", () => {
      if (shutdown) return
      if (!online || ++retries > 5) return fail(unavailable)
      render({ status: "reconnecting", code, error: "" })
      clearTimeout(timer)
      timer = setTimeout(
        () => {
          if (shutdown) return
          try {
            host.reconnect()
          } catch {
            fail(unavailable)
            return
          }
          timer = setTimeout(() => fail(unavailable), 16000)
        },
        Math.min(8000, 1000 * retries),
      )
    })
    host.on("close", () => fail(unavailable))
  }
  void start().catch(() => fail(unavailable))
  return stop
}
