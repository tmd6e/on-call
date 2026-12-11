export const missions = [
  {
    id: "order",
    tab: "store",
    title: "Make a sale",
    detail: "Place a successful test order in the storefront.",
  },
  {
    id: "ticket",
    tab: "board",
    title: "Ship a ticket",
    detail: "Take an open Trello card through review to Done.",
  },
  {
    id: "release",
    tab: "code",
    title: "Deploy a release",
    detail: "Merge a reviewed GitHub pull request, then deploy the new version.",
  },
  {
    id: "rescue",
    tab: "incidents",
    title: "Save production",
    detail: "Acknowledge an incident, restore service and resolve it after stable probes.",
  },
  {
    id: "report",
    tab: "incidents",
    title: "Leave it better",
    detail: "File a retrospective and create a prevention ticket.",
  },
]
export const rules = {
  internship: {
    name: "Internship",
    duration: 0,
    target: 8,
    first: 0,
    blurb:
      "Learn at your own pace. Nina will mentor you through eight lessons and a checkout project. No surprise pages.",
  },
  career: {
    name: "Career",
    duration: 0,
    target: 5,
    first: 10 * 60,
    blurb: "Open-ended. Your first page arrives in 10 simulated minutes.",
  },
  shift: {
    name: "Rush hour",
    duration: 30 * 60,
    target: 4,
    first: 90,
    blurb: "Finish four objectives in 30 simulated minutes. First page in 90 seconds.",
  },
  sandbox: {
    name: "Sandbox",
    duration: 0,
    target: 0,
    first: 0,
    blurb:
      "Edit or import checkout code, deploy instantly and trigger outages. No score, deadlines or phone alerts.",
  },
  chaos: {
    name: "Nightmare",
    duration: 15 * 60,
    target: 5,
    first: 45,
    blurb: "All five objectives in 15 simulated minutes. Expect repeat failures.",
  },
}
export type Mode = keyof typeof rules
export function newGame(mode: Mode, now: number) {
  const x = rules[mode] || rules.career
  return {
    mode,
    start: now,
    deadline: x.duration ? now + x.duration * 1000 : 0,
    next: now + x.first * 1000,
    done: [] as string[],
    outcome: "",
    finalScore: 0,
    finished: 0,
  }
}
export function score(
  game: ReturnType<typeof newGame>,
  now: number,
  loss: number,
  escalations: number,
  incident: boolean,
) {
  if (game.mode === "sandbox") return 0
  const r = rules[game.mode]
  const points = Math.max(0, game.done.length * 250 - Math.floor(loss / 200) - escalations * 50)
  if (!game.outcome) {
    const late = game.deadline > 0 && now >= game.deadline
    if (game.done.length >= r.target && !incident && (!game.deadline || now <= game.deadline))
      game.outcome = "won"
    else if (late) game.outcome = "lost"
    if (game.outcome) {
      game.finalScore = points + Math.max(0, Math.floor((game.deadline - now) / 1000))
      game.finished = now
    }
  }
  return game.outcome ? game.finalScore : points
}
