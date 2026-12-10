import { test } from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"
import path from "node:path"
import { CONFIG, GOOD_POST, project, run, lintJson, failed } from "./helpers.mjs"

test("generate --meta writes the file it says it wrote", () => {
  const dir = project()
  const r = run(dir, "generate", "--meta")
  assert.equal(r.status, 0, r.all)
  const m = r.all.match(/Meta tags template (?:generated|written)[^\n]*?([\w./-]+\.(?:json|ts|js|md))/)
  assert.ok(m, `the output names the file: ${r.all.slice(-300)}`)
  const file = path.join(dir, m[1])
  assert.ok(fs.existsSync(file), `${m[1]} exists`)
  const text = fs.readFileSync(file, "utf8")
  assert.ok(text.includes("Acme Docs") && text.includes("https://acme.test"), "it is filled in from the config")
})

test("the meta template is valid JSON, complete, and never overwritten", () => {
  const dir = project()
  run(dir, "generate", "--meta")
  const file = path.join(dir, "seo", "meta-tags.json")
  const meta = JSON.parse(fs.readFileSync(file, "utf8"))
  assert.equal(meta.title, "Acme Docs")
  assert.equal(meta.titleTemplate, "%s | Acme Docs")
  assert.equal(meta.description, "Docs for Acme.")
  assert.equal(meta.canonicalBase, "https://acme.test")
  assert.equal(meta.openGraph.url, "https://acme.test")
  fs.writeFileSync(file, '{"mine": true}')
  const again = run(dir, "generate", "--meta")
  assert.match(again.all, /already exists/)
  assert.equal(fs.readFileSync(file, "utf8"), '{"mine": true}', "a file the team has edited is left alone")
})
