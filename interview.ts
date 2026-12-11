import { DatabaseSync } from "node:sqlite"
export function gradeQuery(seed: number, raw: string) {
  const db = new DatabaseSync(":memory:")
  try {
    const status = seed % 2 ? "failed" : "paid",
      floor = 2000 + (seed % 8) * 1000
    const query = String(raw).trim().replace(/;$/, "").trim()
    if (
      query.length > 400 ||
      !/^select\s+id\s+from\s+orders\s+where\s+/i.test(query) ||
      /[^a-z0-9_'><=()\s!]/i.test(query) ||
      query
        .match(/[a-z_]+/gi)
        ?.some(
          (w) =>
            ![
              "select",
              "id",
              "from",
              "orders",
              "where",
              "amount",
              "status",
              "paid",
              "failed",
              "order",
              "by",
              "asc",
              "and",
              "or",
              "not",
              "desc",
            ].includes(w.toLowerCase()),
        ) ||
      !/order\s+by\s+id(\s+asc)?$/i.test(query) ||
      /\bselect\b.*\bselect\b/is.test(query)
    )
      throw Error("Use SELECT id FROM orders WHERE … ORDER BY id with comparisons only.")
    db.exec("CREATE TABLE orders(id integer, status text, amount integer)")
    let visible: number[] = [],
      ok = true
    for (let round = 0; round < 3; round++) {
      db.exec("DELETE FROM orders")
      const rows =
        round === 0
          ? [
              [8, status, floor + 1],
              [2, status, floor],
              [5, status, floor - 1],
              [3, status === "paid" ? "failed" : "paid", floor * 3],
            ]
          : Array.from({ length: 18 }, (_, j) => [
              j + 1 + round * 10,
              j % 2 ? "paid" : "failed",
              floor + (((j + round) % 7) - 3) * 500,
            ])
      for (const r of rows) db.prepare("INSERT INTO orders VALUES(?,?,?)").run(...r)
      const found = db
        .prepare(query)
        .all()
        .map((v) => Number(v.id))
      const expected = db
        .prepare("SELECT id FROM orders WHERE status=? AND amount>=? ORDER BY id")
        .all(status, floor)
        .map((v) => Number(v.id))
      ok = ok && JSON.stringify(found) === JSON.stringify(expected)
      if (!round) visible = found
    }
    return { ok, visible }
  } finally {
    db.close()
  }
}
