import { WebSocket } from "ws"
import type { createEngine } from "./engine.ts"

type Engine = ReturnType<typeof createEngine>
export function createChannel(
  game: () => Engine,
  extra: () => object = () => ({}),
  playing: () => boolean = () => true,
  disconnect?: (name: string) => void,
) {
  type Client = { key: string; name: string; lan: boolean; remote: boolean; last: number }
  const clients = new Map<WebSocket, Client>()
  const positions = new Map<string, { x: number; z: number; yaw: number }>()
  const online = () => [...new Set([...clients.values()].map((c) => c.name))]
  function snapshot(key: string) {
    const engine = game()
    const p = engine?.identify(key)
    if (!p) return
    return { ...engine.snapshot(p), online: online(), positions: Object.fromEntries(positions), ...extra() }
  }
  function remoteView(state: NonNullable<ReturnType<typeof snapshot>>) {
    const { id, name, host, locked, started, ready, capacity } = (state as any).room
    return {
      ...state,
      host: false,
      room: { id, name, host, locked, started, ready, capacity, remote: true },
      repo: { ...state.repo, origin: "" },
      pager: { enabled: false },
      team: { ...state.team, model: false },
      ide: { ...state.ide, modelAvailable: false },
    }
  }
  function push() {
    const sent = new Map<string, string>()
    for (const [s, { key, remote }] of clients) {
      if (s.readyState !== WebSocket.OPEN || s.bufferedAmount > 250000) continue
      const cacheKey = (remote ? "remote:" : "local:") + key
      if (!sent.has(cacheKey)) {
        const state = snapshot(key)
        if (!state || (remote && state.host)) {
          s.close(4001)
          continue
        }
        sent.set(cacheKey, JSON.stringify(remote ? remoteView(state) : state))
      }
      s.send(sent.get(cacheKey)!)
    }
  }
  function remove(s: WebSocket) {
    const client = clients.get(s)
    if (!client) return
    clients.delete(s)
    if (!online().includes(client.name)) {
      positions.delete(client.name)
      disconnect?.(client.name)
    }
  }
  function move(s: WebSocket, data: { x: number; z: number; yaw: number }) {
    const client = clients.get(s)
    if (!client || !playing() || Date.now() - client.last < 85) return
    const { x, z, yaw } = data
    if (![x, z, yaw].every(Number.isFinite) || Math.abs(x) > 9 || Math.abs(z) > 8) return
    client.last = Date.now()
    positions.set(client.name, { x, z, yaw })
    const msg = JSON.stringify({ movement: Object.fromEntries(positions) })
    for (const other of clients.keys())
      if (other !== s && other.readyState === WebSocket.OPEN && other.bufferedAmount < 50000) other.send(msg)
  }
  function connect(s: WebSocket, key: string, lan = false, remote = false) {
    const p = game().identify(key)
    if (!p || clients.size >= 40 || (remote && game().isHost(key))) return s.close(4001)
    clients.set(s, { key, name: p.name, lan, remote, last: 0 })
    // Bridge messages must pass its authentication and framing checks first.
    if (!remote)
      s.on("message", (raw) => {
        try {
          move(s, JSON.parse(raw.toString()))
        } catch {}
      })
    s.on("error", () => s.terminate())
    s.on("close", () => {
      if (clients.has(s)) {
        remove(s)
        push()
      }
    })
    push()
  }
  function close(key?: string, lanOnly = false, name?: string) {
    for (const [s, client] of clients) {
      if ((name && client.name !== name) || (key && client.key !== key) || (lanOnly && !client.lan)) continue
      remove(s)
      s.close(4001)
    }
  }
  return {
    snapshot,
    connect,
    move,
    push,
    close,
    get size() {
      return clients.size
    },
  }
}
