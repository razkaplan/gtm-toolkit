import { test } from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"
import path from "node:path"
import { createRequire } from "node:module"
import { CONFIG, GOOD_POST, project, run, lintJson, failed } from "./helpers.mjs"

const { toIsoDate, applyAutoFixToContent, AUTO_FIXABLE_RULES } = createRequire(import.meta.url)("../dist/core/auto-fix.js")

test("suggestions then fix: the default flow works end to end", () => {
  const messy = GOOD_POST.replace("date: 2024-12-25", 'date: "12/25/2024"').replace('readTime: "6 min read"\n', "").replace("## What the checklist covers", "# What the checklist covers")
  const dir = project(CONFIG, { "2024-12-25-release-checklist.md": messy })
  const file = path.join(dir, "content", "blog", "2024-12-25-release-checklist.md")
  assert.deepEqual(failed(lintJson(dir)).sort(), ["SEO-002", "SEO-005", "SEO-006", "SEO-010"])

  const s = run(dir, "suggestions", "content", "--no-ai")
  assert.equal(s.status, 0, s.all)
  assert.doesNotMatch(s.all, /Failed to load config/)
  assert.ok(fs.existsSync(path.join(dir, "fix-execution-plan.md")), "the plan is written where the docs say")

  const dry = run(dir, "fix", "content", "--dry-run", "--auto")
  assert.equal(dry.status, 0, dry.all)
  assert.doesNotMatch(dry.all, /not implemented/)
  assert.equal(fs.readFileSync(file, "utf8"), messy, "a dry run changes nothing")
  assert.match(dry.all, /date: "?2024-12-25"?/, "the preview shows the real change")

  const fix = run(dir, "fix", "content", "--auto", "--backup")
  assert.equal(fix.status, 0, fix.all)
  const after = fs.readFileSync(file, "utf8")
  assert.match(after, /^date: "?2024-12-25"?$/m, "the date is rewritten as YYYY-MM-DD")
  assert.match(after, /^readTime: "\d+ min read"$/m, "a read time is added from the word count")
  assert.match(after, /^## What the checklist covers$/m, "the body H1 becomes an H2")
  assert.match(fix.all, /Applied: 3/)
  assert.deepEqual(failed(lintJson(dir)), [], "and the post now passes")
  const backups = path.join(dir, ".gtm-backups")
  assert.ok(fs.existsSync(backups) && fs.readdirSync(backups).length > 0, "--backup kept the original")
})

test("fix does not claim what it cannot do", () => {
  // A title that is too short needs a person or an assistant to rewrite it.
  const short = GOOD_POST.replace('title: "A Release Checklist That Keeps Your Content Honest"', 'title: "Release checklist"')
  const dir = project(CONFIG, { "2024-12-25-release-checklist.md": short })
  const file = path.join(dir, "content", "blog", "2024-12-25-release-checklist.md")
  run(dir, "suggestions", "content", "--no-ai")
  const plan = JSON.parse(fs.readFileSync(path.join(dir, "fix-execution-plan.json"), "utf8"))
  const title = plan.fixes.find((f) => f.id.startsWith("SEO-001"))
  assert.equal(title.autoFixable, false, "a title rewrite is not auto-fixable")
  const fix = run(dir, "fix", "content", "--auto")
  assert.equal(fs.readFileSync(file, "utf8"), short, "nothing is changed")
  assert.doesNotMatch(fix.all, /Applied: [1-9]/, "and nothing is reported as applied")
})

test("dates: rewritten only when the day is certain", () => {
  assert.equal(toIsoDate('"12/25/2024"'), "2024-12-25", "month first")
  assert.equal(toIsoDate("25/12/2024"), "2024-12-25", "day first, because 25 cannot be a month")
  assert.equal(toIsoDate("2024/12/25"), "2024-12-25")
  assert.equal(toIsoDate("2024-12-25T09:30:00Z"), "2024-12-25")
  assert.equal(toIsoDate("December 25, 2024"), "2024-12-25", "the day does not shift with the time zone")
  assert.equal(toIsoDate("1 Jan 2025"), "2025-01-01")
  assert.equal(toIsoDate("03/04/2024"), null, "ambiguous: left for a person")
  assert.equal(toIsoDate("December 25th"), null, "no year")
  assert.equal(toIsoDate("soon"), null)
})

test("only mechanical fixes are automatic, and code blocks are left alone", () => {
  assert.deepEqual(AUTO_FIXABLE_RULES, ["SEO-002", "SEO-005", "SEO-010"])
  assert.equal(applyAutoFixToContent(GOOD_POST, "SEO-001"), null, "a title is not rewritten by a regex")
  assert.equal(applyAutoFixToContent(GOOD_POST, "SEO-004"), null)
  const withCode = GOOD_POST + "\n```bash\n# install\nnpm i\n```\n\n# Stray heading\n"
  const fixed = applyAutoFixToContent(withCode, "SEO-010")
  assert.ok(fixed.includes("\n# install\n"), "a comment in a code block is not a heading")
  assert.ok(fixed.includes("\n## Stray heading\n"))
  assert.equal(applyAutoFixToContent(GOOD_POST, "SEO-010"), null, "nothing to fix is not a fix")
})

test("a fix that cannot be applied makes the command fail", () => {
  const ambiguous = GOOD_POST.replace("date: 2024-12-25", 'date: "03/04/2024"')
  const dir = project(CONFIG, { "2024-12-25-release-checklist.md": ambiguous })
  run(dir, "suggestions", "content", "--no-ai")
  const fix = run(dir, "fix", "content", "--auto")
  assert.equal(fix.status, 1, "an ambiguous date is reported, not guessed")
  assert.match(fix.all, /Failed: 1/)
  assert.equal(fs.readFileSync(path.join(dir, "content", "blog", "2024-12-25-release-checklist.md"), "utf8"), ambiguous)
})

test("dates: the file name settles a date that can be read two ways", () => {
  // 10/01/2025 is the 10th of January or the 1st of October. A file named
  // 2025-01-10-... says which, and using it clears the file-name rule too.
  const post = GOOD_POST.replace("date: 2024-12-25", "date: 10/01/2025")
  const fixed = applyAutoFixToContent(post, "SEO-002", { fileName: "2025-01-10-launch-notes.md" })
  assert.match(fixed, /^date: 2025-01-10$/m)
  assert.match(applyAutoFixToContent(post, "SEO-002", { fileName: "2025-10-01-launch-notes.md" }), /^date: 2025-10-01$/m)
  // A file name that agrees with neither reading settles nothing.
  assert.equal(applyAutoFixToContent(post, "SEO-002", { fileName: "2025-03-07-launch-notes.md" }), null)
  assert.equal(applyAutoFixToContent(post, "SEO-002", { fileName: "launch-notes.md" }), null)
  assert.equal(applyAutoFixToContent(post, "SEO-002"), null)

  const dir = project(CONFIG, { "2025-01-10-launch-notes.md": post })
  const fix = run(dir, "fix", "content", "--auto")
  assert.equal(fix.status, 0, fix.all)
  assert.deepEqual(failed(lintJson(dir)), [], "the date and the file name now agree")
})
