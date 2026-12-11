// analyze prints JSON and only JSON on stdout, and --output works in every mode.
//
// Written after the 2026-12-11 documentation audit: the banner and a list of
// flags were printed before the JSON, so stdout could not be piped, and
// --output was honoured by --competitor alone.
import { test } from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"
import path from "node:path"
import { CONFIG, project, run } from "./helpers.mjs"

const readJson = (dir, file) => JSON.parse(fs.readFileSync(path.join(dir, file), "utf8"))
// A service account file that cannot sign anything: the Search Console fetch
// fails at once, with no network, and --keywords carries on without it.
const withBrokenGsc = () => {
  const dir = project({ ...CONFIG, analytics: { gsc: { enabled: true, credentialsPath: "secrets/gsc.json", siteUrl: "https://acme.test" } } })
  fs.mkdirSync(path.join(dir, "secrets"))
  fs.writeFileSync(path.join(dir, "secrets", "gsc.json"), JSON.stringify({ type: "service_account", client_email: "x@y.iam.gserviceaccount.com", private_key: "not a key", project_id: "p" }))
  return dir
}

test("analyze --gaps prints JSON and nothing else on stdout", () => {
  const r = run(project(), "analyze", "--gaps")
  assert.equal(r.status, 0, r.all)
  const out = JSON.parse(r.stdout)
  assert.equal(out.title, "Content Gap Analysis Prompt")
  assert.match(out.prompt, /A Release Checklist That Keeps Your Content Honest/)
})

test("analyze --competitor prints JSON and nothing else on stdout", () => {
  const r = run(project(), "analyze", "--competitor", "https://rival.test")
  assert.match(JSON.parse(r.stdout).prompt, /https:\/\/rival\.test/)
})

test("analyze --gaps --output writes the file and keeps stdout empty", () => {
  const dir = project()
  const r = run(dir, "analyze", "--gaps", "--output", "gaps.json")
  assert.equal(r.status, 0, r.all)
  assert.equal(readJson(dir, "gaps.json").title, "Content Gap Analysis Prompt")
  assert.equal(r.stdout.trim(), "", "what was asked for is in the file")
  assert.match(r.stderr, /gaps\.json/, "and the note about it is not on stdout")
})

test("analyze --keywords honours --output, and prints one JSON document without it", () => {
  const dir = withBrokenGsc()
  const saved = run(dir, "analyze", "--keywords", "release checklist", "--output", "keywords.json")
  assert.equal(saved.status, 0, saved.all)
  const file = readJson(dir, "keywords.json")
  assert.deepEqual(Object.keys(file).sort(), ["aiSuggestions", "gscTopQueries", "prompt", "siteUrl", "window"])
  assert.match(file.prompt.prompt, /release checklist/)
  const printed = run(dir, "analyze", "--keywords", "release checklist")
  assert.equal(JSON.parse(printed.stdout).siteUrl, "https://acme.test")
})

test("two analyses in one run are one JSON document, keyed by analysis", () => {
  const r = run(project(), "analyze", "--gaps", "--competitor", "https://rival.test")
  const out = JSON.parse(r.stdout)
  assert.deepEqual(Object.keys(out).sort(), ["competitor", "gaps"])
  assert.equal(out.gaps.title, "Content Gap Analysis Prompt")
})

test("analyze with no flag still lists what it can do", () => {
  const r = run(project(), "analyze")
  assert.equal(r.status, 0)
  assert.match(r.all, /--competitor <url>/)
  assert.match(r.all, /--gaps/)
  assert.ok(!r.all.includes(String.fromCharCode(8212)), "no em dashes in the list")
})
