import assert from "node:assert/strict"
const base = "https://join-on-call-tmd6e.silveryshrew.chatgpt.site"
const check = async (path, status, options) => {
  const res = await fetch(base + path, options)
  assert.equal(res.status, status, path + " returned " + res.status)
  assert.equal(res.headers.get("x-frame-options"), "DENY")
  assert.equal(res.headers.get("referrer-policy"), "no-referrer")
  assert.equal(res.headers.get("x-content-type-options"), "nosniff")
  assert.match(res.headers.get("strict-transport-security") || "", /max-age=/)
  assert.match(res.headers.get("content-security-policy") || "", /frame-ancestors 'none'/)
  assert.match(res.headers.get("permissions-policy") || "", /camera=\(\)/)
  await res.body?.cancel()
  console.log("PASS", path, status)
}
await Promise.all(
  [
    "/data/saves.json",
    "/data/host-key.txt",
    "/api/state",
    "/api/action",
    "/.git/config",
    "/.env",
    "/bridge",
    "/guest.js.map",
  ].map((p) => check(p, 404)),
)
await Promise.all([
  check("/", 200),
  check("/guest.js", 200),
  check("/exchange", 405),
  check("/exchange", 403, { method: "POST", headers: { Origin: "https://untrusted.example" }, body: "{}" }),
  check("/exchange", 400, { method: "POST", body: JSON.stringify({ dest: "invalid", after: 0, send: [] }) }),
  check("/exchange", 413, { method: "POST", body: "a".repeat(851000) }),
])
