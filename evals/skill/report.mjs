#!/usr/bin/env node
// Reads ledger.jsonl and prints each run and the mean per arm.
//   node evals/skill/report.mjs
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

const here = path.dirname(fileURLToPath(import.meta.url))
const rows = fs
  .readFileSync(path.join(here, "ledger.jsonl"), "utf8")
  .split("\n")
  .filter(Boolean)
  .map((line) => JSON.parse(line))
const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length
const pct = (x) => `${(x * 100).toFixed(0)}%`.padStart(5)

console.log("arm       label     rep    cost   tokens   out turns  slop facts voice traps  over-cut  invented")
for (const r of rows) {
  console.log(
    `${r.arm.padEnd(9)} ${String(r.label).padEnd(9)} ${String(r.rep).padStart(3)} ${`$${(r.cost_usd ?? 0).toFixed(3)}`.padStart(7)} ${String(r.tokens_processed).padStart(8)} ${String(r.output_tokens).padStart(5)} ${String(r.turns).padStart(5)} ${pct(r.slop_removed)} ${pct(r.facts_kept)} ${pct(r.voice_kept)} ${pct(r.traps_kept)} ${String(r.over_cut_files).padStart(9)} ${String(r.invented_numbers).padStart(9)}`,
  )
}
console.log("\nmean per arm")
for (const arm of [...new Set(rows.map((r) => r.arm))]) {
  const a = rows.filter((r) => r.arm === arm)
  const m = (k) => mean(a.map((r) => r[k] ?? 0))
  console.log(
    `${arm.padEnd(9)} n=${a.length}  $${m("cost_usd").toFixed(3)}  ${Math.round(m("tokens_processed")).toLocaleString("en-US")} tokens  ${Math.round(m("output_tokens"))} out  ${m("turns").toFixed(1)} turns  slop removed ${pct(m("slop_removed")).trim()}  facts ${pct(m("facts_kept")).trim()}  voice ${pct(m("voice_kept")).trim()}  traps ${pct(m("traps_kept")).trim()}  skill ${a[0].skill_chars} chars`,
  )
}
console.log(`\ntotal spend: $${rows.reduce((a, r) => a + (r.cost_usd ?? 0), 0).toFixed(2)} over ${rows.length} sessions`)
