#!/usr/bin/env node
// Runs the promise eval against one copy of gtm-toolkit and prints a score.
//   node evals/promise/run.mjs [--package <dir with dist/cli.js>] [--label <name>]
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { PROMISES, harness } from "./promises.mjs"

const here = path.dirname(fileURLToPath(import.meta.url))
const arg = (name, fallback) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : fallback)
const packageDir = path.resolve(arg("--package", path.join(here, "..", "..")))
const version = JSON.parse(fs.readFileSync(path.join(packageDir, "package.json"), "utf8")).version
const label = arg("--label", version)
const h = harness(packageDir)

const results = PROMISES.map((p) => {
  let pass = false
  let error = ""
  try {
    pass = Boolean(p.check(h))
  } catch (e) {
    error = String(e.message || e).split("\n")[0].slice(0, 120)
  }
  return { id: p.id, promise: p.promise, source: p.source, pass, ...(error ? { error } : {}) }
})
const kept = results.filter((r) => r.pass).length
const score = Math.round((kept / results.length) * 1000) / 10

for (const r of results) console.log(`${r.pass ? "PASS" : "FAIL"}  ${r.id.padEnd(26)} ${r.promise}`)
console.log(`\n${label} (gtm-toolkit ${version}): ${kept} of ${results.length} promises kept, ${score}%`)

fs.mkdirSync(path.join(here, "results"), { recursive: true })
fs.writeFileSync(path.join(here, "results", `${label}.json`), JSON.stringify({ label, version, kept, total: results.length, score, results }, null, 2) + "\n")
if (process.argv.includes("--require-all") && kept !== results.length) process.exitCode = 1
