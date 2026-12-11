import type { Link as DataConnection } from "./private-relay"

const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
const utf8 = new TextEncoder()
const text = new TextDecoder("utf-8", { fatal: true })
export const label = "on-call-v1"
export const validCode = (code: string) => /^[A-HJ-NP-Z2-9]{16}$/.test(code)
export const supported = () => !!globalThis.crypto?.subtle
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
export async function peerOptions(_room?: string) {
  return {}
}
// Sign the fresh handshake with a per-room identity. A different room cannot trick
// a returning browser into sending its saved seat after a code rotation.
const signing = { name: "ECDSA", namedCurve: "P-256" }
const digest = { name: "ECDSA", hash: "SHA-256" }
export async function roomIdentity(room: string) {
  const id = "on-call:room-identity:" + room
  let jwk: JsonWebKey | undefined
  try {
    jwk = JSON.parse(localStorage.getItem(id) || "null")
  } catch {}
  if (!jwk) {
    const pair = await crypto.subtle.generateKey(signing, true, ["sign", "verify"])
    jwk = await crypto.subtle.exportKey("jwk", pair.privateKey)
    try {
      localStorage.setItem(id, JSON.stringify(jwk))
    } catch {}
  }
  const key = await crypto.subtle.importKey("jwk", jwk, signing, false, ["sign"])
  return async (challenge: string) =>
    [jwk!.x, jwk!.y, hex(new Uint8Array(await crypto.subtle.sign(digest, key, utf8.encode(challenge))))].join(
      ".",
    )
}
type Receiver = {
  sign?: ReturnType<typeof roomIdentity>
  open(identity: string): void
  packet: (data: string) => void
  close: (reason: string) => void
}
// Bind proof of the room secret to both ephemeral public keys and fresh nonces.
// A signaling server cannot splice together two independent ECDH sessions.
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
    () => close("The room did not respond. Check the code and make sure the host has the security update."),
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
      const mine = nonce + "/" + dc.local
      const theirs = value.slice(6) + "/" + dc.remote
      transcript = label + "/" + (host ? mine + "/" + theirs : theirs + "/" + mine)
      const proof = await crypto.subtle.sign(
        "HMAC",
        await key,
        utf8.encode((host ? "host/" : "guest/") + transcript),
      )
      const stamp = host ? ":" + (await (await receiver.sign!)(transcript)) : ""
      if (!closed) dc.send("proof:" + hex(new Uint8Array(proof)) + stamp)
      return
    }
    if (!ready) {
      if (typeof value !== "string" || !/^proof:[a-f0-9]{64}$/.test(value.slice(0, 70))) throw Error()
      let identity = ""
      if (!host) {
        const [x, y, sig] = value.slice(71).split(".")
        if (!/^[a-f0-9]{128}$/.test(sig)) throw Error()
        const pub = await crypto.subtle.importKey("jwk", { kty: "EC", crv: "P-256", x, y }, signing, false, [
          "verify",
        ])
        if (
          !(await crypto.subtle.verify(
            digest,
            pub,
            Uint8Array.from(sig.match(/../g)!, (b) => parseInt(b, 16)),
            utf8.encode(transcript),
          ))
        )
          throw Error()
        identity = x + "." + y
      }
      const proof = Uint8Array.from(value.slice(6, 70).match(/../g)!, (b) => parseInt(b, 16))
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
      receiver.open(identity)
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
  dc.on("data", (data: unknown) => {
    sequence = sequence.then(() => read(data)).catch(() => close("Unable to verify the room connection."))
  })
  dc.on("open", () => {
    if (!closed) dc.send("hello:" + nonce)
  })
  dc.on("error", () => close("The connection to the other browser failed."))
  dc.on("close", () => close())
  return { send, close }
}
