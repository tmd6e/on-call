import { networkInterfaces } from "node:os"
import { createServer, type RequestListener, type IncomingMessage } from "node:http"
import type { Duplex } from "node:stream"
const privateIP = (ip: string) => /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip)
export function createSharing(
  local: boolean,
  port: number,
  publicUrl: URL | null,
  handle: RequestListener,
  upgrade: (req: IncomingMessage, socket: Duplex, head: Buffer) => void,
) {
  const localOnly = local && !publicUrl
  const address =
    localOnly &&
    Object.entries(networkInterfaces())
      .filter(([name]) => !/virtual|vethernet|vmware|loopback|docker|vpn|wsl/i.test(name))
      .flatMap(([, ips]) => ips || [])
      .find((ip) => ip.family === "IPv4" && !ip.internal && privateIP(ip.address))?.address
  const lanOrigin = address ? "http://" + address + ":" + port : ""
  const enabled = new Set<string>()
  let server: ReturnType<typeof createServer> | undefined
  let pending: Promise<void> | undefined
  async function toggle(id: string, value: boolean) {
    if (!address) throw Error("Connect to a private Wi-Fi or Ethernet network to share this room.")
    if (!value) {
      enabled.delete(id)
      if (!enabled.size && server) {
        server.close()
        server.closeIdleConnections()
        server = undefined
      }
      return
    }
    if (!server && !pending) {
      const next = createServer(handle)
      next.on("upgrade", upgrade)
      pending = new Promise<void>((resolve, reject) => {
        next.once("error", () => {
          pending = undefined
          reject(Error("Couldn’t open the network address. Check your connection and try again."))
        })
        next.listen(port, address, () => {
          server = next
          pending = undefined
          resolve()
        })
      })
    }
    await pending
    enabled.add(id)
  }
  return {
    origin: publicUrl?.origin || "http://localhost:" + port,
    localOnly,
    lanAvailable: !!address,
    lanOrigin,
    toggle,
    isShared: (id: string) => enabled.has(id),
    isLan: (req: IncomingMessage) => !!address && req.socket.localAddress === address,
    accept: (req: IncomingMessage) =>
      !!server &&
      !!enabled.size &&
      privateIP(req.socket.remoteAddress || "") &&
      "http://" + req.headers.host === lanOrigin &&
      (!req.headers.origin || req.headers.origin === lanOrigin),
    close: () => server?.close(),
  }
}
