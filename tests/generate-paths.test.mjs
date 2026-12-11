// generate and audit read and write where gtm.config.js says.
//
// Written after the 2026-12-11 documentation audit: robots.txt and sitemap.xml
// always went to public/ and the sitemap always read content/, while llms.txt
// already honoured content.outputPath and content.contentPath.
import { test } from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { CONFIG, GOOD_POST, run } from "./helpers.mjs"

const MOVED = { ...CONFIG, content: { contentPath: "posts", outputPath: "static" } }

function movedProject() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gtm-toolkit-test-"))
  fs.writeFileSync(path.join(dir, "gtm.config.js"), `module.exports = ${JSON.stringify(MOVED, null, 2)};`)
  fs.mkdirSync(path.join(dir, "posts", "blog"), { recursive: true })
  fs.writeFileSync(path.join(dir, "posts", "blog", "2024-12-25-release-checklist.md"), GOOD_POST)
  return dir
}

test("generate writes robots.txt and sitemap.xml to content.outputPath", () => {
  const dir = movedProject()
  const r = run(dir, "generate", "--all")
  assert.equal(r.status, 0, r.all)
  for (const file of ["robots.txt", "sitemap.xml", "llms.txt"]) assert.ok(fs.existsSync(path.join(dir, "static", file)), `static/${file}`)
  assert.ok(!fs.existsSync(path.join(dir, "public")), "nothing is written to public/ when the config names another folder")
})

test("the sitemap reads posts from content.contentPath", () => {
  const dir = movedProject()
  run(dir, "generate", "--sitemap")
  const xml = fs.readFileSync(path.join(dir, "static", "sitemap.xml"), "utf8")
  assert.ok(xml.includes("<loc>https://acme.test/blog/2024-12-25-release-checklist</loc>"), xml)
})

test("audit reads content.contentPath and looks for the generated files in content.outputPath", () => {
  const dir = movedProject()
  const before = run(dir, "audit", "--all")
  assert.match(before.all, /Content audit complete: 1 files/, before.all)
  assert.match(before.all, /Missing robots\.txt/)
  run(dir, "generate", "--robots", "--sitemap")
  const after = run(dir, "audit", "--technical")
  assert.match(after.all, /No issues found/, after.all)
})
