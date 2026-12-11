import React, { useState } from "react"
import {
  Check,
  ArrowRight,
  ChevronRight,
  MessageSquare,
  BookOpen,
  GraduationCap,
  ArrowUpRight,
  Lightbulb,
  CheckCircle2,
  ClipboardList,
  Monitor,
  TriangleAlert,
  ArrowLeft,
  RotateCcw,
  Activity,
  ShieldCheck,
} from "lucide-react"
import type { Journal, Topic } from "../internship"
import { taskTutorials, practiceCases, type PracticeCase } from "./tutorials"
import "./intern.css"
import "./tutorials.css"
const days = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"]
const mornings = [
  "Welcome aboard! I’m Nina, your senior engineer. Press E at a desk to use it, or open Computer from the office. We’ll work on one checkout issue together. Start with the card I assigned to you.",
  "Today we’re following a shopper’s order. Replay the checkout request, then look behind the receipt in SQL. Keep the order number handy.",
  "Let’s pair. Tell me what happened in Slack and ask a specific question. Then we’ll read checkout.ts together before we change a line.",
  "Today you’re driving. I’ll review a small change on a branch. We’ll keep real store traffic on the current version while we compare both versions.",
  "Friday demo! A good handoff takes a minute. Show the evidence, say what’s still uncertain, and propose one concrete check before rollout.",
]
export function course(j: Journal) {
  const id = j.receipt?.id || "YOUR_ID",
    ms = j.target - 100
  return [
    {
      id: "scope",
      day: 1,
      title: "Scope a ticket",
      app: "Trello",
      tab: "board",
      intro:
        "A ticket records who owns a problem and how the team will know it’s fixed. Acceptance criteria are observable results. Read them before starting work.",
      do:
        "Open " +
        j.ticket +
        " · Checkout reliability. Check that you’re the assignee and change Status to In progress.",
      hint: "Look in Backlog on the left. Click the card with your name, set Status in its details, then close the card. The board is shared, so leave other cards alone.",
      q: "Which acceptance criterion could another engineer verify?",
      options: [
        "Make checkout feel faster.",
        "Retrying a request returns the same receipt without another charge.",
        "Spend the afternoon on checkout.",
      ],
      why: "A repeatable observation is a stronger definition of done than effort or a feeling.",
    },
    {
      id: "retry",
      day: 2,
      title: "Reproduce a retry",
      app: "Storefront",
      tab: "store",
      intro:
        "A payment can finish even when the shopper never sees a reply. Idempotency means repeating the same request has the same effect as making it once.",
      do: "Choose one item, click Place order, then Replay request on that receipt before you leave.",
      hint: "The receipt keeps the request key. Starting a new cart creates a new key. If you left the page, place another test order and replay that one.",
      q: "Why did replay return your original receipt?",
      options: [
        "The two clicks happened quickly.",
        "The cart contained the same product.",
        "The server recognized a previously used request key.",
      ],
      why: "A stable key lets the service recognize one intended purchase across retries.",
    },
    {
      id: "sql",
      day: 2,
      title: "Find the database row",
      app: "SQL console",
      tab: "sql",
      intro:
        "SELECT chooses the columns you want. FROM names the table. WHERE filters its rows. The trace connects a customer’s receipt to the request that produced it. Amounts here are in cents.",
      do:
        "Query orders for just #" +
        id +
        ". Return id, status, amount and trace. Compare the trace with the receipt.",
      hint: "SELECT id, status, amount, trace FROM orders WHERE id = " + id + ";",
      requires: !j.receipt ? "retry" : undefined,
      q: "Which lookup will still find this order during a sales rush?",
      options: [
        "Filter by its unique order ID.",
        "Read the most recent row.",
        "Pick any order with the same amount.",
      ],
      why: "Sorting by time can show another shopper’s order. The ID points to one specific purchase.",
    },
    {
      id: "mentor",
      day: 3,
      title: "Ask for help",
      app: "Slack",
      tab: "chat",
      intro:
        "A mentor can help faster when you include the goal, what you tried, what happened and a focused question. Share the least data needed to reproduce the issue.",
      do:
        "Send Nina Patel a direct message with order #" +
        id +
        ", your observation and a question. Write at least 25 characters and end the question with ?",
      hint:
        "In Direct messages choose Nina Patel. Try explaining what happened to #" +
        id +
        " on replay, then ask what could go wrong with a slow provider.",
      requires: !j.receipt ? "retry" : undefined,
      q: "What belongs in a follow-up when you’re blocked?",
      options: [
        "A complete dump of the customer database.",
        "A minimal example, the observed result and the decision you need.",
        "Just a message saying it’s broken.",
      ],
      why: "Specific questions make it easier for your mentor to help without exposing unrelated data.",
    },
    {
      id: "read",
      day: 3,
      title: "Trace a function",
      app: "GitHub",
      tab: "code",
      intro:
        "A timeout is how long checkout waits before giving up. A conditional expression picks one of two values. In condition ? A : B, a false condition picks B.",
      do: "Open checkout.ts on main. Trace a guest’s first attempt with attempts = 1 and vip = false. Come back with the timeout in milliseconds.",
      hint: "Do not edit the file yet. Follow the return expression. The retry condition is false on attempt one, so the extra wait is zero. Find the value of baseMs.",
      q: "What timeout does the original code give this guest, in ms?",
      why: "The first attempt uses the base deadline. Later attempts can add extra wait.",
    },
    {
      id: "test",
      day: 4,
      title: "Test a small change",
      app: "GitHub",
      tab: "code",
      intro:
        "A slightly longer deadline can help slow authorizations finish, but shoppers could wait longer. Compare the draft and live version on the same inputs. A smoke test checks common behavior quickly.",
      do:
        "In checkout.ts change only baseMs from " +
        ms +
        " to " +
        j.target +
        ". Run checks and Replay carts. Then commit the draft while it’s open.",
      hint: "Edit the number after const baseMs =. In GitHub, Open IDE lets you ask Patch to explain your selection with Ctrl+I. Replay carts and compare prices, reservations and timeouts. Commit your change and open a PR.",
      q: "What evidence supports the change?",
      options: [
        "One successful guest purchase.",
        "The editor shows no red text.",
        "All six carts gain 100 ms with unchanged prices and stock decisions.",
      ],
      why: "The replay separates the intended timing change from accidental effects on other policies.",
    },
    {
      id: "review",
      day: 4,
      title: "Request a code review",
      app: "GitHub",
      tab: "code",
      intro:
        "A commit records a change. A pull request (PR) lets teammates review the branch before it reaches the main codebase. Explain what you changed in the commit message.",
      do: j.pr
        ? "Open pull request #" + j.pr + " in GitHub. Select Request Nina’s review and read her response."
        : "Commit the tested change with Commit & open PR. Select Request Nina’s review. Leave the branch open.",
      hint: "If you left the editor before committing, repeat the +100 ms change on main. Use a message like “Allow 100 ms more for payment authorization”. Your mentor owns deployment.",
      q: "What changes in production after Nina approves the PR?",
      options: [
        "Nothing until the code is merged and deployed.",
        "Every checkout gets 100 ms more immediately.",
        "The live database is replaced with test data.",
      ],
      why: "Review, merge and deployment are separate decisions. Your internship ends at the review boundary.",
    },
    {
      id: "demo",
      day: 5,
      title: "Demo and hand off",
      app: "Slack",
      tab: "chat",
      intro:
        "Good demos connect a customer problem to a small change and a measurable result. Name the risks your tests could not settle. Leave the next engineer a specific follow-up.",
      do: "Review your evidence, add one next step and share your demo with the simulated team.",
      hint: "Which signal would change if the longer deadline made shoppers wait too long? Consider checkout latency, errors or abandoned carts.",
      why: "Your demo and evidence are saved in Slack and on the card. See your inbox for Sarah’s final review.",
    },
  ] as const
}
export function Nina() {
  return (
    <svg className="nina" viewBox="0 0 100 100" role="img" aria-label="Nina Patel">
      <path fill="#a6d8cb" d="M0 0h100v100H0z" />
      <path fill="#81bcaf" d="M0 100V64l57-52 43 21v67z" />
      <path fill="#302334" d="M18 63l4-34 13-10 2-10 9-6 14 1 8 9-1 7 12 12 4 34-17 10-31-1z" />
      <path fill="#0b7169" d="M8 100l8-17 25-11h19l25 10 8 18z" />
      <path fill="#894d38" d="M41 62h19v16L50 88l-9-10z" />
      <path fill="#be7754" d="M26 39l14-13 30 7 4 19-5 14-12 8H42L29 64z" />
      <path fill="#99523e" d="M59 31l11 2 4 19-5 14-12 8H45l15-8 6-17z" />
      <path fill="#2c2230" d="M24 46l2-18 14-9 22 1 12 8 3 16-18-7-16-9-8 10z" />
      <path stroke="#23263a" strokeWidth="3.6" fill="none" d="M27 44h19v12H28zM53 44h19v12H54zM46 48h7" />
      <path stroke="#222533" strokeWidth="3.5" d="M38 47v6m24-6v6" />
      <path stroke="#fffbeb" strokeWidth="2.4" d="M44 63l6 2 6-2" fill="none" />
      <path fill="#ffcc4d" d="M23 58h5v7h-5zm49 0h5v7h-5z" />
      <path fill="#fffbea" d="M38 73l12 13-12 1-6-10zm23 0L50 86l12 1 5-10z" />
      <path fill="none" stroke="#ffd559" strokeWidth="3" d="M33 77l14 23m20-23-13 23" />
    </svg>
  )
}
export function Mentor({ state: s, go, act }: any) {
  const j: Journal = s.journal,
    [choice, set] = useState("today"),
    [step, tour] = useState(-1)
  const stops = [
    [
      "Get your bearings",
      "Walk with WASD. Move the mouse to look. Hold Alt to use the cursor. On touchscreens, move with the left stick and drag on the right to look. Press E at your desk or choose Computer. Back to office lets you stand up without losing your place.",
    ],
    [
      "Find your team",
      "Trello holds our work. I assigned you " +
        j.ticket +
        " to investigate payment retries. You’ll find me in Slack under Direct messages. Try Q in the office for a quick team callout.",
    ],
    [
      "Follow a real request",
      "Shop in the storefront to create a test order. The SQL console reads that same database. Match the receipt to a row, then use its trace to follow the request in Service logs.",
    ],
    [
      "Change code safely",
      "On GitHub, work on a branch. You can replay sample carts without charging anyone. I’ll review your pull request and handle production. Your last task is a Friday demo, not an on-call shift.",
    ],
    [
      "Set your own pace",
      "The board on the back wall tracks five workdays. Every day starts with my briefing. Your progress saves after each task, and I’ll check in halfway. Click the day counter or Internship in your desktop to return to the guide.",
    ],
  ]
  const items = course(j),
    l = items.find((x) => x.id === j.focus)!
  const text = j.finished
    ? "You finished your first week. Show a teammate the receipt, the branch and one thing the tests cannot prove. Your demo is in Slack and your review is in your inbox."
    : choice === "today"
      ? mornings[j.day - 1]
      : choice === "hint"
        ? l.hint
        : choice === "why"
          ? l.intro
          : "Use WASD to walk. Move the mouse to look. Hold Alt to use the cursor. On touchscreens, drag on the right to look. Press E near a desk or choose Computer. Open Internship for your guide, step-by-step tutorials and practice incidents."
  return (
    <div className="mentor-talk">
      <div className="mentor-profile">
        <Nina />
        <div>
          <strong>Nina Patel</strong>
          <small>Senior engineer · Your mentor</small>
        </div>
      </div>
      {step >= 0 ? (
        <>
          <div className="learn-cap">Office tour · {step + 1} / 5</div>
          <h3>{stops[step][0]}</h3>
          <p>{stops[step][1]}</p>
          <div className="mentor-questions">
            <button onClick={() => tour(step - 1)}>Back</button>
            {step < 4 ? (
              <button className="learn-go" onClick={() => tour(step + 1)}>
                Next stop <ArrowRight size={15} />
              </button>
            ) : (
              <button className="learn-go" onClick={() => go("internship")}>
                Start first-week guide <ArrowRight size={15} />
              </button>
            )}
          </div>
        </>
      ) : (
        <>
          <p key={choice}>{text}</p>
          {!j.finished && (
            <div className="mentor-questions">
              {[
                ["today", "What’s on today?"],
                ["hint", "Give me a hint"],
                ["why", "Why this task?"],
                ["game", "How do I play?"],
              ].map(([k, label]) => (
                <button key={k} aria-pressed={choice === k} onClick={() => set(k)}>
                  {label}
                </button>
              ))}
            </div>
          )}
          <div className="mentor-questions">
            <button className="learn-go" onClick={() => tour(0)}>
              Take the office tour <ArrowRight size={16} />
            </button>
            <button onClick={() => go("internship")}>
              {j.finished ? "View your review" : "Open first-week guide"}
            </button>
          </div>
        </>
      )}
    </div>
  )
}
export function GuideStrip({ state: s, go, open, tab }: any) {
  const j: Journal = s.journal,
    items = course(j)
  const l =
    items.find((x) => x.tab === tab && !j.evidence[x.id] && !j.done.includes(x.id)) ||
    items.find((x) => x.tab === tab && !j.done.includes(x.id)) ||
    items.find((x) => x.id === j.focus)!
  const [hint, show] = useState(false)
  const guidance = tab === "code" && j.evidence.test && !j.evidence.review ? items[6] : l
  return (
    <div className="guide-strip">
      <button onClick={() => open("mentor")} title="Talk to Nina">
        <Nina />
      </button>
      <div>
        <strong>
          Day {j.day} · {guidance.title}
        </strong>
        <span>
          {j.finished
            ? "First week complete. Your review is ready."
            : j.evidence[guidance.id]
              ? "Practice verified. Return to the guide for your knowledge check."
              : j.coaching[guidance.id] || guidance.do}
        </span>
        {hint && <code>{guidance.hint}</code>}
      </div>
      <button onClick={() => show(!hint)}>{hint ? "Hide hint" : "Hint"}</button>
      <button onClick={() => go("internship")}>
        Guide <ArrowRight size={14} />
      </button>
    </div>
  )
}

type LibrarySection = "tasks" | "practice"
function topOfGuide() {
  document.querySelector('.os-scroll[data-app="internship"]')?.scrollTo(0, 0)
}

function Exercise({
  item,
  index,
  next,
  complete,
}: {
  item: PracticeCase
  index: number
  next: () => void
  complete: () => void
}) {
  const [stage, setStage] = useState(0)
  const [hint, setHint] = useState("")
  const [mistake, setMistake] = useState("")
  const change = (step: number) => {
    setHint("")
    setMistake("")
    setStage(step)
    if (step === 4) complete()
  }
  const correct = stage === 1 ? item.fix : item.proof
  const answers =
    stage === 1
      ? [...item.alternatives]
      : [
          item.weak,
          [
            "Close the incident as soon as the first health check passes.",
            "A short recovery can be misleading. Confirm the affected service is working and allow 20 simulated seconds of healthy checks.",
          ],
        ]
  answers.splice((index * 2 + stage) % 3, 0, correct)
  const stageLabels = ["Respond", "Repair", "Verify", "Resolve"]
  return (
    <article className="learn-work tutor-case" aria-label={item.title}>
      <div className="learn-cap">
        <ShieldCheck size={15} /> Training only · Case {index + 1}
      </div>
      <h2>{item.title}</h2>
      <ol className="tutor-stages" aria-label="Practice steps">
        {stageLabels.map((name, i) => (
          <li
            key={name}
            aria-current={stage === i ? "step" : undefined}
            className={i < stage ? "is-done" : ""}
          >
            {i < stage ? <Check size={12} /> : i + 1} {name}
          </li>
        ))}
      </ol>
      <div className={"tutor-page" + (stage > 2 ? " tutor-healthy" : "")}>
        {stage < 3 ? <TriangleAlert size={18} /> : <CheckCircle2 size={18} />}
        <div>
          <b>{stage === 4 ? "Resolved" : stage === 3 ? "Stable for 20s" : item.page}</b>
          <p>
            {stage < 2
              ? item.impact
              : stage === 2
                ? item.observation
                : stage === 3
                  ? "The practice clock has advanced through 20 simulated seconds of healthy checks."
                  : item.page}
          </p>
        </div>
      </div>
      <div aria-live="polite" aria-atomic="true" className="tutor-dialogue">
        {stage === 0 ? (
          <>
            <h3>Take the page</h3>
            <p>
              In Incidents, choose Acknowledge within five simulated minutes to let the team know you’re
              leading. An unclaimed page escalates to the team. Here you can take your time.
            </p>
          </>
        ) : stage === 1 ? (
          <>
            <h3>Trace what failed</h3>
            <p>
              Share the customer impact in Response notes. Use Internal note for the team or Storefront update
              for shoppers. Then check Service logs.
            </p>
            <pre className="tutor-log">{item.log}</pre>
            <p>{item.clue}</p>
            <h3>Which action would help?</h3>
            <p className="learn-muted">{item.step}</p>
          </>
        ) : stage === 2 ? (
          <>
            <h3>
              <CheckCircle2 size={17} /> {item.fix[0]}
            </h3>
            <p>{item.fix[1]}</p>
            <h3>What would confirm recovery?</h3>
          </>
        ) : stage === 3 ? (
          <>
            <h3>Check the original symptom</h3>
            <p>{item.proof[1]}</p>
            <p>
              Return to Incidents and look for Stable for 20s. A probe is an automatic service check. If
              another probe fails, the countdown resets. Share the recovery with the team before closing.
            </p>
          </>
        ) : (
          <>
            <h3>Practice complete</h3>
            <p>
              {item.fix[0]} was the right response. {item.proof[0]}
            </p>
            <div className="learn-takeaway">
              <b>Prevent a repeat</b>
              <p>{item.followUp}</p>
            </div>
            <p>
              On a shift, record the cause and a preventive action in Blameless retrospective. File report
              &amp; create ticket sends the follow-up to Trello.
            </p>
          </>
        )}
      </div>
      {stage === 0 ? (
        <button className="learn-go" onClick={() => change(1)}>
          Acknowledge page <ArrowRight size={15} />
        </button>
      ) : stage === 1 || stage === 2 ? (
        <div className="learn-quiz tutor-choices">
          {answers.map((option, i) => (
            <button
              className="learn-option"
              key={option[0]}
              aria-pressed={mistake === option[0]}
              onClick={() => {
                if (option === correct) change(stage + 1)
                else {
                  setMistake(option[0])
                  setHint(option[1])
                }
              }}
            >
              <span>{"ABC"[i]}</span>
              {option[0]}
            </button>
          ))}
          <div role="status">
            {hint && (
              <div className="learn-feedback">
                <b>Nina’s hint · Try again</b>
                <p>{hint}</p>
              </div>
            )}
          </div>
        </div>
      ) : stage === 3 ? (
        <button className="learn-go" onClick={() => change(4)}>
          Resolve practice incident <CheckCircle2 size={15} />
        </button>
      ) : (
        <div className="tutor-actions">
          <button className="learn-go" onClick={next}>
            Next case <ArrowRight size={15} />
          </button>
          <button className="learn-aux" onClick={() => change(0)}>
            <RotateCcw size={14} /> Practice again
          </button>
        </div>
      )}
    </article>
  )
}

function TutorialLibrary({
  state: s,
  go,
  section,
  choose,
  back,
}: {
  state: any
  go: (tab: string) => void
  section: LibrarySection
  choose: (section: LibrarySection) => void
  back: (topic?: Topic) => void
}) {
  const j: Journal = s.journal
  const items = course(j)
  const cases = practiceCases(j.target - 100)
  const key = "intern-practice:v1:" + (s.ide?.workspace || [s.company.seed, s.user, j.ticket].join(":"))
  const [finished, setFinished] = useState<string[]>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(key) || "[]")
      return cases.filter((c) => Array.isArray(saved) && saved.includes(c.id)).map((c) => c.id)
    } catch {
      return []
    }
  })
  const [task, setTask] = useState(j.focus)
  const [caseId, setCase] = useState(() => cases.find((c) => !finished.includes(c.id))?.id || cases[0].id)
  const practice = section === "practice"
  const list = practice ? cases : items
  const lesson = items.find((l) => l.id === task)!
  const index = cases.findIndex((c) => c.id === caseId)
  const active = practice ? caseId : task
  const done: readonly string[] = practice ? finished : j.done
  const select = (id: string) => {
    if (practice) setCase(id)
    else setTask(id as Topic)
    topOfGuide()
  }
  const completed = () => {
    if (finished.includes(caseId)) return
    const progress = [...finished, caseId]
    setFinished(progress)
    try {
      localStorage.setItem(key, JSON.stringify(progress))
    } catch {
      /* In-memory progress is still available. */
    }
  }
  const prereq = "requires" in lesson && lesson.requires
  return (
    <div className="learn tutor">
      <div className="learn-heading">
        <div>
          <div className="learn-cap">
            <BookOpen size={15} /> Internship / Nina’s handbook
          </div>
          <h1>Tutorial library</h1>
        </div>
        <button className="learn-aux" onClick={() => back()}>
          <ArrowLeft size={15} /> First-week guide
        </button>
      </div>
      <nav aria-label="Tutorial categories" className="tutor-tabs">
        <button aria-pressed={!practice} onClick={() => choose("tasks")}>
          <ClipboardList size={16} /> First-week tasks
        </button>
        <button aria-pressed={practice} onClick={() => choose("practice")}>
          <Activity size={16} /> Incident practice
        </button>
      </nav>
      <div className="tutor-context">
        {practice ? <ShieldCheck size={18} /> : <BookOpen size={17} />}
        <span>
          {practice
            ? "Practice at your own pace. These cases never page anyone, change your store or affect your internship. Progress stays in this browser."
            : "Preview any lesson or open the matching tool to work on your own assignment. Nina records your progress in the first-week guide."}
        </span>
      </div>
      <div className="learn-layout">
        <nav
          className="learn-list tutor-index"
          aria-label={practice ? "Practice cases" : "Task walkthroughs"}
        >
          <header>
            <b>{practice ? "Cases" : "Tasks"}</b>
            <strong>
              {done.length} / {list.length} complete
            </strong>
          </header>
          <div className="learn-track">
            {list.map((x) => (
              <i key={x.id} className={done.includes(x.id) ? "learn-filled" : ""} />
            ))}
          </div>
          {list.map((x, i) => (
            <button
              key={x.id}
              onClick={() => select(x.id)}
              aria-current={x.id === active ? "page" : undefined}
              className={x.id === active ? "learn-active" : ""}
            >
              <span className={done.includes(x.id) ? "learn-mark" : ""}>
                {done.includes(x.id) ? <Check aria-label="Complete" size={13} /> : i + 1}
              </span>
              {x.title}
              <ChevronRight size={13} />
            </button>
          ))}
          <select
            aria-label={practice ? "Choose a practice case" : "Choose a task"}
            value={active}
            onChange={(e) => select(e.target.value)}
          >
            {list.map((x, i) => (
              <option key={x.id} value={x.id}>
                {i + 1}. {x.title}
                {done.includes(x.id) ? " ✓" : ""}
              </option>
            ))}
          </select>
        </nav>
        {practice ? (
          <Exercise
            key={caseId}
            item={cases[index]}
            index={index}
            complete={completed}
            next={() => select(cases[(index + 1) % cases.length].id)}
          />
        ) : (
          <article key={lesson.id} className="learn-work tutor-task">
            <div className="learn-cap">
              {days[lesson.day - 1]} · {lesson.id === "demo" ? "First-week guide" : lesson.app}
            </div>
            <h2>{lesson.title}</h2>
            <p>{lesson.intro}</p>
            <ol className="tutor-steps">
              {taskTutorials(j)[lesson.id].map((step, i) => (
                <li key={step}>
                  <span>{i + 1}</span>
                  <div>
                    {step}
                    {lesson.id === "sql" && i === 1 && <pre className="tutor-log">{lesson.hint}</pre>}
                  </div>
                </li>
              ))}
            </ol>
            {j.evidence[lesson.id] && (
              <div className="learn-evidence">
                <CheckCircle2 size={17} />
                {j.evidence[lesson.id]}
              </div>
            )}
            <div className="tutor-actions">
              {prereq ? (
                <button className="learn-go" onClick={() => select("retry")}>
                  Start with the retry <ArrowRight size={15} />
                </button>
              ) : (
                lesson.id !== "demo" && (
                  <button className="learn-go" onClick={() => go(lesson.tab)}>
                    Open {lesson.app} <ArrowUpRight size={15} />
                  </button>
                )
              )}
              <button
                className={lesson.id === "demo" ? "learn-go" : "learn-aux"}
                onClick={() => back(lesson.id)}
              >
                Go to lesson <ArrowRight size={15} />
              </button>
            </div>
          </article>
        )}
      </div>
    </div>
  )
}

export function Internship({ state: s, go, act, open }: any) {
  const j: Journal = s.journal
  const items = course(j),
    index = items.findIndex((x) => x.id === j.focus)
  const l = items[index],
    ready = j.evidence[l.id] || l.id === "read",
    done = j.done.includes(j.focus)
  const [feedback, set] = useState(""),
    [answer, write] = useState(""),
    [note, reflect] = useState(""),
    [pending, lock] = useState(false)
  const [library, showLibrary] = useState<LibrarySection | null>(null)
  const focus = async (topic: Topic) => {
    set("")
    write("")
    try {
      await act("intern.focus", { topic })
    } catch {}
  }
  const submit = async (value?: number) => {
    if (pending) return
    lock(true)
    try {
      const r = await act("intern.answer", { topic: l.id, answer: value, note })
      if (r.passed) {
        write("")
        set("")
        document.querySelector(".os-scroll")?.scrollTo(0, 0)
      } else set(r.feedback)
    } catch (e: any) {
      set(e.message)
    } finally {
      lock(false)
    }
  }
  const prerequisite = "requires" in l && l.requires ? items.find((x) => x.id === l.requires) : undefined
  const finished = j.finished
  if (library)
    return (
      <TutorialLibrary
        state={s}
        go={go}
        section={library}
        choose={showLibrary}
        back={(topic) => {
          showLibrary(null)
          topOfGuide()
          if (topic && topic !== j.focus) void focus(topic)
        }}
      />
    )
  return (
    <div className="learn">
      <div className="learn-heading">
        <div>
          <div className="learn-cap">{s.company.name} / Engineering internship</div>
          <h1>{finished ? "First week complete" : "Your first week"}</h1>
        </div>
        <div className="tutor-actions">
          <button className="learn-go" onClick={() => showLibrary("tasks")}>
            <BookOpen size={16} /> Tutorial library
          </button>
          <button className="learn-aux" onClick={() => go("office")}>
            <Monitor size={16} /> Visit office
          </button>
        </div>
      </div>
      <div className="learn-intro">
        <Nina />
        <div>
          <b>
            Nina Patel <span>Senior engineer · {finished ? "Final check-in" : days[j.day - 1]}</span>
          </b>
          <p>
            {finished
              ? "You followed a customer request all the way to a reviewed change. You left the release decision with the team. That’s good engineering."
              : mornings[j.day - 1]}
          </p>
        </div>
        <button onClick={() => open("mentor")}>
          <MessageSquare size={16} />
          Ask Nina
        </button>
      </div>
      <div className="learn-layout">
        <section className="learn-list">
          <header>
            <b>Week 01</b>
            <strong>{j.done.length} / 8 lessons</strong>
          </header>
          <div className="learn-track">
            {items.map((x) => (
              <i className={j.done.includes(x.id) ? "learn-filled" : ""} key={x.id} />
            ))}
          </div>
          {items.map((item, i) => (
            <React.Fragment key={item.id}>
              {item.day !== items[i - 1]?.day && (
                <h3>
                  Day {item.day} · {days[item.day - 1]}
                </h3>
              )}
              <button className={l.id === item.id ? "learn-active" : ""} onClick={() => focus(item.id)}>
                <span className={j.done.includes(item.id) ? "learn-mark" : ""}>
                  {j.done.includes(item.id) ? <Check size={13} /> : i + 1}
                </span>
                {item.title}
                {j.evidence[item.id] && !j.done.includes(item.id) ? (
                  <i title="Ready for knowledge check" />
                ) : (
                  <ChevronRight size={13} />
                )}
              </button>
            </React.Fragment>
          ))}
        </section>
        <section className="learn-work" key={l.id}>
          <div className="learn-cap">
            {l.id === "demo" ? "Intern showcase" : "Lesson 0" + (index + 1) + " / 08"} · {l.app}
          </div>
          <h2>{l.title}</h2>
          <p>{l.intro}</p>
          {l.id !== "demo" ? (
            <>
              <div className="learn-task">
                <div className="learn-cap">
                  <ClipboardList size={14} />
                  Hands-on task
                </div>
                <p>{l.do}</p>
                {prerequisite ? (
                  <button className="learn-aux" onClick={() => focus(prerequisite.id)}>
                    First, {prerequisite.title.toLowerCase()} <ArrowRight size={15} />
                  </button>
                ) : (
                  <button className="learn-go" onClick={() => go(l.tab)}>
                    Open {l.app}
                    <ArrowUpRight size={16} />
                  </button>
                )}
                <details>
                  <summary>
                    <Lightbulb size={15} />
                    Show a hint
                  </summary>
                  <code>{l.hint}</code>
                </details>
              </div>
              {j.evidence[l.id] ? (
                <div className="learn-evidence">
                  <CheckCircle2 size={17} />
                  {j.evidence[l.id]}
                </div>
              ) : (
                j.coaching[l.id] && <p role="status">{j.coaching[l.id]}</p>
              )}
              {done ? (
                <div className="learn-takeaway">
                  <b>What you learned</b>
                  <p>{l.why}</p>
                </div>
              ) : (
                <div className="learn-quiz">
                  <div className="learn-cap">Knowledge check</div>
                  <h4>{l.q}</h4>
                  {!ready ? (
                    <p className="learn-muted">
                      Complete the task in {l.app} to unlock this check. Nina verifies your work
                      automatically.
                    </p>
                  ) : l.id === "read" ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault()
                        void submit(+answer)
                      }}
                    >
                      <input
                        type="number"
                        min={0}
                        required
                        aria-label="Timeout in milliseconds"
                        placeholder="Milliseconds"
                        value={answer}
                        onChange={(e) => write(e.target.value)}
                      />
                      <button disabled={pending} className="learn-go">
                        Check answer
                      </button>
                    </form>
                  ) : (
                    l.options.map((option, i) => (
                      <button
                        disabled={pending}
                        className="learn-option"
                        key={option}
                        onClick={() => submit(i)}
                      >
                        <span>{"ABC"[i]}</span>
                        {option}
                      </button>
                    ))
                  )}
                </div>
              )}
            </>
          ) : (
            <>
              {finished ? (
                <div className="learn-evidence">
                  <GraduationCap size={19} />
                  Engineering internship complete · {s.user} · 800 pts
                </div>
              ) : (
                <p>{l.do}</p>
              )}
              <div className="learn-demo">
                <b>{j.ticket} · Checkout reliability</b>
                <p>
                  {j.receipt
                    ? "Replaying order #" + j.receipt.id + " returned one receipt."
                    : "Receipt pending."}{" "}
                  {j.evidence.sql || ""}
                </p>
                <p>
                  {j.evidence.test || "Six-cart comparison pending."}{" "}
                  {j.evidence.review || "Code review pending."}
                </p>
                {finished && (
                  <p>
                    <b>Your next check</b>
                    <br />
                    {j.reflection}
                  </p>
                )}
              </div>
              {finished ? (
                <>
                  <p>{l.why}</p>
                  <button className="learn-go" onClick={() => go("inbox")}>
                    Read your review <ArrowRight size={16} />
                  </button>
                </>
              ) : j.done.length < 7 ? (
                <button
                  className="learn-aux"
                  onClick={() => focus(items.find((x) => !j.done.includes(x.id))!.id)}
                >
                  Continue the first seven lessons <ArrowRight size={15} />
                </button>
              ) : (
                <>
                  <label htmlFor="demo-note">What risk would you check before rollout?</label>
                  <textarea
                    id="demo-note"
                    maxLength={500}
                    value={note}
                    onChange={(e) => reflect(e.target.value)}
                    placeholder="I would measure… because…"
                  />
                  <p className="learn-muted">
                    25–500 characters. This will post your demo in simulated Slack #engineering and close{" "}
                    {j.ticket}.
                  </p>
                  <button
                    disabled={pending || note.trim().length < 25}
                    className="learn-go"
                    onClick={() => submit()}
                  >
                    Present demo <ArrowRight size={16} />
                  </button>
                </>
              )}
            </>
          )}
          {feedback && (
            <div role="status" className="learn-feedback">
              <b>From Nina</b>
              <p>{feedback}</p>
            </div>
          )}
          {done && l.id !== "demo" && (
            <button
              className="learn-aux"
              onClick={() => focus(items.find((x) => !j.done.includes(x.id))?.id || "demo")}
            >
              Continue <ArrowRight size={14} />
            </button>
          )}
        </section>
      </div>
      <div className="learn-footer">
        <BookOpen size={15} />
        <span>Want to see how the team handles outages? Try a case with Nina. Your store stays online.</span>
        <button
          className="learn-aux"
          onClick={() => {
            showLibrary("practice")
            topOfGuide()
          }}
        >
          Incident practice <ArrowRight size={14} />
        </button>
      </div>
    </div>
  )
}
