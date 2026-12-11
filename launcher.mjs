import { execFile } from "node:child_process"
import { readFileSync } from "node:fs"
import { createHmac } from "node:crypto"
import { join } from "node:path"
const url = "http://localhost:" + Number(process.env.PORT || 3210)
const stop = process.argv[2] === "stop"
try {
  const response = await fetch(url + "/api/health", { redirect: "error", signal: AbortSignal.timeout(2500) })
  const info = await response.json()
  if (info.game !== "on-call") throw Error("Another application is listening on this port.")
  if (!stop) execFile("rundll32.exe", ["url.dll,FileProtocolHandler", url], { windowsHide: true })
  else {
    const key = readFileSync(join(process.env.RELAY_DATA || "data", "host-key.txt"), "utf8").trim()
    const signature = createHmac("sha256", key)
      .update("stop:" + info.nonce)
      .digest("hex")
    const result = await fetch(url + "/api/stop", {
      redirect: "error",
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ signature }),
    })
    if (!result.ok) throw Error("Run this launcher from the folder that hosts the local game.")
    console.log("Shift saved. On Call is shutting down.")
  }
} catch (e) {
  if (stop) console.error("No matching local game to stop.", e.message)
  process.exitCode = 1
}
