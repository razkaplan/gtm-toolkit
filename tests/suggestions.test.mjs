// The plan `suggestions` writes says only what the toolkit can do.
//
// Written after the 2026-12-11 documentation audit: the plan recommended
// commands that do not exist (`track --schedule weekly`, `audit --compare`),
// printed time estimates nobody measured, promised ranking gains, ignored
// --max-per-file, and counted a ready-made prompt as a problem, so a clean
// project still had "Manual review: 2 ... Total time: 1.1 hours".
import { test } from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"
import path from "node:path"
import { CONFIG, GOOD_POST, project, run } from "./helpers.mjs"
import { MESSY_POST } from "../evals/promise/promises.mjs"

const messy = () => project(CONFIG, { "2025-01-10-launch-notes.md": MESSY_POST })
const planOf = (dir) => JSON.parse(fs.readFileSync(path.join(dir, "fix-execution-plan.json"), "utf8"))

test("every command and flag the plan recommends exists", () => {
  const dir = messy()
  const r = run(dir, "suggestions", "content")
  assert.equal(r.status, 0, r.all)
  const text = r.all + fs.readFileSync(path.join(dir, "fix-execution-plan.md"), "utf8")
  const mentions = [...text.matchAll(/gtm-toolkit ([a-z]+)((?: --[a-z-]+(?: (?!-)[^\s'`]+)?)*)/g)]
  assert.ok(mentions.length > 0, "the plan names at least one command")
  for (const [, command, flags] of mentions) {
    const help = run(dir, command, "--help")
    assert.equal(help.status, 0, `gtm-toolkit ${command} is not a command`)
    for (const flag of flags.match(/--[a-z-]+/g) ?? []) assert.ok(help.stdout.includes(flag), `gtm-toolkit ${command} has no ${flag}`)
  }
})

test("no time estimates, no promised results", () => {
  const dir = messy()
  const r = run(dir, "suggestions", "content")
  const text = r.all + fs.readFileSync(path.join(dir, "fix-execution-plan.md"), "utf8")
  assert.doesNotMatch(text, /estimated total time|total time/i)
  assert.doesNotMatch(text, /\b\d+(\.\d+)? (hours|minutes|days)\b|\b\d+-\d+ min\b/)
  assert.doesNotMatch(text, /penalt/i)
  assert.doesNotMatch(text, /\d+-\d+%|within \d+-\d+ weeks/, "no promised gains")
  const plan = planOf(dir)
  assert.equal(plan.summary.estimatedTotalTime, undefined)
  assert.ok(plan.fixes.every((f) => f.estimatedTime === undefined))
  assert.doesNotMatch(run(dir, "fix", "content", "--dry-run").all, /total time/i, "fix prints none either")
})

test("--max-per-file limits the suggestions for each file", () => {
  const dir = messy()
  run(dir, "suggestions", "content", "--no-ai")
  const all = planOf(dir).fixes.length
  assert.ok(all > 2, `the messy post has more than two problems (${all})`)
  run(dir, "suggestions", "content", "--no-ai", "--max-per-file", "2")
  const plan = planOf(dir)
  assert.equal(plan.fixes.length, 2)
  assert.equal(plan.summary.totalIssues, 2)
})

test("a clean project has nothing to review", () => {
  const dir = project(CONFIG, { "2024-12-25-release-checklist.md": GOOD_POST, "2025-03-01-newer.md": GOOD_POST.replace("date: 2024-12-25", "date: 2025-03-01") })
  const fix = run(dir, "fix", "content")
  assert.equal(fix.status, 0, fix.all)
  assert.doesNotMatch(fix.all, /Manual review: [1-9]/)
  assert.match(fix.all, /Nothing to fix/)
  const suggestions = run(dir, "suggestions", "content")
  assert.equal(suggestions.status, 0, suggestions.all)
  assert.equal(planOf(dir).summary.totalIssues, 0)
  assert.match(suggestions.all, /No problems found/)
})

test("a post with problems still gets its prompt for a local assistant", () => {
  const dir = messy()
  run(dir, "suggestions", "content")
  assert.ok(planOf(dir).fixes.some((f) => f.id.startsWith("ai-guidance-")))
  run(dir, "suggestions", "content", "--no-ai")
  assert.ok(!planOf(dir).fixes.some((f) => f.id.startsWith("ai-guidance-")))
})
