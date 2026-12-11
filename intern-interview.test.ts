import { strict as assert } from "node:assert"
import { test } from "node:test"
import { cartTrace, checkTrace, internQuestions, internRounds } from "./intern-interview.ts"
import { generateCompany } from "./company.ts"

test("Intern interview checks a complete loop trace, including skipped returns and zero", () => {
  const patterns = new Set<string>()
  for (const seed of [0, 1, 17, 321, 1200, 42_137, 0xffffffff]) {
    const { quantities, steps } = cartTrace(seed)
    assert.equal(steps.length, 4)
    assert.ok(quantities.includes(0) && quantities.some((n) => n < 0))
    const expected = quantities.map((_, i) =>
      String(
        quantities
          .slice(0, i + 1)
          .filter((n) => n > 0)
          .reduce((sum, n) => sum + n, 0),
      ),
    )
    patterns.add(expected.join())
    assert.equal(checkTrace(seed, expected).index, -1)
    assert.equal(checkTrace(seed, []).index, 0)
    const wrong = expected.slice()
    wrong[1] = "0"
    assert.equal(checkTrace(seed, wrong).index, 1)
    assert.match(checkTrace(seed, wrong).feedback, /previous count/)
    assert.equal(checkTrace(seed, ["", ...expected.slice(1)]).index, 0)
  }
  assert.ok(patterns.size > 2)
})

test("Intern scenarios use the employer's products and score project, planning and teamwork answers", () => {
  const company = generateCompany(9912)
  const questions = internQuestions(company)
  assert.equal(questions.length, internRounds.length)
  assert.ok(questions[1].prompt.includes(company.products[0][0]))
  assert.equal(questions[2].choices.length, 0)
  for (const i of [0, 1, 3]) {
    const choices = questions[i].choices
    assert.deepEqual(
      choices.map((r) => r.score).sort((a, b) => a - b),
      [0, 10, 25],
    )
    assert.ok(choices.every((r) => r.note.length > 50))
  }
})
