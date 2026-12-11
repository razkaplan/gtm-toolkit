import { test } from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"
import path from "node:path"
import { CONFIG, GOOD_POST, project, run, lintJson, failed } from "./helpers.mjs"

test("lint reads gtm.config.js from the project", () => {
  const dir = project()
  const r = run(dir, "lint", "content/blog")
  assert.doesNotMatch(r.all, /Failed to load config|Cannot find module/, "no stack trace on the first command a user runs")
  // Proof the config is used: the keyword rule works from seo.keywords.
  const off = project({ ...CONFIG, seo: { ...CONFIG.seo, keywords: ["zebra crossing"] } })
  const out = run(off, "lint", "content/blog").all
  assert.match(out, /SEO-012/)
  assert.match(out, /zebra crossing/, "the hint names the configured keyword")
  assert.doesNotMatch(out, /gtm as code|modern marketing/, "not the author's own keywords")
})

test("the quick start's example post passes with no errors", () => {
  const dir = project()
  const r = run(dir, "lint", "content/blog", "--format", "console", "--fail-on-error")
  assert.equal(r.status, 0, r.all)
  assert.match(r.stdout, /errors: 0/)
  assert.deepEqual(failed(lintJson(dir)), [], "nothing fails, warnings included")
})

test("frontmatter as people write it: unquoted dates, readTime, any category", () => {
  const variants = {
    "2024-12-25-unquoted-date.md": GOOD_POST,
    "2024-12-25-quoted-date.md": GOOD_POST.replace("date: 2024-12-25", 'date: "2024-12-25"'),
    "2024-12-25-readtime-title-case.md": GOOD_POST.replace("readTime:", "Readtime:"),
    "2024-12-25-other-category.md": GOOD_POST.replace('category: "playbooks"', 'category: "field notes"'),
  }
  const dir = project(CONFIG, variants)
  const report = lintJson(dir)
  assert.equal(report.length, 4)
  for (const entry of report) assert.deepEqual(entry.findings.filter((f) => !f.passed && f.severity === "error").map((f) => f.rule), [], entry.file)
  // Real problems are still caught.
  const bad = project(CONFIG, {
    "2024-12-25-bad.md": GOOD_POST.replace("date: 2024-12-25", "date: December 25th").replace('readTime: "6 min read"\n', "").replace('category: "playbooks"\n', ""),
    "2024-12-26-wrong-day.md": GOOD_POST,
  })
  const badReport = lintJson(bad)
  const byFile = Object.fromEntries(badReport.map((e) => [path.basename(e.file), e.findings.filter((f) => !f.passed).map((f) => f.rule)]))
  for (const rule of ["SEO-002", "SEO-003", "SEO-005"]) assert.ok(byFile["2024-12-25-bad.md"].includes(rule), `${rule} still fires`)
  assert.ok(byFile["2024-12-26-wrong-day.md"].includes("SEO-006"), "a filename date that differs from the frontmatter date is still an error")
})

test("categories are restricted only when the project lists them", () => {
  const dir = project({ ...CONFIG, content: { ...CONFIG.content, categories: ["playbooks", "news"] } }, {
    "2024-12-25-allowed.md": GOOD_POST,
    "2024-12-25-not-allowed.md": GOOD_POST.replace('category: "playbooks"', 'category: "misc"'),
  })
  const report = lintJson(dir)
  const byFile = Object.fromEntries(report.map((e) => [path.basename(e.file), e.findings.filter((f) => !f.passed).map((f) => f.rule)]))
  assert.ok(!byFile["2024-12-25-allowed.md"].includes("SEO-003"))
  assert.ok(byFile["2024-12-25-not-allowed.md"].includes("SEO-003"))
  const hint = report.find((e) => e.file.endsWith("not-allowed.md")).findings.find((f) => f.rule === "SEO-003").suggestion
  assert.match(hint, /playbooks, news/)
})

test("--format json prints JSON and nothing else", () => {
  const dir = project()
  const r = run(dir, "lint", "content/blog", "--format", "json")
  const report = JSON.parse(r.stdout)
  assert.ok(Array.isArray(report) && report[0].file && report[0].summary && typeof report[0].score === "number")
})

test("generate writes robots.txt and sitemap.xml from the config", () => {
  const dir = project()
  const r = run(dir, "generate", "--all")
  assert.equal(r.status, 0, r.all)
  const robots = fs.readFileSync(path.join(dir, "public", "robots.txt"), "utf8")
  const sitemap = fs.readFileSync(path.join(dir, "public", "sitemap.xml"), "utf8")
  assert.match(robots, /Sitemap: https:\/\/acme\.test\/sitemap\.xml/)
  assert.match(robots, /User-agent: GPTBot\nAllow:/)
  assert.match(sitemap, /<loc>https:\/\/acme\.test\/<\/loc>/)
  assert.doesNotMatch(robots + sitemap, /example\.com/)
  const closed = project({ ...CONFIG, robots: { ...CONFIG.robots, allowAIBots: false } })
  run(closed, "generate", "--robots")
  assert.match(fs.readFileSync(path.join(closed, "public", "robots.txt"), "utf8"), /User-agent: GPTBot\nDisallow: \//)
})

test("a project with no keywords configured is not asked for any", () => {
  // Found by the init test: with seo.keywords unset, the summary rule still
  // demanded "target keywords". Every keyword check is skipped until the
  // project says what its keywords are.
  const { seo, ...rest } = CONFIG
  const dir = project({ ...rest, seo: { ...seo, keywords: undefined } })
  const report = lintJson(dir)
  assert.deepEqual(failed(report), [])
  for (const rule of ["SEO-001", "SEO-004", "SEO-012", "SEO-052"]) {
    assert.equal(report[0].findings.find((f) => f.rule === rule).passed, true, rule)
  }
  // And with keywords set, the summary rule works.
  const strict = project({ ...CONFIG, seo: { ...CONFIG.seo, keywords: ["zebra crossing"] } })
  assert.ok(failed(lintJson(strict)).includes("SEO-004"))
})

test("compact format: says so when there is nothing to lint", () => {
  const dir = project()
  const r = run(dir, "lint", "no-such-folder", "--format", "compact")
  assert.equal(r.status, 1)
  assert.match(r.stderr, /No content files found in: no-such-folder/)
  assert.equal(r.stdout.trim(), "", "nothing on stdout that could be read as a result")
})

test("code blocks are not prose: a shell comment is not an H1 and example.com in a sample is not a placeholder", () => {
  const withCode = GOOD_POST + "\n```bash\n# install it first\ncurl https://example.com/install.sh\n```\n\n~~~\n# another comment\n~~~\n"
  const dir = project(CONFIG, { "2024-12-25-release-checklist.md": withCode })
  assert.deepEqual(failed(lintJson(dir)), [], "a clean post with a code sample passes")
  // Outside a code block both are still caught.
  const real = GOOD_POST + "\n# A second H1\n\nSee example.com for more.\n"
  const dir2 = project(CONFIG, { "2024-12-25-release-checklist.md": real })
  assert.deepEqual(failed(lintJson(dir2)).sort(), ["SEO-010", "SEO-031"])
})

// Written after the 2026-12-11 documentation audit: .mdx files are linted, and
// the file-name rule accepted only .md, so every .mdx post failed SEO-006.
test("an .mdx post with a dated file name passes the file-name rule", () => {
  const dir = project(CONFIG, { "2024-12-25-release-checklist.mdx": GOOD_POST })
  assert.deepEqual(failed(lintJson(dir)), [], "the quick-start post is as valid in .mdx as in .md")
  const undated = project(CONFIG, { "release-checklist.mdx": GOOD_POST })
  assert.deepEqual(failed(lintJson(undated)), ["SEO-006"], "the rule still asks for the date prefix")
  const mismatch = project(CONFIG, { "2024-12-24-release-checklist.mdx": GOOD_POST })
  assert.deepEqual(failed(lintJson(mismatch)), ["SEO-006"], "and still compares it with the frontmatter date")
})
