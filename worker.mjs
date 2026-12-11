import pg from "pg"
import { createClient } from "redis"
const queue = createClient({ url: process.env.REDIS_URL })
queue.on("error", (e) => console.warn(e.message))
const client = new pg.Client()
await client.connect()
await client.query(
  "CREATE TABLE IF NOT EXISTS samples(shift text, simulated_at bigint, metrics jsonb, primary key(shift,simulated_at)); CREATE TABLE IF NOT EXISTS receipts(shift text, id bigint, body jsonb, primary key(shift,id))",
)
await queue.connect()
for (;;) {
  const item = await queue.brPop("parcel:metrics", 10)
  if (!item) continue
  try {
    const { shift, at, values, orders } = JSON.parse(item.element)
    await client.query("BEGIN")
    await client.query("INSERT INTO samples VALUES($1,$2,$3) ON CONFLICT DO NOTHING", [shift, at, values])
    await client.query(
      "INSERT INTO receipts SELECT $1,(x->>'id')::bigint,x FROM jsonb_array_elements($2::jsonb) x ON CONFLICT (shift,id) DO UPDATE SET body=excluded.body",
      [shift, JSON.stringify(orders)],
    )
    await client.query("COMMIT")
  } catch (e) {
    await client.query("ROLLBACK")
    await queue.rPush("parcel:metrics", item.element)
    throw e
  }
}
