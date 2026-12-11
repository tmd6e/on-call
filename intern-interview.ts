import type { Company } from "./company"

export const internRounds = ["Your project", "Break it down", "Trace a loop", "Ask for help"]
export const internPrompts = [
  "A class, club or personal project is fine. I’m curious about your part in it.",
  "I left out a detail on purpose. You can always ask me a question.",
  "Think aloud if it helps. Hints are free. Even my calculator has a mentor.",
  "Alex is your mentor. What would you send him on Slack?",
]

export function internQuestions(c: Company) {
  const list = [
    {
      title: "Tell me about a project",
      prompt:
        "Your campus club built a signup form. You fixed duplicate registrations with a teammate. How would you describe your contribution?",
      choices: [
        {
          answer:
            "I reproduced a double click, paired on a fix and verified the next click saved just one signup.",
          score: 25,
          note: "I can picture what went wrong, what you did and how you checked the result. A small example like this works well in a real interview.",
        },
        {
          answer: "Our team fixed a bug in the signup form. We finished in time for the club fair.",
          score: 10,
          note: "You gave me a result. Add one concrete action you took, like reproducing the duplicate with two quick clicks.",
        },
        {
          answer: "We used React, TypeScript and a database. I can list the other packages too.",
          score: 0,
          note: "Tools give context. Pick one problem you solved with them and describe what changed for a person using the form.",
        },
      ],
    },
    {
      title: "What counts as an item?",
      prompt:
        "At " +
        c.name +
        ", a shopper adds three units of “" +
        c.products[0][0] +
        "” to an empty cart. The ticket says “show an item count.” How do you start?",
      choices: [
        {
          answer: "Ask whether the badge should show 1 or 3. Write examples for that cart and an empty one.",
          score: 25,
          note: "Exactly. One line can represent three units. We want total units, so an empty cart should show 0 and this cart should show 3.",
        },
        {
          answer: "Count the rows in the cart and write a test that expects 1.",
          score: 10,
          note: "That’s a testable interpretation. Ask which count shoppers expect first. Our badge counts units, so it should show 3.",
        },
        {
          answer: "Start by making a badge component. I’ll work out the number after styling it.",
          score: 0,
          note: "A quick example would settle the rule before you build. We count units here, so one line with three units should display 3.",
        },
      ],
    },
    {
      title: "The cart counter",
      prompt:
        "A return can appear as a negative quantity. This loop counts only positive quantities. Enter the value of count after each pass.",
      choices: [],
    },
    {
      title: "A test is still red",
      prompt:
        "Your empty-cart test passes locally but fails on the team’s test server. You’ve tried twice and checked the error. What do you send Alex?",
      choices: [
        {
          answer:
            "“Locally I get 0. The server gets 3 after the full suite. Can we check whether tests share a cart?”",
          score: 25,
          note: "You shared what you expected, what you observed and a specific next check. That gives your mentor a useful place to start.",
        },
        {
          answer: "“My test keeps failing on the server. Could we pair for ten minutes?”",
          score: 10,
          note: "Pairing is a good idea. Add the expected and actual counts and when the failure happens so Alex can prepare.",
        },
        {
          answer: "“I’ll disable the test, finish the ticket and try again tomorrow.”",
          score: 0,
          note: "A failing check is useful evidence. Share the failure and ask for a second pair of eyes before anyone relies on the result.",
        },
      ],
    },
  ]
  return list.map((q, i) => {
    const offset = ((c.seed >>> (3 * i)) + i) % 3
    return { ...q, choices: [...q.choices.slice(offset), ...q.choices.slice(0, offset)] }
  })
}

export function cartTrace(seed: number) {
  const first = 2 + ((seed >>> 4) % 4)
  const second = 1 + ((seed >>> 9) % 4)
  const returned = -1 - ((seed >>> 2) % 3)
  const quantities = seed % 2 ? [first, returned, second, 0] : [first, 0, returned, second]
  let count = 0
  const steps = quantities.map((qty) => {
    const before = count
    if (qty > 0) count += qty
    return { qty, before, after: count }
  })
  const explanation =
    "The running counts are " +
    steps.map((s) => s.after).join(" → ") +
    ". Only " +
    first +
    " and " +
    second +
    " are positive, so the final count is " +
    count +
    "."
  return { quantities, steps, explanation }
}

export function checkTrace(seed: number, entries: string[]) {
  const { steps } = cartTrace(seed)
  const index = steps.findIndex(
    (step, i) => !/^\d+$/.test(entries[i] || "") || Number(entries[i]) !== step.after,
  )
  if (index === -1) return { index, feedback: "" }
  const { before, qty } = steps[index]
  return {
    index,
    feedback:
      "Pass " +
      (index + 1) +
      " starts at " +
      before +
      ". " +
      (qty > 0
        ? "Add " + qty + " to the previous count."
        : qty + " is not positive, so keep the previous count."),
  }
}
