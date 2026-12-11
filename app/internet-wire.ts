import type { DataConnection, PeerOptions } from "peerjs"

const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
const utf8 = new TextEncoder()
const text = new TextDecoder("utf-8", { fatal: true })
export const label = "on-call-v1"
export const validCode = (code: string) => /^[A-HJ-NP-Z2-9]{16}$/.test(code)
export const supported = () => typeof RTCPeerConnection !== "undefined" && !!globalThis.crypto?.subtle
export const newCode = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => alphabet[b & 31]).join("")
export const randomId = () => hex(crypto.getRandomValues(new Uint8Array(16)))
function hex(bytes: Uint8Array) {
  return Array.from(bytes, (x) => x.toString(16).padStart(2, "0")).join("")
}
// The broker only sees this public lookup ID, never the room code or a seat token.
export async function lookup(code: string) {
  return (
    "oc1-" +
    hex(
      new Uint8Array(await crypto.subtle.digest("SHA-256", utf8.encode("on-call/discovery/" + code))),
    ).slice(0, 36)
  )
}
export async function peerOptions(room?: string): Promise<PeerOptions> {
  const iceServers: RTCIceServer[] = [
    { urls: ["stun:stun.l.google.com:19302", "stun:stun.cloudflare.com:3478"] },
  ]
  const options: PeerOptions = { secure: true, debug: 0, config: { iceServers } }
  if (process.env.NEXT_PUBLIC_GUEST_ONLY === "yes" || location.protocol === "file:") return options
  const req = await fetch("/api/online/config" + (room ? "?room=" + encodeURIComponent(room) : ""), {
    cache: "no-store",
    signal: AbortSignal.timeout(6500),
  })
  if (!req.ok) throw Error("Open the game on this computer’s localhost address or use the guest file.")
  const data = await req.json()
  if (data.signal) {
    const target = new URL(data.signal)
    const secure = target.protocol === "https:"
    options.host = target.hostname
    options.port = Number(target.port || (secure ? 443 : 80))
    options.path = target.pathname
    options.secure = secure
    if (data.localSignal) iceServers.length = 0
  }
  if (room && data.turn) iceServers.push(data.turn)
  return options
}
function fingerprint(description: RTCSessionDescription | null) {
  const fp = description?.sdp.match(/^a=fingerprint:sha-256 ([0-9a-f:]+)/im)?.[1]
  if (!fp) throw Error("Missing browser certificate.")
  return fp.toUpperCase()
}

type Receiver = { open(): void; packet: (data: string) => void; close: (reason: string) => void }
// Bind proof of the room secret to both browser certificates and fresh nonces.
// A signaling server cannot splice together two independent DTLS sessions.
export function securePipe(dc: DataConnection, code: string, host: boolean, receiver: Receiver) {
  const max = host ? 128000 : 12 * 1024 * 1024
  let closed = false,
    ready = false,
    transcript = "",
    total = 0
  let pieces: Uint8Array[] = []
  const nonce = randomId()
  const key = crypto.subtle.importKey(
    "raw",
    utf8.encode("on-call/room-auth/" + code),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  )
  const timer = setTimeout(
    () =>
      close("The browsers couldn’t connect. Check your network or ask the host to configure a TURN relay."),
    18000,
  )
  function close(reason = "Connection closed.") {
    if (closed) return
    closed = true
    clearTimeout(timer)
    try {
      dc.close()
    } catch {}
    receiver.close(reason)
  }
  function send(message: string) {
    if (!ready || closed || !dc.open) throw Error("Waiting for the other player.")
    const n = dc.dataChannel.bufferedAmount
    if (n > 1024 * 1024 && (message.startsWith('{"movement":') || message.startsWith('{"kind":"move"')))
      return
    if (n > 12 * 1024 * 1024) {
      close("Connection is too slow. Try joining again.")
      return
    }
    const data = utf8.encode(message)
    if (data.length > (host ? 12 * 1024 * 1024 : 128000)) throw Error("The message is too large.")
    for (let offset = 0; offset < data.length; offset += 12000) {
      const part = data.subarray(offset, offset + 12000)
      const frame = new Uint8Array(part.length + 1)
      frame[0] = offset + part.length === data.length ? 1 : 0
      frame.set(part, 1)
      dc.send(frame.buffer)
    }
  }
  async function read(value: unknown) {
    if (closed) return
    if (!transcript) {
      if (typeof value !== "string" || !/^hello:[a-f0-9]{32}$/.test(value)) throw Error()
      const mine = nonce + "/" + fingerprint(dc.peerConnection.localDescription)
      const theirs = value.slice(6) + "/" + fingerprint(dc.peerConnection.remoteDescription)
      transcript = label + "/" + (host ? mine + "/" + theirs : theirs + "/" + mine)
      const proof = await crypto.subtle.sign(
        "HMAC",
        await key,
        utf8.encode((host ? "host/" : "guest/") + transcript),
      )
      if (!closed) dc.send("proof:" + hex(new Uint8Array(proof)))
      return
    }
    if (!ready) {
      if (typeof value !== "string" || !/^proof:[a-f0-9]{64}$/.test(value)) throw Error()
      const proof = Uint8Array.from(value.slice(6).match(/../g)!, (b) => parseInt(b, 16))
      if (
        !(await crypto.subtle.verify(
          "HMAC",
          await key,
          proof,
          utf8.encode((host ? "guest/" : "host/") + transcript),
        ))
      )
        throw Error()
      if (closed) return
      clearTimeout(timer)
      ready = true
      receiver.open()
      return
    }
    if (!(value instanceof ArrayBuffer) || value.byteLength < 2 || value.byteLength > 12001) throw Error()
    const frame = new Uint8Array(value)
    total += frame.length - 1
    if (frame[0] > 1 || total > max || pieces.length > 1100) throw Error()
    pieces.push(frame.subarray(1))
    if (!frame[0]) return
    const data = new Uint8Array(total)
    let offset = 0
    for (const part of pieces) {
      data.set(part, offset)
      offset += part.length
    }
    total = 0
    pieces = []
    receiver.packet(text.decode(data))
  }
  let sequence = Promise.resolve()
  dc.on("data", (data) => {
    sequence = sequence.then(() => read(data)).catch(() => close("Unable to verify the room connection."))
  })
  dc.on("open", () => {
    if (!closed) dc.send("hello:" + nonce)
  })
  dc.on("error", () => close("The connection to the other browser failed."))
  dc.on("close", () => close())
  return { send, close }
}
