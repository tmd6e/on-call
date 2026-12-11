import type { createEngine } from "./engine.ts"
import { createServer } from "node:http"
import { Registry, Gauge } from "prom-client"
import { createClient } from "redis"

export function startInfra(engine: ReturnType<typeof createEngine>) {
  const reg = new Registry()
  const gauge = new Gauge({
    name: "parcel_production",
    help: "Current Parcel production measurements",
    labelNames: ["metric"],
    registers: [reg],
  })
  const metrics = process.env.METRICS_PORT
    ? createServer(async (_req, res) => {
        res.setHeader("Content-Type", reg.contentType)
        res.end(await reg.metrics())
      }).listen(+process.env.METRICS_PORT, "0.0.0.0")
    : null
  const redis = process.env.REDIS_URL
    ? createClient({ url: process.env.REDIS_URL, disableOfflineQueue: true })
    : null
  redis?.on("error", (e) => console.error("Telemetry queue offline", e.message))
  void redis?.connect().catch(console.error)
  const gateway = engine.mode === "sandbox" ? undefined : process.env.PAYMENT_PROBE
  let probing = false
  async function check() {
    if (!gateway || probing) return
    probing = true
    try {
      const auth = await fetch(gateway, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cents: 100, probe: true }),
        signal: AbortSignal.timeout(1500),
      })
      engine.provider(auth.ok && (await auth.json()).approved === true)
    } catch {
      engine.provider(false)
    } finally {
      probing = false
    }
  }
  function sample() {
    if (!metrics && !redis && !gateway) return
    void check()
    const b = engine.telemetry()
    const values = {
      orders: b.orders,
      failed: b.failed,
      revenue: b.revenue,
      lost_revenue: b.lostRevenue,
      rps: b.rps,
      latency_ms: b.latency,
      error_percent: b.errorRate,
      availability: b.uptime,
      queue: b.backlog,
      healthy: Number(!b.unhealthy),
    }
    for (const [metric, n] of Object.entries(values)) gauge.set({ metric }, n)
    if (redis?.isReady)
      void redis
        .multi()
        .lPush(
          "parcel:metrics",
          JSON.stringify({ shift: engine.shiftId, at: b.now, values, orders: b.recentOrders }),
        )
        .lTrim("parcel:metrics", 0, 4999)
        .exec()
        .catch(console.error)
  }
  sample()
  return {
    sample,
    close() {
      metrics?.close()
      if (redis?.isOpen) redis.destroy()
    },
  }
}
