import { readFileSync, writeFileSync } from "node:fs"

const original = readFileSync(process.argv[2], "utf8")
const js = original.slice(original.indexOf("<script>") + 8, original.lastIndexOf("</script>"))
const html =
  original.slice(0, original.indexOf("<script>")) + '<script src="/guest.js"></script></body></html>'
const headers = {
  "Content-Security-Policy":
    "default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; font-src data:; img-src data: blob:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; object-src 'none'",
  "Strict-Transport-Security": "max-age=31536000",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  "Cache-Control": "no-store",
  "Cross-Origin-Opener-Policy": "same-origin",
}
async function handle(req, env) {
  const u = new URL(req.url)
  const reply = (body, status = 200, type = "application/json") =>
    new Response(body, { status, headers: { ...headers, "Content-Type": type } })
  if (u.pathname === "/guest.js" && req.method === "GET")
    return reply(js, 200, "application/javascript; charset=utf-8")
  if (u.pathname === "/" && ["GET", "HEAD"].includes(req.method))
    return reply(req.method === "HEAD" ? null : html, 200, "text/html; charset=utf-8")
  if (u.pathname !== "/exchange") return reply(null, 404)
  const origin = req.headers.get("Origin")
  if (
    origin &&
    origin !== u.origin &&
    !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin) &&
    origin !== "null"
  )
    return reply(null, 403)
  const respond = (data, status = 200) => {
    const r = reply(JSON.stringify(data), status)
    r.headers.set("Access-Control-Allow-Origin", origin || u.origin)
    return r
  }
  const ip = req.headers.get("cf-connecting-ip") || "unknown"
  const bucket = Math.floor(Date.now() / 10000)
  if (bucket !== period) {
    rates.clear()
    period = bucket
  }
  const count = (rates.get(ip) || 0) + 1
  if (count > 240 || rates.size > 20000) return respond({}, 429)
  rates.set(ip, count)
  if (req.method !== "POST" || !req.headers.get("content-type")?.startsWith("text/plain"))
    return respond({}, 405)
  if (Number(req.headers.get("content-length") || Infinity) > 850000) return respond({}, 413)
  try {
    const { dest, after, send } = await req.json()
    const valid = (x) => typeof x === "string" && /^[a-f0-9]{64}$/.test(x)
    if (
      !valid(dest) ||
      !Number.isSafeInteger(after) ||
      after < 0 ||
      !Array.isArray(send) ||
      send.length > 16 ||
      send.some((x) => !valid(x.to) || typeof x.body !== "string" || x.body.length > 650000)
    )
      return respond({}, 400)
    for (const item of send) {
      const packets = item.body.split("\n")
      if (packets.length > 128) return respond({}, 400)
      for (const line of packets) {
        let p
        try {
          p = JSON.parse(line)
        } catch {
          return respond({}, 400)
        }
        if (!p || p.from !== dest) return respond({}, 400)
        if (p.hello) {
          if (!/^[A-Za-z0-9+/]{87}=$/.test(p.hello) || Object.keys(p).length !== 2) return respond({}, 400)
        } else if (
          !Number.isSafeInteger(p.n) ||
          p.n < 1 ||
          !/^[A-Za-z0-9+/]{16}$/.test(p.iv) ||
          typeof p.ct !== "string" ||
          !/^[A-Za-z0-9+/=]{24,22500}$/.test(p.ct) ||
          Object.keys(p).length !== 4
        )
          return respond({}, 400)
      }
    }
    const now = Date.now(),
      db = env.DB
    const ops = send.map((x) =>
      db.prepare("INSERT INTO mail(dest,expires,body) VALUES(?,?,?)").bind(x.to, now + 15000, x.body),
    )
    if (Math.random() < 0.1)
      ops.push(
        db.prepare("DELETE FROM mail WHERE id IN (SELECT id FROM mail WHERE expires<? LIMIT 200)").bind(now),
      )
    ops.push(
      db
        .prepare("SELECT id,body FROM mail WHERE dest=? AND id>? AND expires>? ORDER BY id LIMIT 16")
        .bind(dest, after, now),
    )
    const rows = (await db.batch(ops)).at(-1).results
    return respond(rows)
  } catch {
    return respond({}, 503)
  }
}
writeFileSync(
  process.argv[3],
  "let period=0;const rates=new Map();const js=" +
    JSON.stringify(js) +
    ";const html=" +
    JSON.stringify(html) +
    ";const headers=" +
    JSON.stringify(headers) +
    ";export default {fetch:" +
    handle.toString() +
    "}",
)
