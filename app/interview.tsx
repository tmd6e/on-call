"use client"
import React, { useEffect, useRef, useState } from "react"
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  CircleAlert,
  Code2,
  Database,
  FileText,
  GraduationCap,
  Lightbulb,
  ListChecks,
  MessageCircle,
  Play,
  Radio,
  RotateCcw,
  Star,
  X,
} from "lucide-react"
import type { Company } from "../company"
import { cartTrace, checkTrace, internPrompts, internQuestions, internRounds } from "../intern-interview"
import "./interview.css"

type Response = { answer: string; score: number; note: string }
type Question = { title: string; icon: typeof Code2; prompt: string; choices: Response[] }
const engineerRounds = ["Team fit", "Code review", "SQL screen", "On call"]
const sqlStarter = "SELECT id FROM orders\nWHERE \nORDER BY id;"
function Interviewer({ happy, thinking }: { happy: boolean; thinking: boolean }) {
  return (
    <svg className="iv-portrait" viewBox="0 0 320 256" aria-label="Sarah Park at her desk" role="img">
      <rect width="320" height="256" fill="#85b8b7" />
      <path fill="#acd6ce" d="M0 0H285L120 210H0Z" />
      <path fill="#d4e9d7" d="M0 0H152L0 159Z" />
      <path fill="#83b6b6" d="M0 146V73H33V24H90V114H142V96H183V70H225V44H279V79H320V193H0Z" />
      <path fill="#67949c" d="M0 104H56V85H93V138H174V112H220V93H250V60H302V131H320V187H0Z" />
      <path stroke="#63888a" strokeWidth="6" d="M99 0V183M232 0V183M0 74H320" />
      <path
        fill="#f9eda9"
        d="M15 116H26V125H15ZM33 116H44V125H33ZM62 93H73V102H62ZM262 82H274V90H262ZM282 82H294V90H282Z"
      />
      <path fill="#e2bc81" d="M0 158H320V256H0Z" />
      <path fill="#cda572" d="M0 171H320V256H0Z" />
      <path fill="#215955" d="M293 168L252 119L264 118L293 140L303 96L312 107L303 150L320 130V146Z" />
      <path fill="#348377" d="M285 166L266 94L279 102L295 151L315 114L319 125L298 170Z" />
      <path fill="#cf633e" d="M267 157H314L306 193H275Z" />
      <path fill="#eb8551" d="M267 157H288L297 193H275Z" />
      <path fill="#334756" d="M65 253L56 142L64 122L94 111H224L252 131L259 251Z" />
      <g className={thinking ? "iv-think" : happy ? "iv-nod" : ""}>
        <path fill="#1d2939" d="M79 167L88 58L114 21L167 8L213 19L238 62L251 171L205 195H103Z" />
        <path fill="#333f51" d="M98 161L79 167L88 58L114 21L164 9L133 68Z" />
        <path fill="#f2b98a" d="M131 138H192L200 190L163 220L124 187Z" />
        <path fill="#bd704f" d="M130 135L198 135L191 167L165 181L128 159Z" />
        <path
          fill="#e8a278"
          d="M104 95L92 90L90 108L101 125L115 123ZM216 95L232 91L231 113L221 125L210 119Z"
        />
        <path
          fill="#f3bc8b"
          d="M103 64L147 36L204 45L221 78L214 126L190 155L165 167L141 160L111 134L103 111Z"
        />
        <path fill="#e9a67c" d="M202 50L221 78L214 126L190 155L165 167L188 141L199 92Z" />
        <path fill="#ffce9d" d="M106 79L152 40L159 87L135 123L109 111Z" />
        <path
          fill="#202c3b"
          d="M88 80L96 50L143 19L189 18L218 37L231 91L205 72L175 44L149 65L123 76L106 76L97 106Z"
        />
        <path fill="#354155" d="M92 65L111 34L164 14L183 28L152 48L126 55Z" />
        <path stroke="#4d362f" strokeWidth="4" fill="none" d="M116 89L132 85L146 88M175 88L189 85L204 89" />
        <path
          stroke="#222e3c"
          strokeWidth="4.5"
          fill="#fbe0c8"
          fillOpacity=".25"
          d="M108 94H153L151 111L142 119H121L111 111ZM169 94H214L211 111L201 119H181L172 111ZM153 99L161 97L169 99"
        />
        <path stroke="#28343f" strokeLinecap="round" strokeWidth="6" d="M133 102V106M190 102V106" />
        <path fill="#cf8258" d="M161 102L154 123L167 122Z" />
        <path
          stroke="#9f4b42"
          strokeWidth="3.5"
          strokeLinecap="round"
          fill="none"
          d={happy ? "M145 133Q161 149 179 132" : thinking ? "M149 136L174 134" : "M148 135Q161 141 176 134"}
        />
        <path fill="#f5d677" d="M99 122L104 128L100 136L94 128ZM219 123L224 129L219 136L214 129Z" />
      </g>
      <path fill="#086c67" d="M32 253L50 206L83 183L129 169L160 195L191 169L239 183L274 210L296 256Z" />
      <path fill="#f9f3e6" d="M125 170L161 194L193 170L181 256H141Z" />
      <path
        fill="#359484"
        d="M127 163L100 178L85 211L114 216L101 227L141 256L153 256ZM192 163L221 180L239 211L209 216L220 227L181 256L170 256Z"
      />
      <path fill="#135251" d="M52 204L32 256H101ZM250 197L297 256H230Z" />
      <path fill="#ffcd60" d="M126 165L160 230L192 165L187 184L164 239H156L133 185Z" />
      <path fill="#f9f5e6" d="M144 227H177V244H144Z" />
      <path fill="#283d53" d="M0 209L9 202H132L148 256H0Z" />
      <path fill="#43576a" d="M0 209H126L138 256H0Z" />
      <path fill="#dde1d6" d="M63 228L72 223L81 228V238L72 243L63 238Z" />
      <path fill="#edcb7b" d="M224 216H271L267 255H229Z" />
      <path fill="none" stroke="#edcb7b" strokeWidth="6" d="M269 223H284L279 239H267" />
      <text x="247" y="237" fill="#654830" fontSize="11" fontWeight="800" textAnchor="middle">
        #1
      </text>
      <text x="247" y="248" fill="#654830" fontSize="8" fontWeight="800" textAnchor="middle">
        BOSS
      </text>
    </svg>
  )
}

function questions(c: Company): Question[] {
  const item = c.products[0][0]
  const variant = (c.seed >>> 2) % 2
  const list: Question[] = [
    {
      title: "A tiny request",
      icon: MessageCircle,
      prompt:
        "Marketing wants a “tiny” change to " +
        item +
        " before lunch. It touches checkout. Your teammate calls it a two-minute fix. What do you do?",
      choices: [
        {
          answer: "Clarify the expected price, test a small change and agree on a rollback plan.",
          score: 25,
          note: "Good. You turned “tiny” into something we can test. Marketing and engineering can agree on what should happen.",
        },
        {
          answer: "Ship the change now. Lunch is a hard deadline.",
          score: 0,
          note: "Fast, but we’re gambling with every shopper’s cart. Agree on the expected result and check one example first.",
        },
        {
          answer: "Put it in the backlog and bring it up at the next planning meeting.",
          score: 10,
          note: "Tracking it helps. You could also learn why today matters and offer a small, reversible option.",
        },
      ],
    },
    {
      title: "The pull request",
      icon: Code2,
      prompt: variant
        ? "Alex wants this in " +
          c.repo +
          ". VIPs should pay the normal price minus " +
          c.discount +
          "%. Which review comment do you leave?"
        : "Alex changed the inventory check in " +
          c.repo +
          ". A shopper wants the last " +
          item +
          " on the shelf. What do you flag?",
      choices: variant
        ? [
            {
              answer: "The VIP path charges only the discount. Multiply the subtotal by 1 − rate.",
              score: 25,
              note:
                "Exactly. On $100, that change would charge $" +
                c.discount +
                " instead of $" +
                (100 - c.discount) +
                ". The finance team just exhaled.",
            },
            {
              answer: "Approve it. Math.round handles the money side.",
              score: 0,
              note: "Rounding is fine. The multiplier charges the discount itself, which is a very different sale.",
            },
            {
              answer: "Ask for a VIP test with a $100 cart before merging.",
              score: 10,
              note: "That would catch it. Explain the bad multiplier too, so Alex knows what the test should prove.",
            },
          ]
        : [
            {
              answer: "Allow equality. A quantity of one should pass when exactly one unit is in stock.",
              score: 25,
              note: "Exactly. Using <= lets us sell the last unit. A one-item cart is a great regression case.",
            },
            {
              answer: "Approve it. Strict comparisons avoid rounding errors.",
              score: 0,
              note: "Stock is counted in whole units. The strict comparison blocks a valid cart when quantity equals stock.",
            },
            {
              answer: "Request tests for low inventory before approving.",
              score: 10,
              note: "Sound instinct. Call out the equality case explicitly so a future test catches the actual defect.",
            },
          ],
    },
    {
      title: "The data exercise",
      icon: Database,
      prompt:
        "Finance needs the IDs of " +
        (c.seed % 2 ? "failed" : "paid") +
        " orders worth at least " +
        (2000 + (c.seed % 8) * 1000) +
        " cents, lowest ID first. Return only id. I brought a small orders table.",
      choices: [],
    },
    {
      title: "Your first page",
      icon: Radio,
      prompt:
        "The new checkout release is live. People can browse, but most payments fail. Your phone is buzzing and our CEO just typed “any updates?” for the third time.",
      choices: [
        {
          answer: "Acknowledge, pause releases, roll back the suspect change and verify recovery.",
          score: 25,
          note: "Good incident command. Restore checkout, confirm healthy orders and keep customers informed while the team investigates.",
        },
        {
          answer: "Study the stack trace until I can explain exactly why it failed.",
          score: 10,
          note: "Diagnosis is important. With most orders failing, a known-good rollback can limit the damage while you investigate.",
        },
        {
          answer: "Retry all failed payments, then ask Support to watch for duplicates.",
          score: 0,
          note: "Ambiguous payment results can lead to double charges. Confirm provider state and idempotency before any replay.",
        },
      ],
    },
  ]
  return list.map((q, i) => {
    const shift = (((c.seed >>> (i * 4)) % 3) + i) % 3
    return { ...q, choices: [...q.choices.slice(shift), ...q.choices.slice(0, shift)] }
  })
}

function TraceExercise({
  seed,
  current,
  decide,
}: {
  seed: number
  current?: Response
  decide: (value: Response) => void
}) {
  const { quantities, steps, explanation } = cartTrace(seed)
  const [values, setValues] = useState(["", "", "", ""])
  const [hint, setHint] = useState(0)
  const [mistake, setMistake] = useState({ index: -1, feedback: "" })
  const [attempts, setAttempts] = useState(0)
  const fields = useRef<Array<HTMLInputElement | null>>([])
  const points = Math.max(15, 25 - 5 * attempts)
  const hints = [
    "Start at 0. Each box holds the running total after the quantity above it has been processed.",
    "Pass 1 adds " +
      quantities[0] +
      ". The next quantity is " +
      quantities[1] +
      ", so the condition is false and the count stays the same.",
  ]
  return (
    <form
      className="iv-trace"
      onSubmit={(e) => {
        e.preventDefault()
        if (current) return
        const result = checkTrace(seed, values)
        if (result.index < 0) {
          decide({ answer: values.join(", "), score: points, note: explanation })
        } else {
          setAttempts((n) => n + 1)
          setMistake(result)
          fields.current[result.index]?.select()
        }
      }}
    >
      <pre className="iv-code">
        <span>{"const quantities = [" + quantities.join(", ") + "]"}</span>
        {"let count = 0\nfor (const qty of quantities) {\n  if (qty > 0) count += qty\n}"}
      </pre>
      <div className="iv-passes">
        {steps.map(({ qty, after }, i) => (
          <label key={i}>
            <span>Pass {i + 1}</span>
            <strong>qty = {qty}</strong>
            <input
              ref={(el) => {
                fields.current[i] = el
              }}
              aria-label={"Count after pass " + (i + 1)}
              aria-invalid={!current && mistake.index === i}
              type="text"
              inputMode="numeric"
              autoComplete="off"
              maxLength={2}
              value={current ? String(after) : values[i]}
              placeholder="?"
              disabled={!!current}
              onChange={(e) => {
                const next = e.currentTarget.value
                if (!/^\d{0,2}$/.test(next)) return
                setValues((v) => v.map((n, j) => (j === i ? next : n)))
                if (mistake.index >= 0) setMistake({ index: -1, feedback: "" })
              }}
            />
          </label>
        ))}
      </div>
      {!current && (
        <>
          {!!hint && (
            <p className="iv-hint" role="status">
              {hints[hint - 1]}
            </p>
          )}
          {mistake.feedback && (
            <div role="alert" className="iv-sql-error">
              {mistake.feedback} Try again for {points} points.
            </div>
          )}
          <div className="iv-actions">
            <button type="button" className="iv-hint-button" onClick={() => setHint((h) => (h + 1) % 3)}>
              <Lightbulb size={16} />
              {["Free hint", "Next hint", "Hide hint"][hint]}
            </button>
            <button
              type="button"
              className="iv-skip"
              onClick={() => decide({ answer: "Walkthrough", score: 0, note: explanation })}
            >
              Show solution · 0 pts
            </button>
            <button className="iv-main" disabled={values.some((v) => !v)} type="submit">
              <Check size={16} />
              Check trace
            </button>
          </div>
        </>
      )}
    </form>
  )
}

export function Interview({
  company: c,
  back,
  accept,
  intern = false,
}: {
  company: Company
  back: () => void
  accept: () => void
  intern?: boolean
}) {
  const [round, setRound] = useState(0),
    [results, setResults] = useState<Response[]>([])
  const [query, setQuery] = useState(sqlStarter),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [wrong, setWrong] = useState(0)
  const container = useRef<HTMLDivElement>(null)
  const total = results.reduce((sum, r) => sum + r.score, 0),
    passed = total >= 75
  const roundTitles = intern ? internRounds : engineerRounds
  const questionsForRole = intern
    ? internQuestions(c).map((q, i) => ({ ...q, icon: [GraduationCap, ListChecks, Code2, MessageCircle][i] }))
    : questions(c)
  const current = results[round],
    q = questionsForRole[round],
    complete = round === 4
  const floor = 2000 + (c.seed % 8) * 1000,
    status = c.seed % 2 ? "failed" : "paid"
  const answer =
    "SELECT id FROM orders WHERE status = '" + status + "' AND amount >= " + floor + " ORDER BY id;"
  const decide = (r: Response) => {
    setError("")
    setResults((prev) => (prev.length === round ? [...prev, r] : prev))
  }
  const restart = () => {
    setRound(0)
    setResults([])
    setQuery(sqlStarter)
    setError("")
    setWrong(0)
  }
  useEffect(() => {
    container.current?.scrollTo({ top: 0 })
  }, [round])
  useEffect(() => {
    if (current)
      container.current
        ?.querySelector(".iv-feedback")
        ?.scrollIntoView({ block: "nearest", behavior: "smooth" })
  }, [current])
  async function run() {
    if (busy || current) return
    setBusy(true)
    setError("")
    try {
      const res = await fetch("/api/interview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ seed: c.seed, query }),
      })
      const data = await res.json()
      if (!res.ok || data.error) {
        setError(data.error || "The test database is unavailable. Try again.")
        return
      }
      if (data.ok)
        decide({
          answer: query,
          score: Math.max(15, 25 - 5 * wrong),
          note: "IDs 2 and 8. All three datasets passed, including the exact threshold. Finance can retire that spreadsheet.",
        })
      else {
        setWrong((n) => n + 1)
        setError(
          "You returned " +
            (data.visible.length ? data.visible.join(", ") : "no rows") +
            ". " +
            (data.visible.join(",") === "2,8"
              ? "A hidden dataset failed. Use status and amount together."
              : "Expected 2, 8. Check the status and include the exact threshold.") +
            " Retry for up to " +
            Math.max(15, 20 - 5 * wrong) +
            " points.",
        )
      }
    } catch {
      setError("Couldn’t reach the interview database. Reconnect and try again.")
    } finally {
      setBusy(false)
    }
  }
  const snippet =
    (c.seed >>> 2) % 2
      ? "const rate = " + c.discount + " / 100\nreturn vip ? Math.round(subtotal * rate) : subtotal"
      : "function canReserve(stock, quantity) {\n  return quantity > 0 && quantity < stock\n}"
  const Icon = q?.icon || FileText
  return (
    <div className={intern ? "iv-screen iv-intern" : "iv-screen"} ref={container}>
      <div className="iv-stage">
        <div className="iv-top">
          <button type="button" onClick={back} className="iv-back">
            <ArrowLeft size={17} />
            Main menu
          </button>
          <div className="iv-chip">
            <Star size={15} fill="currentColor" />
            {total} / 100 pts
          </div>
        </div>
        <div className="iv-folder">
          <aside className="iv-panel">
            <div className="iv-eyebrow">{intern ? "Internship interview" : "Hiring panel"}</div>
            <div className="iv-photo">
              <Interviewer happy={complete ? passed : current?.score === 25} thinking={busy} />
            </div>
            <div className="iv-person">
              <h2>Sarah Park</h2>
              <p>Engineering manager</p>
            </div>
            <div className="iv-speech">
              {complete
                ? passed
                  ? intern
                    ? "Welcome to the team. I’ll introduce you to your mentor."
                    : "Welcome aboard. Your first meeting could have been an email."
                  : "Thanks for coming in. Want another go? I’ll pretend we just met."
                : current
                  ? current.score === 25
                    ? "That’s what I was looking for."
                    : current.score
                      ? "You’re on the right track."
                      : "Let’s unpack that one."
                  : intern
                    ? internPrompts[round]
                    : [
                        "We’re a small team. Even the office fern has two job titles.",
                        "You’re the last reviewer before this goes live. No pressure.",
                        "Take your time. My last candidate tried to open Excel.",
                        "It was a quiet Friday. Then someone said that out loud.",
                      ][round]}
            </div>
            <div className="iv-company">
              {c.name}
              <span>{c.sector}</span>
            </div>
          </aside>
          <main className="iv-paper">
            <div className="iv-pagehead">
              <div className="iv-eyebrow">
                <Icon size={15} />
                {complete ? "Hiring decision" : roundTitles[round]}
              </div>
              <span>{complete ? "FINAL" : "ROUND 0" + (round + 1) + " / 04"}</span>
            </div>
            <div className="iv-progress">
              {roundTitles.map((title, i) => (
                <span key={title} className={i < results.length ? "iv-done" : i === round ? "iv-here" : ""} />
              ))}
            </div>
            {complete ? (
              <div className="iv-result">
                <div className={"iv-stamp " + (passed ? "iv-good" : "")}>
                  {passed ? (intern ? "INTERN OFFER" : "HIRED") : "TRY AGAIN"}
                </div>
                <h1>
                  {passed
                    ? intern
                      ? "You got the internship!"
                      : "You got the job!"
                    : "One more practice run?"}
                </h1>
                <p>
                  {passed
                    ? intern
                      ? "Join " +
                        c.name +
                        " as a software engineering intern. Your first assignment is on Trello. Send Alex your questions on Slack and include an example you’ve tried."
                      : "Join " +
                        c.name +
                        " as a junior engineer. Your new team has a desk, a laptop and a suspiciously busy Trello board waiting."
                    : "You scored " +
                      total +
                      " out of 100. The hiring bar is 75. Review the feedback below and take another shot."}
                </p>
                <div className="iv-review">
                  {results.map((r, i) => (
                    <details key={i}>
                      <summary>
                        <span>{roundTitles[i]}</span>
                        <b>{r.score} / 25</b>
                      </summary>
                      <p>{r.note}</p>
                    </details>
                  ))}
                </div>
                <div className="iv-actions">
                  <button className="iv-light" onClick={restart}>
                    <RotateCcw size={16} />
                    Try again
                  </button>
                  {passed ? (
                    <button className="iv-main" onClick={accept}>
                      Accept offer <ArrowRight size={16} />
                    </button>
                  ) : (
                    <button className="iv-main" onClick={back}>
                      Main menu <ArrowRight size={16} />
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <>
                <h1>{q.title}</h1>
                <p className="iv-prompt">{q.prompt}</p>
                {!intern && round === 1 && (
                  <pre className="iv-code">
                    <span>+ {(c.seed >>> 2) % 2 ? "pricing.ts" : "inventory.ts"}</span>
                    {snippet}
                  </pre>
                )}
                {!intern && round === 3 && (
                  <div className="iv-signal">
                    <div>
                      <small>14:02</small>
                      <b>v2.8 deployed</b>
                    </div>
                    <div>
                      <small>14:03</small>
                      <b>Errors 0.2% → 82%</b>
                    </div>
                    <div>
                      <small>14:04</small>
                      <b>Database healthy</b>
                    </div>
                  </div>
                )}
                {round !== 2 ? (
                  <div className="iv-choices">
                    {q.choices.map((option, i) => {
                      const chosen = current?.answer === option.answer
                      return (
                        <button
                          key={i}
                          disabled={!!current}
                          className={
                            chosen
                              ? option.score === 25
                                ? "iv-correct"
                                : "iv-picked"
                              : current
                                ? "iv-quiet"
                                : ""
                          }
                          onClick={() => decide(option)}
                        >
                          <span>
                            {chosen ? option.score === 25 ? <Check size={17} /> : <X size={16} /> : "ABC"[i]}
                          </span>
                          {option.answer}
                        </button>
                      )
                    })}
                  </div>
                ) : intern ? (
                  <TraceExercise seed={c.seed} current={current} decide={decide} />
                ) : (
                  <div className="iv-sql">
                    <div className="iv-dataset">
                      <table aria-label="Sample orders">
                        <thead>
                          <tr>
                            <th>id</th>
                            <th>status</th>
                            <th>amount</th>
                          </tr>
                        </thead>
                        <tbody>
                          {[
                            [8, status, floor + 1],
                            [2, status, floor],
                            [5, status, floor - 1],
                            [3, status === "paid" ? "failed" : "paid", floor * 3],
                          ].map((row) => (
                            <tr key={row[0]}>
                              {row.map((v, i) => (
                                <td key={i}>{v}</td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      <textarea
                        aria-label="SQL query"
                        autoCapitalize="off"
                        autoCorrect="off"
                        spellCheck={false}
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        disabled={busy || !!current}
                        maxLength={400}
                        onKeyDown={(e) => {
                          if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
                            e.preventDefault()
                            void run()
                          }
                        }}
                      />
                    </div>
                    {error && (
                      <div className="iv-sql-error" role="alert">
                        {error}
                      </div>
                    )}
                    {!current && (
                      <div className="iv-actions">
                        <button
                          className="iv-light"
                          disabled={busy}
                          onClick={() =>
                            decide({
                              answer: "Passed",
                              score: 0,
                              note: "Use both conditions, including an inclusive comparison. " + answer,
                            })
                          }
                        >
                          Skip question
                        </button>
                        <button disabled={busy || !query.trim()} onClick={run} className="iv-main">
                          <Play size={14} fill="currentColor" />
                          {busy ? "Running…" : "Run query"}
                        </button>
                      </div>
                    )}
                  </div>
                )}
                {current ? (
                  <div className="iv-feedback" aria-live="polite">
                    <div className={current.score === 25 ? "iv-positive" : "iv-coach"}>
                      {current.score === 25 ? <CheckCircle2 size={18} /> : <CircleAlert size={18} />}
                      <b>+{current.score} points</b>
                    </div>
                    <p>{current.note}</p>
                    <button className="iv-main" onClick={() => setRound((i) => i + 1)}>
                      {round === 3 ? "See decision" : "Next round"}
                      <ArrowRight size={16} />
                    </button>
                  </div>
                ) : (
                  <div className="iv-foot">
                    <span>
                      {intern ? "Engineering intern" : "Junior engineer"} · {c.name}
                    </span>
                    <span>75 pts to pass</span>
                  </div>
                )}
              </>
            )}
          </main>
        </div>
      </div>
    </div>
  )
}
