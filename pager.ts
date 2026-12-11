import { randomBytes } from "node:crypto"
export type Settings = {
  enabled: boolean
  topic: string
  from: number
  to: number
  zone: string
  last: string
  lastAt: number
}
export function newSettings(): Settings {
  return {
    enabled: false,
    topic: "relay-" + randomBytes(18).toString("hex"),
    from: 22,
    to: 8,
    zone: "America/Chicago",
    last: "No pages sent",
    lastAt: 0,
  }
}
export function quiet(p: Settings, now = new Date()) {
  const h = +new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hourCycle: "h23", timeZone: p.zone }).format(
    now,
  )
  return p.from === p.to ? false : p.from < p.to ? h >= p.from && h < p.to : h >= p.from || h < p.to
}
export function changeSettings(p: Settings, b: any) {
  const hours = [b.from, b.to].every((v) => Number.isInteger(v) && v >= 0 && v <= 23)
  if (!hours || typeof b.zone !== "string" || b.zone.length > 80)
    throw Error("Check your time zone and quiet hours.")
  new Intl.DateTimeFormat("en", { timeZone: b.zone })
  Object.assign(p, { from: b.from, to: b.to, zone: b.zone, enabled: b.enabled === true })
}
export async function send(p: Settings, message: string, test = false, request: typeof fetch = fetch) {
  if (!p.enabled) throw Error("Enable phone alerts and save your settings first.")
  if (!test && quiet(p)) {
    p.last = "Skipped during quiet hours"
    p.lastAt = Date.now()
    return
  }
  if (Date.now() - p.lastAt < 15000) throw Error("Please wait 15 seconds between pages.")
  p.lastAt = Date.now()
  p.last = "Sending…"
  try {
    const response = await request("https://ntfy.sh/" + p.topic, {
      method: "POST",
      body: message,
      redirect: "error",
      headers: { Title: "On Call / Simulation", Priority: test ? "default" : "high", Tags: "rotating_light" },
      signal: AbortSignal.timeout(7000),
    })
    if (!response.ok) throw Error("ntfy returned HTTP " + response.status)
    p.last = "Accepted by ntfy"
  } catch {
    p.last = "Delivery failed. Check your network or ntfy limits."
    throw Error(p.last)
  }
}
