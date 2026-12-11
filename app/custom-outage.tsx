import React, { useState } from "react"
import { SlidersHorizontal } from "lucide-react"
import { controls, type Setting } from "../runtime"

export function CustomOutage({ state: s, act, busy, run }: any) {
  const live = s.business.runtime
  const [draft, setDraft] = useState<Partial<Record<Setting, string>>>({})
  const change = (key: Setting, value: string) => setDraft((old) => ({ ...old, [key]: value }))
  const keyList = Object.keys(controls) as Setting[]
  const changed = keyList.filter((key) => draft[key] !== undefined && draft[key] !== String(live[key]))
  return (
    <details className="sbx-custom">
      <summary>
        <SlidersHorizontal /> Custom outage
      </summary>
      <p>
        Combine faults or tune a running incident. Try holding every database connection and stopping
        fulfillment, then repair each service in turn.
      </p>
      <form
        onSubmit={(event) => {
          event.preventDefault()
          const settings = Object.fromEntries(changed.map((k) => [k, Number(draft[k])]))
          void run("settings", async () => {
            await act("sandbox.configure", { settings })
            setDraft({})
          })
        }}
      >
        <div className="sbx-grid">
          {keyList.map((key) => {
            const [label, min, max] = controls[key]
            const value = draft[key] ?? String(live[key])
            return (
              <label key={key}>
                <span>{label}</span>
                {key === "worker_enabled" ? (
                  <select value={value} disabled={busy} onChange={(e) => change(key, e.target.value)}>
                    <option value="1">Running</option>
                    <option value="0">Stopped</option>
                  </select>
                ) : (
                  <input
                    type="number"
                    min={min}
                    max={max}
                    required
                    value={value}
                    disabled={busy}
                    onChange={(e) => change(key, e.target.value)}
                  />
                )}
              </label>
            )
          })}
        </div>
        <div className="sbx-row">
          <button className="sbx-primary" disabled={!changed.length || busy}>
            Apply to sandbox
          </button>
          <button type="button" disabled={!changed.length || busy} onClick={() => setDraft({})}>
            Discard edits
          </button>
        </div>
        <small role="status">
          {s.business.unhealthy ? "Probe failing · " + s.business.symptom : "Probe healthy"} ·{" "}
          {s.business.rps} requests/s · {s.business.backlog} awaiting dispatch
        </small>
      </form>
    </details>
  )
}
