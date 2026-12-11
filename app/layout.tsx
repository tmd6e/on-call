import React from "react"
import "@fontsource-variable/inter"
import "@fontsource-variable/jetbrains-mono"
import "@fontsource/space-grotesk/700.css"
import "./style.css"
export const metadata = {
  title: "On Call · Co-op engineering game",
  description: "A co-op engineering game. Ship code and keep your job.",
  icons: { icon: "/relay.svg" },
}
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  )
}
