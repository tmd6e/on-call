import type { createRepo } from "./repo.ts"
import type { createTeam } from "./team.ts"
type Repo = ReturnType<typeof createRepo>
type Team = ReturnType<typeof createTeam>
export const topics = ["scope", "retry", "sql", "mentor", "read", "test", "review", "demo"] as const
export type Topic = (typeof topics)[number]
export type Journal = {
  day: number
  ticket: string
  target: number
  focus: Topic
  done: Topic[]
  evidence: Partial<Record<Topic, string>>
  pending?: { id: number; trace: string }
  receipt?: { id: number; trace: string }
  pr?: number
  sha?: string
  tries: Partial<Record<Topic, number>>
  coaching: Partial<Record<Topic, string>>
  reflection?: string
  finished?: number
}
export function enroll(team: Team, user: string, timeout: number, now: number): Journal {
  const ticket = team.internCard(user, timeout, now)
  return {
    day: 1,
    ticket,
    target: timeout + 100,
    focus: "scope",
    done: [],
    evidence: {},
    tries: {},
    coaching: {},
  }
}
function isPatch(old: Record<string, string>, files: Record<string, string>, target: number) {
  const compact = (v: string) => v.replace(/\s+/g, "").replace(/;/g, "")
  const expected = old["checkout.ts"].replace(/const baseMs\s*=\s*\d+/, "const baseMs = " + target)
  return (
    compact(files["checkout.ts"] || "") === compact(expected) &&
    ["pricing.ts", "inventory.ts"].every((f) => files[f] === old[f])
  )
}
function sameOrder(j: Journal, text: string) {
  return (
    !!j.receipt && (new RegExp("\\b" + j.receipt.id + "\\b").test(text) || text.includes(j.receipt.trace))
  )
}
export function observe(j: Journal, user: string, type: string, b: any, r: any, team: Team, repo: Repo) {
  if (j.finished) return
  const evidence = j.evidence
  if (type === "team.update" && b.id === j.ticket) {
    const t = team.snapshot(user).tickets.find((t) => t.id === j.ticket)
    if (t?.assignee === user && t.status === "In progress")
      evidence.scope = t.id + " · Assigned to you and moved to In progress."
    else if (!evidence.scope)
      j.coaching.scope = "Check both fields. Your own card needs your name and the In progress status."
  }
  if (type === "business.order" && r.status !== "failed" && !j.receipt) {
    if (!r.replayed) {
      j.pending = { id: r.id, trace: r.trace }
      j.coaching.retry = "Receipt #" + r.id + " is ready. Replay this request before leaving the checkout."
    } else if (j.pending && r.id === j.pending.id && r.trace === j.pending.trace) {
      j.receipt = j.pending
      evidence.retry = "Order #" + r.id + " · The second request returned the same receipt and trace."
    }
  }
  if (type === "business.sql" && j.receipt && r.rows && !evidence.sql) {
    const found = r.rows.find((row: any) => row.id === j.receipt!.id && row.trace === j.receipt!.trace)
    if (r.rows.length === 1 && found && typeof found.status === "string" && typeof found.amount === "number")
      evidence.sql =
        "Matched #" + found.id + " · " + found.status + " · " + found.amount + " cents · " + found.trace
    else
      j.coaching.sql =
        "Return just your receipt. Include id, status, amount and trace, then filter on the order ID."
  }
  if (type === "team.send" && b.channel === "dm:Nina Patel" && j.receipt && !evidence.mentor) {
    if (sameOrder(j, b.text) && b.text.includes("?") && b.text.trim().length >= 25)
      evidence.mentor = "You brought Nina a specific order and a question."
    else
      j.coaching.mentor =
        "Add your order number or trace, what you saw and a question ending in a question mark."
  }
  if (type === "repo.check" && !evidence.test) {
    const original = repo.snapshot().files
    if (!r.checks?.every((v: any) => v.passed))
      j.coaching.test = "Open the failed checks. Fix the first error, then rerun the carts."
    else if (!b.replay)
      j.coaching.test = "The smoke checks passed. Now compare the draft against production with Replay carts."
    else if (
      !isPatch(original, { ...original, ...b.files }, j.target) ||
      r.replay?.length !== 6 ||
      !r.replay.every(
        (v: any) =>
          v.draft.timeoutMs === v.live.timeoutMs + 100 &&
          v.live.allowed === v.draft.allowed &&
          v.live.total === v.draft.total,
      )
    )
      j.coaching.test =
        "Change only the number after const baseMs to " +
        j.target +
        ". Every replay should gain 100 ms with price and stock unchanged."
    else evidence.test = "Six carts passed. Each gained 100 ms without changing totals or reservations."
  }
  if (type === "repo.commit" || type === "repo.request") {
    const repoState = repo.snapshot()
    const pr = repoState.prs.find((pr) => pr.id === (r.pr || b.id) && pr.author === user)
    if (!pr) return
    if (isPatch(repoState.files, pr.files, j.target) && pr.checks.every((c) => c.passed)) {
      j.pr = pr.id
      j.sha = pr.sha
      if (pr.reviews.some((x) => x.author === "Nina Patel" && x.decision === "approve"))
        evidence.review = "PR #" + pr.id + " · Nina approved " + pr.sha + ". Production is unchanged."
      else j.coaching.review = "Open pull request #" + pr.id + " and select Request Nina’s review."
    } else
      j.coaching.review =
        "That branch is outside the agreed scope. Keep the change to baseMs and run the carts again."
  }
}
const correct: Partial<Record<Topic, number>> = { scope: 1, retry: 2, sql: 0, mentor: 1, test: 2, review: 0 }
const hints: Partial<Record<Topic, string>> = {
  scope: "Make the outcome observable. A teammate should be able to tell whether the work is finished.",
  retry: "A new request key describes a separate purchase, even if the shopper and cart match.",
  sql: "A busy store creates orders continuously. An exact identifier stays tied to one purchase.",
  mentor: "Give the other person enough evidence to reproduce the behavior and one decision to help with.",
  read: "Trace the first guest attempt. attempts > 1 is false and no retry time is added. Read the launch value of baseMs in the main branch.",
  test: "The CI checks cover a few examples. Compare the draft with production across all six carts to see what else changed.",
  review: "Approval means the change has been reviewed. A merge and a deployment are separate decisions.",
}
export function internAction(
  j: Journal,
  type: string,
  b: any,
  user: string,
  team: Team,
  repo: Repo,
  now: number,
) {
  const topic = b.topic as Topic
  if (!topics.includes(topic)) throw Error("Choose a lesson.")
  if (type === "intern.focus") {
    j.focus = topic
    return {}
  }
  if (type !== "intern.answer") throw Error("Unknown internship action.")
  if (j.done.includes(topic)) return { passed: true }
  if (topic === "demo") {
    if (j.done.length !== 7 || !j.receipt || !j.pr)
      throw Error("Finish the seven practical lessons before presenting.")
    const pr = repo.snapshot().prs.find((p) => p.id === j.pr)
    if (
      !pr ||
      pr.status !== "open" ||
      pr.sha !== j.sha ||
      !pr.reviews.some((x) => x.author === "Nina Patel" && x.decision === "approve")
    )
      throw Error("Request Nina’s approval on your current open branch first.")
    const note = typeof b.note === "string" ? b.note.trim() : ""
    if (note.length < 25 || note.length > 500)
      throw Error("Give your team a next step or remaining risk in 25–500 characters.")
    j.reflection = note
    const summary =
      "Intern demo · " +
      j.ticket +
      " · Replayed order #" +
      j.receipt.id +
      " and verified the stored receipt. PR #" +
      j.pr +
      " adds 100 ms to the checkout deadline. Six test carts kept their totals and stock decisions. Next check: " +
      note
    team.event("internDemo", { user, title: j.ticket, detail: summary, at: now })
    j.evidence.demo = "Shared in #engineering and recorded on " + j.ticket + "."
    j.finished = now
  } else {
    if (topic !== "read" && !j.evidence[topic]) throw Error("Complete the hands-on task first.")
    if (b.answer !== (topic === "read" ? j.target - 100 : correct[topic])) {
      j.tries[topic] = (j.tries[topic] || 0) + 1
      return { passed: false, feedback: hints[topic] }
    }
    if (topic === "read")
      j.evidence.read = "Traced a first attempt through checkout.ts · " + (j.target - 100) + " ms."
  }
  j.done.push(topic)
  if (j.done.length === 4)
    team.event("internMid", {
      user,
      at: now,
      detail:
        "You’ve finished four practical checks. For the second half, explain what a passing test still leaves unknown. Bring one such question to the code review.",
    })
  j.focus = topics.find((t) => !j.done.includes(t)) || "demo"
  const nextDay = [1, 2, 2, 3, 3, 4, 4, 5][topics.indexOf(j.focus)]
  if (j.day !== nextDay) {
    j.day = nextDay
    team.event("internDay", {
      user,
      at: now,
      title:
        "Day " +
        nextDay +
        " · " +
        [
          "",
          "Your first ticket",
          "Follow an order",
          "Pair with Nina",
          "Your first pull request",
          "Show your work",
        ][nextDay],
      detail: [
        "",
        "",
        "Try checkout, then replay the same request. Look up your receipt in the database.",
        "Bring your receipt to our Slack DM and we’ll trace the checkout function together.",
        "We’ll test one small change and put it up for review. Leave deployment to me.",
        "Time for a short demo. Bring your evidence and a risk you still want to check.",
      ][nextDay],
    })
  }
  return { passed: true }
}
