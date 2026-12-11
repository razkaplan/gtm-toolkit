#!/usr/bin/env node
// Reads ledger.jsonl and prints, for one label, each run and the mean per arm.
//
//   node evals/agent/report.mjs --label v2-30-posts
//   node evals/agent/report.mjs            lists the labels in the ledger
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

const here = path.dirname(fileURLToPath(import.meta.url))
const rows = fs
  .readFileSync(path.join(here, "ledger.jsonl"), "utf8")
  .split("\n")
  .filter(Boolean)
  .map((line) => JSON.parse(line))
const label = process.argv.includes("--label") ? process.argv[process.argv.indexOf("--label") + 1] : null

if (!label) {
  const labels = [...new Set(rows.map((r) => r.label || "(none)"))]
  for (const l of labels) {
    const of = rows.filter((r) => (r.label || "(none)") === l)
    console.log(`${l}: ${of.length} runs, ${of[0].posts} posts, protocol ${of[0].protocol ?? 1}, $${of.reduce((a, r) => a + (r.cost_usd ?? 0), 0).toFixed(2)}`)
  }
  console.log(`total spend: $${rows.reduce((a, r) => a + (r.cost_usd ?? 0), 0).toFixed(2)} over ${rows.length} runs`)
  process.exit(0)
}

const picked = rows.filter((r) => (r.label || "(none)") === label)
if (picked.length === 0) {
  console.error(`no runs labelled ${label}`)
  process.exit(1)
}
const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length
const pct = (x) => `${(x * 100).toFixed(0)}%`
const cols = "arm       rep     cost     tokens    out  turns  secs  fixed  recall  introduced  damaged"
console.log(`${label}: ${picked[0].posts} posts, ${picked[0].defects} defects, model ${picked[0].model}\n`)
console.log(cols)
for (const r of picked) {
  console.log(
    `${r.arm.padEnd(9)} ${String(r.rep).padStart(3)} ${`$${(r.cost_usd ?? 0).toFixed(3)}`.padStart(8)} ${String(r.tokens_processed).padStart(10)} ${String(r.output_tokens).padStart(6)} ${String(r.turns).padStart(6)} ${String(r.wall_seconds).padStart(5)} ${pct(r.fixed).padStart(6)} ${pct(r.audit_recall).padStart(7)} ${String(r.introduced).padStart(11)} ${String(r.damaged_posts).padStart(8)}`,
  )
}
console.log("\nmean per arm")
const arms = [...new Set(picked.map((r) => r.arm))]
const stats = Object.fromEntries(
  arms.map((arm) => {
    const a = picked.filter((r) => r.arm === arm)
    return [arm, { n: a.length, cost: mean(a.map((r) => r.cost_usd ?? 0)), tokens: mean(a.map((r) => r.tokens_processed)), out: mean(a.map((r) => r.output_tokens)), turns: mean(a.map((r) => r.turns)), secs: mean(a.map((r) => r.wall_seconds)), fixed: mean(a.map((r) => r.fixed)), perfect: a.filter((r) => r.fixed === 1 && r.introduced === 0 && r.damaged_posts === 0).length }]
  }),
)
for (const [arm, s] of Object.entries(stats)) {
  console.log(`${arm.padEnd(9)} n=${s.n}  $${s.cost.toFixed(3)}  ${Math.round(s.tokens).toLocaleString("en-US")} tokens  ${Math.round(s.out).toLocaleString("en-US")} out  ${s.turns.toFixed(1)} turns  ${Math.round(s.secs)}s  fixed ${pct(s.fixed)}  perfect runs ${s.perfect}/${s.n}`)
}
if (stats.toolkit) {
  console.log("\ntoolkit against the others")
  for (const other of arms.filter((a) => a !== "toolkit")) {
    const delta = (k) => `${(((stats.toolkit[k] - stats[other][k]) / stats[other][k]) * 100).toFixed(0)}%`
    console.log(`vs ${other.padEnd(6)} cost ${delta("cost")}  tokens ${delta("tokens")}  output ${delta("out")}  time ${delta("secs")}`)
  }
}
