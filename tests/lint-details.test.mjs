// Small things lint got wrong, from the 2026-12-11 documentation audit:
// an info finding printed as a warning, descriptions that did not match what
// the rule checks, a bare URL as link text passing, one keyword in a short
// post failing the density rule, and a summary line whose numbers did not
// say what they were out of.
import { test } from "node:test"
import assert from "node:assert/strict"
import { CONFIG, GOOD_POST, project, run, lintJson, failed } from "./helpers.mjs"

const NO_KEYWORDS = { ...CONFIG, seo: { ...CONFIG.seo, keywords: undefined } }
const LONG = "This opening sentence keeps going well past the point where a reader would like it to stop, because it strings clause after clause together with commas and conjunctions and never once lets anyone take a breath."
const withLongSentence = GOOD_POST.replace("Every post we publish goes through a release checklist first.", `Every post we publish goes through a release checklist first. ${LONG}`)
const withBody = (body) => GOOD_POST.slice(0, GOOD_POST.indexOf("---", 4) + 4) + "\n" + body + "\n"

test("an info finding is printed as info, and the summary line adds up", () => {
  const dir = project(CONFIG, { "2024-12-25-release-checklist.md": withLongSentence })
  assert.deepEqual(failed(lintJson(dir)), ["SEO-040"], "the post fails the sentence rule and nothing else")
  const out = run(dir, "lint", "content/blog").all
  assert.match(out, /\[info\] SEO-040/)
  assert.doesNotMatch(out, /\[warning\] SEO-040/)
  assert.match(out, /errors: 0 \| warnings: 0 \| info: 1 \| passed: 15 of 16/)
  assert.match(out, /30 words/)
})

test("a clean post's summary says what the count is out of", () => {
  assert.match(run(project(), "lint", "content/blog").all, /errors: 0 \| warnings: 0 \| passed: 16 of 16/)
})

test("with a call to action configured the total is 17, and the line says why", () => {
  const dir = project({ ...CONFIG, funnel: { ctaUrl: "https://acme.test/book" } })
  const out = run(dir, "lint", "content/blog").all
  assert.match(out, /errors: 0 \| warnings: 1 \| passed: 16 of 17 \(16 SEO rules and the call-to-action rule\)/)
})

test("rule descriptions say what the rules check", () => {
  const guide = run(project(), "guide").stdout
  const line = (id) => guide.split("\n").find((l) => l.trim().startsWith(id))
  assert.doesNotMatch(line("SEO-040"), /25-30/)
  assert.match(line("SEO-040"), /30 words/)
  assert.doesNotMatch(line("SEO-006"), /title gist/)
  assert.match(line("SEO-006"), /date/)
  assert.match(guide, /SEO-001, SEO-004, SEO-012 and SEO-052/, "the guide names every rule that reads seo.keywords")
})

test("a bare URL as link text is not descriptive", () => {
  const link = (text) => failed(lintJson(project(NO_KEYWORDS, { "2024-12-25-release-checklist.md": withBody(`Every post goes through the list. See [the full list](/docs/checklist) and ${text} for more.`) })))
  assert.deepEqual(link("[https://acme.test/docs](https://acme.test/docs)"), ["SEO-014"])
  assert.deepEqual(link("[www.acme.test/docs](https://acme.test/docs)"), ["SEO-014"])
  assert.deepEqual(link("[click here](https://acme.test/docs)"), ["SEO-014"])
  assert.deepEqual(link("[the Acme docs](https://acme.test/docs)"), [], "a described link passes")
  assert.deepEqual(link("[HTTP status codes](https://acme.test/docs)"), [], "text that merely starts like a URL scheme passes")
})

test("one mention of a keyword in a short post is not keyword stuffing", () => {
  const short = withBody("Every post we publish goes through a release checklist first. It takes five minutes. See [the full list](/docs/checklist) for each rule and how we apply it to a draft before it ships.")
  assert.deepEqual(failed(lintJson(project(CONFIG, { "2024-12-25-release-checklist.md": short }))), [])
  const stuffed = withBody("Our release checklist is the best release checklist. Use the release checklist daily. A release checklist helps. See [the release checklist](/docs/checklist): the release checklist for every release checklist fan.")
  assert.deepEqual(failed(lintJson(project(CONFIG, { "2024-12-25-release-checklist.md": stuffed }))), ["SEO-052"])
})

test("a keyword with punctuation in it does not break the density rule", () => {
  const dir = project({ ...CONFIG, seo: { ...CONFIG.seo, keywords: ["c++ (modern)"] } }, { "2024-12-25-release-checklist.md": GOOD_POST })
  const r = run(dir, "lint", "content/blog", "--format", "json")
  assert.equal(r.status, 0, r.all)
  assert.ok(JSON.parse(r.stdout)[0].findings.some((f) => f.rule === "SEO-052" && f.passed))
})
