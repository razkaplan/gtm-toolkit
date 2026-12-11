// The prompts analyze writes are about the project they are run in.
//
// Written after the 2026-12-11 documentation audit: the competitor prompt
// asked for "Opportunities for GTM Toolkit content to outperform" on every
// site, and the gaps prompt always said "Competitor notes: None provided"
// without reading reports/competitors.md, the file generate creates for
// exactly that list.
import { test } from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"
import path from "node:path"
import { project, run } from "./helpers.mjs"

const gaps = (dir) => JSON.parse(run(dir, "analyze", "--gaps").stdout).prompt
const withCompetitors = (text) => {
  const dir = project()
  fs.mkdirSync(path.join(dir, "reports"))
  fs.writeFileSync(path.join(dir, "reports", "competitors.md"), text)
  return dir
}

test("the competitor prompt names the site it is run for", () => {
  const prompt = JSON.parse(run(project(), "analyze", "--competitor", "https://rival.test").stdout).prompt
  assert.match(prompt, /Opportunities for Acme Docs content to outperform/)
  assert.doesNotMatch(prompt, /GTM Toolkit/)
})

test("the gaps prompt lists the competitors in reports/competitors.md", () => {
  const prompt = gaps(withCompetitors("# Competitor Inventory\n\n- https://rival.test\n- [Other](https://other.test/blog)\n\n> Keep this list current.\n"))
  assert.match(prompt, /- https:\/\/rival\.test\n/)
  assert.match(prompt, /- https:\/\/other\.test\/blog\n/)
  assert.doesNotMatch(prompt, /None provided/)
})

test("the placeholder list generate writes is not passed off as competitors", () => {
  const dir = project()
  run(dir, "generate", "--robots")
  assert.ok(fs.readFileSync(path.join(dir, "reports", "competitors.md"), "utf8").includes("competitor-one.com"), "generate wrote its template")
  const prompt = gaps(dir)
  assert.doesNotMatch(prompt, /competitor-one\.com/)
  assert.match(prompt, /reports\/competitors\.md/, "the prompt says where to list them")
})

test("with no competitors file the gaps prompt still works, and says where the list goes", () => {
  const prompt = gaps(project())
  assert.match(prompt, /A Release Checklist That Keeps Your Content Honest/)
  assert.match(prompt, /reports\/competitors\.md/)
})
