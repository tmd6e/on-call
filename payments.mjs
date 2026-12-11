import { createServer } from "node:http"
createServer((req, res) => {
  if (req.method !== "POST" || req.url !== "/authorize") {
    res.writeHead(404).end()
    return
  }
  let body = ""
  req.on("data", (c) => {
    body += c
    if (body.length > 2048) req.destroy()
  })
  req.on("end", () => {
    try {
      const { cents, probe } = JSON.parse(body)
      res.setHeader("Content-Type", "application/json")
      res.end(
        JSON.stringify({
          approved: probe === true && Number.isInteger(cents) && cents > 0 && cents < 100000,
          simulated: true,
        }),
      )
    } catch {
      res.writeHead(400).end()
    }
  })
}).listen(8080, "0.0.0.0")
