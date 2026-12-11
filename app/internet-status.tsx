import React from "react"
import { ArrowLeft, Globe2, RefreshCw, WifiOff } from "lucide-react"
import type { Connection } from "./internet-guest"
import "./internet-status.css"

type Props = { status: Connection; retry: () => void; back: () => void }
export function InternetStatus({ status, retry, back }: Props) {
  const failed = status.step === "error"
  return (
    <main className="internet-status">
      <section className="paper" aria-live="polite">
        <header>{failed ? <WifiOff size={20} /> : <Globe2 size={21} />} On Call / Internet play</header>
        <h2>
          {failed
            ? "Room unavailable"
            : status.step === "reconnecting"
              ? "Rejoining your shift"
              : "Joining room"}
        </h2>
        <p>{status.message}</p>
        {failed ? (
          <button className="startbtn" onClick={retry}>
            <RefreshCw size={18} />
            Try again
          </button>
        ) : (
          <div aria-label="Connecting" role="progressbar">
            <i />
          </div>
        )}
        <button className="exit-online" onClick={back}>
          <ArrowLeft size={16} />
          {failed ? "Enter another code" : "Cancel"}
        </button>
      </section>
    </main>
  )
}
