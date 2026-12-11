// Private mailbox transport. No SDP, ICE candidates or direct connections.
const endpoint = "https://join-on-call-tmd6e.silveryshrew.chatgpt.site/exchange"
const enc = new TextEncoder(),
  dec = new TextDecoder()
function b64(buf: ArrayBuffer) {
  let out = ""
  const a = new Uint8Array(buf)
  for (let i = 0; i < a.length; i += 8192) out += String.fromCharCode(...a.subarray(i, i + 8192))
  return btoa(out)
}
const bytes = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))
async function address(name: string) {
  return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode("oc-v2/" + name))), (x) =>
    x.toString(16).padStart(2, "0"),
  ).join("")
}
class Events {
  callbacks = new Map<string, Function[]>()
  on(k: string, fn: Function) {
    this.callbacks.set(k, [...(this.callbacks.get(k) || []), fn])
    return this
  }
  emit(k: string, ...args: any[]) {
    for (const fn of this.callbacks.get(k) || []) fn(...args)
  }
}
export class Link extends Events {
  open = false
  reliable = true
  serialization = "raw"
  label = "on-call-v1"
  dataChannel = { bufferedAmount: 0 }
  local = ""
  remote = ""
  closed = false
  last = Date.now()
  out = 0
  incoming = 0
  key?: CryptoKey
  chain = Promise.resolve()
  frames: string[] = []
  constructor(
    public parent: Peer,
    public to: string,
  ) {
    super()
  }
  async init() {
    const pair = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveKey"])
    this.local = b64(await crypto.subtle.exportKey("raw", pair.publicKey))
    return pair.privateKey
  }
  secret = this.init()
  async accept(remote: string) {
    if (this.remote || this.closed) return
    const pub = await crypto.subtle.importKey(
      "raw",
      bytes(remote),
      { name: "ECDH", namedCurve: "P-256" },
      false,
      [],
    )
    this.key = await crypto.subtle.deriveKey(
      { name: "ECDH", public: pub },
      await this.secret,
      { name: "AES-GCM", length: 256 },
      false,
      ["encrypt", "decrypt"],
    )
    this.remote = remote
    if (this.parent.host) this.hello()
    this.open = true
    this.emit("open")
  }
  hello() {
    this.parent.queue(this.to, { hello: this.local })
  }
  send(data: string | ArrayBuffer) {
    if (!this.open) return
    const msg = typeof data === "string" ? "s" + data : "b" + b64(data)
    this.dataChannel.bufferedAmount += msg.length
    this.chain = this.chain
      .then(async () => {
        const n = ++this.out,
          iv = crypto.getRandomValues(new Uint8Array(12))
        const ct = await crypto.subtle.encrypt(
          { name: "AES-GCM", iv, additionalData: enc.encode(this.local + n) },
          this.key!,
          enc.encode(msg),
        )
        this.parent.queue(this.to, { n, iv: b64(iv.buffer), ct: b64(ct) }, this, msg.length)
      })
      .catch(() => this.close())
  }
  async receive(p: any) {
    if (p.hello) return this.accept(p.hello)
    if (!this.open || p.n <= this.incoming) return
    const plain = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: bytes(p.iv), additionalData: enc.encode(this.remote + p.n) },
      this.key!,
      bytes(p.ct),
    )
    if (p.n !== this.incoming + 1) return this.close()
    this.last = Date.now()
    this.incoming = p.n
    const s = dec.decode(plain)
    if (s === "s!ping") return
    if (s === "s!bye") return this.close()
    this.emit("data", s[0] === "s" ? s.slice(1) : bytes(s.slice(1)).buffer)
  }
  close() {
    if (this.closed) return
    this.closed = true
    if (this.open) this.send("!bye")
    this.open = false
    this.parent.links.delete(this.to)
    this.emit("close")
  }
}
export class Peer extends Events {
  links = new Map<string, Link>()
  host: boolean
  dest = ""
  stopped = false
  after = 0
  prev = 0
  started = false
  jobs: { to: string; body: string; link?: Link; size: number }[] = []
  constructor(id: string, _options: unknown) {
    super()
    this.host = id.startsWith("oc1-")
    void address(id).then((d) => {
      this.dest = d
      void this.poll()
    })
  }
  connect(id: string, _options: any) {
    const link = new Link(this, "")
    void Promise.all([address(id), link.secret]).then(([to]) => {
      link.to = to
      this.links.set(to, link)
      link.hello()
    })
    return link
  }
  queue(to: string, p: any, link?: Link, size = 0) {
    if (this.stopped) return
    const body = JSON.stringify({ from: this.dest, ...p })
    const last = this.jobs.at(-1)
    if (last && last.to === to && last.body.length + body.length < 410000) {
      last.body += "\n" + body
      last.size += size
      last.link = link || last.link
    } else this.jobs.push({ to, body, link, size })
  }
  async poll() {
    if (this.stopped) return
    const now = Date.now()
    if (now - this.prev > 3500) {
      this.prev = now
      for (const l of this.links.values()) {
        if (now - l.last > 17000) l.close()
        else if (l.open) l.send("!ping")
      }
    }
    // Batch recipients without exceeding the Worker's per-request cap.
    let count=0, bytes=0
    for(const job of this.jobs){
      bytes+=job.body.length+256
      if(bytes>700000||count===16)break
      count++
    }
    const send = this.jobs.splice(0, count)
    try {
      const r = await fetch(endpoint, {
        method: "POST",
        credentials: "omit",
        referrerPolicy: "no-referrer",
        body: JSON.stringify({
          dest: this.dest,
          after: this.after,
          send: send.map(({ to, body }) => ({ to, body })),
        }),
        signal: AbortSignal.timeout(8000),
      })
      if (!r.ok) throw Error()
      const rows = await r.json()
      if (!Array.isArray(rows)) throw Error()
      for (const j of send) if (j.link) j.link.dataChannel.bufferedAmount -= j.size
      if (this.stopped) return
      if (!this.started) {
        this.started = true
        this.emit("open")
      }
      for (const row of rows) {
        this.after = row.id
        for (const line of row.body.split("\n"))
          try {
            const p = JSON.parse(line)
            if (!/^[a-f0-9]{64}$/.test(p.from)) continue
            let l = this.links.get(p.from)
            if (!l && this.host && p.hello && this.links.size < 12) {
              l = new Link(this, p.from)
              this.links.set(p.from, l)
              this.emit("connection", l)
            }
            if (l) await l.receive(p)
          } catch {}
      }
      setTimeout(() => void this.poll(), this.jobs.length ? 0 : this.links.size ? 130 : 400)
    } catch {
      if (!this.stopped) {
        this.emit("error", { type: "network" })
        this.destroy()
      }
    }
  }
  reconnect() {
    throw Error("Offline")
  }
  destroy() {
    if (this.stopped) return
    this.stopped = true
    for (const l of this.links.values()) l.close()
    this.emit("close")
  }
}
