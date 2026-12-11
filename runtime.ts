// The SQL console and sandbox controls share the same service limits.
export const controls = {
  payment_ms: ["Payment delay (ms)", 30, 90000],
  traffic_factor: ["Traffic multiplier", 1, 12],
  checkout_replicas: ["Checkout servers", 1, 20],
  pool_size: ["Database pool size", 1, 500],
  held_connections: ["Connections held", 0, 500],
  worker_enabled: ["Fulfillment worker", 0, 1],
} as const
export type Setting = keyof typeof controls
export function checkSetting(key: string, value: unknown): asserts key is Setting {
  if (!Object.hasOwn(controls, key)) throw Error("Unknown runtime setting.")
  const [label, min, max] = controls[key as Setting]
  if (typeof value !== "number" || !Number.isInteger(value) || value < min || value > max)
    throw Error(label + " needs a whole number from " + min + " to " + max + ".")
}
