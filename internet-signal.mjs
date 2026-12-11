// A loopback-only subset of PeerServer for internet-smoke.mjs. The fixture
// introduces browsers. All game messages travel over their real RTC channels.
import { randomUUID } from "node:crypto"
import { once } from "node:events"
import { createServer } from "node:http"
import { WebSocket, WebSocketServer } from "ws"

export async function startSignal(origins) {
  const allowed = new Set(origins)
  if (!allowed.size || [...allowed].some((url) => !/^http:\/\/127\.0\.0\.1:\d+$/.test(url)))
    throw Error("Use only the test servers’ loopback origins.")
  const peers = new Map()
  const stats = {
    id: 0,
    open: 0,
    heartbeat: 0,
    offer: 0,
    answer: 0,
    candidate: 0,
    leave: 0,
    expire: 0,
    closed: 0,
  }
  const hub = new WebSocketServer({ noServer: true, maxPayload: 128 * 1024 })
  const server = createServer((request, response) => {
    const origin = request.headers.origin
    if (!allowed.has(origin)) return response.writeHead(403).end()
    response.setHeader("Access-Control-Allow-Origin", origin)
    response.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS")
    response.setHeader("Access-Control-Allow-Private-Network", "true")
    response.setHeader("Cache-Control", "no-store")
    if (request.method === "OPTIONS") return response.writeHead(204).end()
    if (request.method !== "GET" || request.url.split("?")[0] !== "/peerjs/id")
      return response.writeHead(404).end()
    stats.id++
    response.writeHead(200, { "Content-Type": "text/plain" }).end(randomUUID())
  })
  server.on("upgrade", (request, socket, head) => {
    if (!allowed.has(request.headers.origin)) return socket.destroy()
    const url = new URL(request.url, "http://127.0.0.1")
    const id = url.searchParams.get("id") || ""
    if (
      url.pathname !== "/peerjs" ||
      url.searchParams.get("key") !== "peerjs" ||
      !/^[A-Za-z0-9][ _A-Za-z0-9-]{0,179}$/.test(id) ||
      !url.searchParams.get("token")
    )
      return socket.destroy()
    hub.handleUpgrade(request, socket, head, (ws) => {
      ws.on("error", () => ws.terminate())
      if (peers.has(id)) {
        ws.send(JSON.stringify({ type: "ID-TAKEN", payload: { msg: "Peer ID already registered." } }))
        ws.close()
        return
      }
      peers.set(id, ws)
      stats.open++
      ws.on("close", () => {
        if (peers.get(id) === ws) peers.delete(id)
        stats.closed++
      })
      ws.on("message", (raw, binary) => {
        if (binary) return ws.close(1003)
        let message
        try {
          message = JSON.parse(raw.toString())
        } catch {
          return ws.close(1007)
        }
        if (message?.type === "HEARTBEAT") {
          stats.heartbeat++
          return
        }
        const { type, dst, payload } = message || {}
        if (!["OFFER", "ANSWER", "CANDIDATE", "LEAVE"].includes(type) || typeof dst !== "string")
          return ws.close(1008)
        const target = peers.get(dst)
        if (target?.readyState !== WebSocket.OPEN) {
          if (type === "OFFER") {
            stats.expire++
            ws.send(JSON.stringify({ type: "EXPIRE", src: dst, dst: id }))
          }
          return
        }
        stats[type.toLowerCase()]++
        target.send(JSON.stringify({ type, src: id, dst, payload }))
      })
      ws.send(JSON.stringify({ type: "OPEN" }))
    })
  })
  server.listen(0, "127.0.0.1")
  await once(server, "listening")
  return {
    origin: "http://127.0.0.1:" + server.address().port,
    get stats() {
      return { ...stats, active: peers.size }
    },
    async close() {
      for (const ws of hub.clients) ws.terminate()
      hub.close()
      await new Promise((resolve) => server.close(resolve))
    },
  }
}
