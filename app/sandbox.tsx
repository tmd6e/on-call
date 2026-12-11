"use client"

import React, { useRef, useState } from "react"
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  Clock3,
  CodeXml,
  Database,
  Download,
  FileCode2,
  FlaskConical,
  History,
  ListTree,
  Radio,
  Rocket,
  RotateCcw,
  ShoppingBag,
  Upload,
  X,
} from "lucide-react"
import "./sandbox.css"
import { CustomOutage } from "./custom-outage"

type Files = Record<string, string>
type Stage = { files: Files; original: Files; base: string; label: string; preset?: string }
const names = ["checkout.ts", "pricing.ts", "inventory.ts"]
const format = "on-call-policies"
const presets = [
  {
    name: "Tight payment deadline",
    file: "checkout.ts",
    note: "Give first attempts just 110 ms. Compare timeouts with successful retries in the logs.",
    code: `import type { Order } from './order.ts'

// The first attempt is fast in tests. Will it work for live shoppers?
export function paymentTimeout(order: Order): number {
  const baseMs = 110
  return order.attempts > 1 ? 950 : baseMs
}
`,
  },
  {
    name: "VIP weekend sale",
    file: "pricing.ts",
    note: "Give members 25% off. Open this in Studio and use Replay to compare VIP cart totals.",
    code: `import type { Order } from './order.ts'

// Round once per cart, after the discount.
export function orderTotal(order: Order): number {
  const subtotal = order.price * order.quantity
  const percent = order.vip ? 25 : 0
  return Math.round(subtotal * (100 - percent) / 100)
}
`,
  },
  {
    name: "Two per customer",
    file: "inventory.ts",
    note: "Cap reservations at two items. Try buying three units of a product that has stock.",
    code: `import type { Order } from './order.ts'

// Keep scarce stock available for more shoppers.
export function canReserve(order: Order): boolean {
  const available = Math.min(order.stock, 2)
  return order.quantity > 0 && order.quantity <= available
}
`,
  },
]

// Only extract policy source text. The server validates it with the same
// restricted TypeScript interpreter used by Studio, CI and normal releases.
async function readPolicies(input: File[]) {
  if (!input.length || input.length > names.length)
    throw Error("Choose up to three policies or one JSON pack.")
  const files: Files = {}
  function add(name: string, value: unknown) {
    if (!names.includes(name)) throw Error("Unsupported file “" + name + "”. Choose a checkout policy.")
    if (Object.hasOwn(files, name)) throw Error("Choose just one copy of " + name + ".")
    if (typeof value !== "string") throw Error(name + " must contain TypeScript source text.")
    const source = value.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n")
    if (!source.trim() || source.includes("\0") || source.length > 8192)
      throw Error(name + " must contain 1–8,192 characters of plain text.")
    files[name] = source
  }
  for (const file of input) {
    if (/\.json$/i.test(file.name)) {
      if (input.length !== 1) throw Error("Load one JSON pack at a time, without separate files.")
      if (file.size > 192 * 1024) throw Error("This pack exceeds 192 KB.")
      let data
      try {
        data = JSON.parse((await file.text()).replace(/^\uFEFF/, ""))
      } catch {
        throw Error("This file isn’t valid JSON. Choose an exported policy pack.")
      }
      if (
        (data?.format !== undefined && data.format !== format) ||
        (data?.version !== undefined && data.version !== 1)
      )
        throw Error("Unknown policy pack format. Use a version 1 export.")
      const entries = data?.files ?? data
      if (!entries || typeof entries !== "object" || Array.isArray(entries) || !Object.keys(entries).length)
        throw Error("This pack has no policies. Export a pack to see the expected format.")
      for (const [name, text] of Object.entries(entries)) add(name, text)
    } else {
      if (!names.includes(file.name))
        throw Error("Choose checkout.ts, pricing.ts, inventory.ts or a JSON pack.")
      if (file.size > 32768) throw Error(file.name + " exceeds the 8,192 character limit.")
      add(file.name, await file.text())
    }
  }
  return files
}

export function Sandbox({ state: s, act, open, go, notify, handoff }: any) {
  const { repo, business } = s
  const active = s.incidents.find((i: any) => !i.end)
  const fault = !!(active || business.activeFault || business.unhealthy)
  const [section, select] = useState("code")
  const [choice, choose] = useState(business.scenarios[0]?.id || "")
  const [stage, setStage] = useState<Stage | null>(null)
  const [busy, setBusy] = useState("")
  const [error, setError] = useState("")
  const [status, setStatus] = useState("")
  const picker = useRef<HTMLInputElement>(null)
  const scenario = business.scenarios.find((item: any) => item.id === choice)
  const preset = presets.find((p) => p.name === stage?.preset)
  const stale = !!stage && stage.base !== repo.main
  const preview = stage ? { ...stage.original, ...stage.files } : repo.files
  const changed = names.filter((name) => preview[name] !== (stage?.original || repo.files)[name])
  const same = !changed.length && repo.main === repo.current

  async function run(label: string, operation: () => Promise<void>) {
    if (busy) return
    setBusy(label)
    setStatus("")
    setError("")
    try {
      await operation()
    } catch (e: any) {
      setError(e.message || "Couldn’t finish this action. Please try again.")
    } finally {
      setBusy("")
    }
  }
  function stageFiles(files: Files, label: string, preset?: string) {
    setStage({ files, original: repo.files, base: repo.main, label, preset })
    setError("")
    setStatus("")
  }
  function download() {
    const files = Object.fromEntries(names.map((name) => [name, preview[name]]))
    const blob = new Blob([JSON.stringify({ format, version: 1, files }, null, 2) + "\n"], {
      type: "application/json",
    })
    const url = URL.createObjectURL(blob)
    const link = document.createElement("a")
    link.href = url
    link.download = s.company.slug + "-policies.json"
    document.body.appendChild(link)
    link.click()
    link.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 30000)
    notify("Exported all three checkout policies.")
  }
  function edit() {
    const workspace = s.ide.workspace
    if (stage) {
      let draft = true
      try {
        draft = !!localStorage.getItem("studio:" + workspace + ":0")
      } catch {}
      if (draft && !window.confirm("Replace the Studio draft on main with these policies?")) return
    }
    handoff.current = {
      workspace,
      branch: 0,
      file: (stage && (changed[0] || Object.keys(stage.files)[0])) || "checkout.ts",
      incoming: stage ? { files: preview, original: stage.original, base: stage.base } : null,
      sandboxEntry: Date.now(),
    }
    go("ide")
  }
  function deploy(reset: boolean) {
    if (
      reset &&
      !window.confirm(
        "Restore the three original policies for everyone? Active infrastructure faults will remain.",
      )
    )
      return
    if (!reset && (!stage || stale)) return
    void run(reset ? "reset" : "deploy", async () => {
      const result = await act("sandbox.deploy", {
        files: reset ? null : stage!.files,
        base: reset ? repo.main : stage!.base,
      })
      setStage(null)
      setStatus(result.message || "Sandbox updated.")
    })
  }
  function restore() {
    if (
      !window.confirm(
        "Clear all faults, resolve the active incident and restore the original production code for everyone?",
      )
    )
      return
    void run("restore", async () => {
      const result = await act("sandbox.restore", {})
      setStage(null)
      setStatus(result?.message || "Faults cleared and original policies restored.")
    })
  }
  function switchTo(next: string) {
    select(next)
    setError("")
    setStatus("")
  }
  return (
    <div className="sbx">
      <p className="sbx-intro">
        Run {s.company.name} at your own pace. No score, deadlines, surprise outages, automated PRs or phone
        alerts.
      </p>
      <div className="sbx-switch" role="group" aria-label="Sandbox tools">
        <button aria-pressed={section === "code"} onClick={() => switchTo("code")}>
          <CodeXml /> Code
        </button>
        <button aria-pressed={section === "outages"} onClick={() => switchTo("outages")}>
          <Radio /> Outages {fault && <i aria-label="Active outage" />}
        </button>
      </div>
      {section === "code" ? (
        <>
          <div className="sbx-line">
            <div>
              <h3>Checkout policies</h3>
              <small>
                Main <code>{repo.main}</code>
                {repo.main === repo.current ? (
                  " · Live"
                ) : (
                  <>
                    {" "}
                    · Live <code>{repo.current}</code>
                  </>
                )}
              </small>
            </div>
            <button className="sbx-primary" disabled={!!busy} onClick={edit}>
              <CodeXml />
              {stage ? "Edit in Studio" : "Open Studio"}
            </button>
          </div>
          <div className="sbx-files">
            {names.map((name) => (
              <details key={name}>
                <summary>
                  <FileCode2 />
                  <code>{name}</code>
                  {changed.includes(name) && <b>Changed</b>}
                  <ChevronRight />
                </summary>
                <pre>{preview[name]}</pre>
              </details>
            ))}
          </div>
          <div className="sbx-row">
            <input
              hidden
              ref={picker}
              type="file"
              aria-label="Import policy files"
              accept=".json,.ts"
              multiple
              onChange={(event) => {
                const input = Array.from(event.currentTarget.files || [])
                event.currentTarget.value = ""
                if (input.length)
                  void run("import", async () => {
                    const files = await readPolicies(input)
                    stageFiles(files, input.length === 1 ? input[0].name : input.length + " files")
                  })
              }}
            />
            <button disabled={!!busy} onClick={() => picker.current?.click()}>
              <Upload />
              {busy === "import" ? "Reading…" : "Import code"}
            </button>
            <button disabled={!!busy} onClick={download}>
              <Download />
              Export pack
            </button>
            <button disabled={!!busy || s.freeze} onClick={() => deploy(true)}>
              <RotateCcw />
              Reset code
            </button>
          </div>
          <small>
            Import any of these TypeScript files or a JSON pack. Export saves all three files shown above.
          </small>
          <label className="sbx-select">
            <span>
              <FlaskConical />
              Try an experiment
            </span>
            <select
              value={preset?.name || ""}
              disabled={!!busy}
              onChange={(event) => {
                const p = presets.find((p) => p.name === event.target.value)
                if (p) stageFiles({ [p.file]: p.code }, p.name, p.name)
                else setStage(null)
              }}
            >
              <option value="">Choose a preset…</option>
              {presets.map((p) => (
                <option key={p.name}>{p.name}</option>
              ))}
            </select>
          </label>
          {stage && (
            <div className="sbx-stage">
              <div className="sbx-line">
                <strong>{stage.label}</strong>
                <button
                  aria-label="Discard staged files"
                  disabled={!!busy}
                  onClick={() => {
                    setStage(null)
                    setError("")
                  }}
                >
                  <X />
                </button>
              </div>
              {preset && <p>{preset.note}</p>}
              {stale ? (
                <p role="alert">
                  Main changed while you were previewing. Open Studio to rebase the draft, or import it again.
                </p>
              ) : same ? (
                <p>These policies are already live.</p>
              ) : (
                <>
                  <p>
                    Deploy directly for everyone. Business checks can fail. Invalid TypeScript is rejected.
                  </p>
                  <button className="sbx-primary" disabled={!!busy || s.freeze} onClick={() => deploy(false)}>
                    <Rocket />
                    {busy === "deploy" ? "Deploying…" : "Deploy to sandbox"}
                  </button>
                </>
              )}
            </div>
          )}
          {s.freeze && (
            <div className="sbx-alert">
              Release freeze is on. Lift it in simulation settings to deploy or reset code.
            </div>
          )}
        </>
      ) : (
        <>
          {fault ? (
            <div className="sbx-incident">
              <AlertTriangle />
              <div>
                <h3>{active?.title || business.symptom || "Fault in progress"}</h3>
                <p>
                  {s.host
                    ? "Restore service or use Custom outage to adjust the running experiment."
                    : "Check the logs and work with the host to restore service."}
                </p>
                <button className="sbx-primary" onClick={() => go("incidents")}>
                  Investigate and repair <ChevronRight />
                </button>
              </div>
            </div>
          ) : (
            <>
              <label className="sbx-select">
                <span>
                  <Activity />
                  Choose an outage
                </span>
                <select value={choice} disabled={!!busy} onChange={(e) => choose(e.target.value)}>
                  {business.scenarios.map((item: any) => (
                    <option key={item.id} value={item.id}>
                      {item.title}
                    </option>
                  ))}
                </select>
              </label>
              <p>{scenario?.description} Everyone in this sandbox will see the effects.</p>
              {s.host ? (
                <button
                  className="sbx-primary"
                  disabled={!!busy || !s.speed || !scenario}
                  onClick={() =>
                    void run("drill", async () => {
                      await act("drill", { id: choice })
                      go("incidents")
                    })
                  }
                >
                  <Radio />
                  {busy === "drill" ? "Starting…" : "Start outage"}
                </button>
              ) : (
                <small>Only the host can start an outage. Everyone can investigate and deploy fixes.</small>
              )}
              {!s.speed && <p>Traffic is paused. The host can resume the simulation clock below.</p>}
            </>
          )}
          {s.host && <CustomOutage state={s} act={act} busy={!!busy} run={run} />}
        </>
      )}
      {error && (
        <div role="alert" className="sbx-alert">
          {error}
        </div>
      )}
      {status && (
        <div role="status" className="sbx-done">
          <CheckCircle2 />
          {status}
        </div>
      )}
      <div className="sbx-tools">
        <button onClick={() => go("store")}>
          <ShoppingBag />
          Storefront
        </button>
        <button onClick={() => go("logs")}>
          <ListTree />
          Service logs
        </button>
        <button onClick={() => go("sql")}>
          <Database />
          SQL
        </button>
        <button onClick={() => go("deploys")}>
          <History />
          Deployments
        </button>
        <button onClick={() => open("clock")}>
          <Clock3 />
          Clock · {s.speed ? s.speed + "×" : "Paused"}
        </button>
        <button onClick={() => go("incidents")}>
          <Radio />
          Incidents
        </button>
      </div>
      {s.host && (
        <div className="sbx-restore sbx-line">
          <small>Clear all faults, resolve incidents and restore the original code for everyone.</small>
          <button disabled={!!busy} onClick={restore}>
            <RotateCcw />
            {busy === "restore" ? "Restoring…" : "Restore sandbox"}
          </button>
        </div>
      )}
    </div>
  )
}
