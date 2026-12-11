// A command that did not do what was asked says so and exits 1.
//
// Written after the 2026-12-11 documentation audit: `analyze --keywords`
// exited 0 when it stopped for missing credentials, `audit` with no flag
// printed a heading and did nothing, and `generate robots` (a word, not a
// flag) ran the audit, wrote nothing and printed "Generation complete!".
import { test } from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"
import path from "node:path"
import { CONFIG, project, run } from "./helpers.mjs"

test("analyze --keywords exits 1 when it stops for missing credentials", () => {
  const dir = project()
  const r = run(dir, "analyze", "--keywords", "release checklist")
  assert.equal(r.status, 1, r.all)
  assert.match(r.all, /analytics\.gsc/)
})

test("audit with no flag runs both audits", () => {
  const dir = project()
  const r = run(dir, "audit")
  assert.equal(r.status, 0, r.all)
  assert.match(r.all, /Content audit complete: 1 files/)
  assert.match(r.all, /Technical SEO audit complete/)
})

test("a word where a flag was meant is an error, and nothing is written", () => {
  const dir = project()
  const r = run(dir, "generate", "robots")
  assert.equal(r.status, 1, r.all)
  assert.match(r.all, /Unknown argument "robots"/)
  assert.match(r.all, /--robots/, "it names the flag that was probably meant")
  assert.doesNotMatch(r.all, /Generation complete/)
  assert.ok(!fs.existsSync(path.join(dir, "public")) && !fs.existsSync(path.join(dir, "reports")), "no files")
})

test("the same holds for audit, analyze and init", () => {
  const dir = project()
  for (const args of [["audit", "content"], ["analyze", "gaps"], ["init", "--yes", "--force", "--site-url", "https://acme.test", "now"]]) {
    const r = run(dir, ...args)
    assert.equal(r.status, 1, `${args.join(" ")}: ${r.all}`)
    assert.match(r.all, /Unknown argument/)
  }
  assert.ok(fs.readFileSync(path.join(dir, "gtm.config.js"), "utf8").includes("Acme Docs"), "init did not run")
})

test("generate exits 1 when a file cannot be written, and does not report success", () => {
  // The output folder is a path through a file, so nothing can be created there.
  const dir = project({ ...CONFIG, content: { ...CONFIG.content, outputPath: "gtm.config.js/out" } })
  const r = run(dir, "generate", "--robots")
  assert.equal(r.status, 1, r.all)
  assert.doesNotMatch(r.all, /Generation complete/)
})

// Written after the 2026-12-11 documentation audit: with no gtm.config.js,
// generate wrote a robots.txt and a sitemap for https://example.com and said
// nothing about it.
test("generate refuses to run without gtm.config.js", () => {
  const dir = project(null)
  const r = run(dir, "generate", "--all")
  assert.equal(r.status, 1, r.all)
  assert.match(r.all, /gtm\.config\.js/)
  assert.match(r.all, /gtm-toolkit init/, "it says how to get one")
  assert.deepEqual(fs.readdirSync(dir).sort(), ["content"], "nothing is written: no public/, no reports/, no seo/")
})
