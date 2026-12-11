// generate --force refreshes files that exist; without it nothing is overwritten.
//
// Written after the 2026-12-11 documentation audit: there was no way to refresh
// sitemap.xml or llms.txt after adding posts short of deleting them, and a
// failed Search Console fetch wrote a "No keyword data available" table to
// reports/keywords.md that every later run then left in place.
import { test } from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"
import path from "node:path"
import { CONFIG, GOOD_POST, project, run } from "./helpers.mjs"

const NEWER = GOOD_POST.replace("date: 2024-12-25", "date: 2025-03-01").replace("A Release Checklist That Keeps Your Content Honest", "A Newer Post About The Same Release Checklist")
const read = (dir, ...p) => fs.readFileSync(path.join(dir, ...p), "utf8")

test("without --force a second run changes nothing, and says how to refresh", () => {
  const dir = project()
  run(dir, "generate", "--all")
  fs.appendFileSync(path.join(dir, "public", "robots.txt"), "\n# edited by hand\n")
  fs.writeFileSync(path.join(dir, "content", "blog", "2025-03-01-newer.md"), NEWER)
  const r = run(dir, "generate", "--all")
  assert.equal(r.status, 0, r.all)
  assert.ok(read(dir, "public", "robots.txt").includes("# edited by hand"))
  assert.ok(!read(dir, "public", "sitemap.xml").includes("2025-03-01-newer"))
  assert.match(r.all, /--force/, "the skip message names the flag")
})

test("--force rewrites robots.txt, sitemap.xml, llms.txt and the meta tags", () => {
  const dir = project()
  run(dir, "generate", "--all")
  fs.appendFileSync(path.join(dir, "public", "robots.txt"), "\n# edited by hand\n")
  fs.writeFileSync(path.join(dir, "seo", "meta-tags.json"), "{}\n")
  fs.writeFileSync(path.join(dir, "content", "blog", "2025-03-01-newer.md"), NEWER)
  const r = run(dir, "generate", "--all", "--force")
  assert.equal(r.status, 0, r.all)
  assert.ok(!read(dir, "public", "robots.txt").includes("# edited by hand"))
  assert.ok(read(dir, "public", "sitemap.xml").includes("/blog/2025-03-01-newer</loc>"))
  assert.ok(read(dir, "public", "llms.txt").includes("2025-03-01-newer"))
  assert.equal(JSON.parse(read(dir, "seo", "meta-tags.json")).title, "Acme Docs")
})

test("--force refreshes only the files asked for", () => {
  const dir = project()
  run(dir, "generate", "--all")
  fs.appendFileSync(path.join(dir, "public", "robots.txt"), "\n# edited by hand\n")
  fs.writeFileSync(path.join(dir, "content", "blog", "2025-03-01-newer.md"), NEWER)
  run(dir, "generate", "--sitemap", "--force")
  assert.ok(read(dir, "public", "sitemap.xml").includes("2025-03-01-newer"))
  assert.ok(read(dir, "public", "robots.txt").includes("# edited by hand"), "robots.txt was not asked for")
})

test("--force leaves the notes a person writes: competitors.md and target-audience.md", () => {
  const dir = project()
  run(dir, "generate", "--all")
  fs.writeFileSync(path.join(dir, "reports", "competitors.md"), "- https://rival.test\n")
  fs.writeFileSync(path.join(dir, "reports", "target-audience.md"), "Founders.\n")
  run(dir, "generate", "--all", "--force")
  assert.equal(read(dir, "reports", "competitors.md"), "- https://rival.test\n")
  assert.equal(read(dir, "reports", "target-audience.md"), "Founders.\n")
})

// A service account file that cannot sign anything: the fetch fails without
// touching the network.
const withBrokenGsc = () => {
  const dir = project({ ...CONFIG, geo: { ...CONFIG.geo, enabled: false }, analytics: { gsc: { enabled: true, credentialsPath: "secrets/gsc.json", siteUrl: "https://acme.test" } } })
  fs.mkdirSync(path.join(dir, "secrets"))
  fs.writeFileSync(path.join(dir, "secrets", "gsc.json"), JSON.stringify({ type: "service_account", client_email: "x@y.iam.gserviceaccount.com", private_key: "not a key", project_id: "p" }))
  return dir
}

test("a failed Search Console fetch writes no keywords.md", () => {
  const dir = withBrokenGsc()
  const r = run(dir, "generate", "--sitemap")
  assert.ok(!fs.existsSync(path.join(dir, "reports", "keywords.md")), "no file that would block the next run")
  assert.doesNotMatch(r.all, /^\s+at .*:\d+:\d+\)?$/m, "and no stack trace")
  assert.match(r.all, /keywords\.md/, "it says the report was not written")
})

test("the not-connected placeholder does not block a later run, and a report someone kept does", () => {
  const dir = withBrokenGsc()
  fs.mkdirSync(path.join(dir, "reports"))
  const placeholder = "# Google Search Console Keyword Insights\n\n| Query | Clicks | Impressions | CTR | Avg. Position |\n| --- | --- | --- | --- | --- |\n| No keyword data available | 0 | 0 | 0% | n/a |\n"
  fs.writeFileSync(path.join(dir, "reports", "keywords.md"), placeholder)
  const r = run(dir, "generate", "--sitemap")
  assert.doesNotMatch(r.all, /keywords\.md[^\n]*leaving it unchanged/, "an empty table is not treated as a report to keep")
  fs.writeFileSync(path.join(dir, "reports", "keywords.md"), "# Our keywords\n\n| Query |\n| --- |\n| release checklist |\n")
  const kept = run(dir, "generate", "--sitemap")
  assert.match(kept.all, /keywords\.md[^\n]*leaving it unchanged/)
  assert.ok(read(dir, "reports", "keywords.md").includes("release checklist"))
})
