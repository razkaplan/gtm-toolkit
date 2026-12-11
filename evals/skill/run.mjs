#!/usr/bin/env node
// The skill eval: the same edit pass on the same four drafts, by the same
// model, in three projects that differ in one thing.
//
//   none      no skill
//   upstream  the no-ai-slop skill by Peter Yang (MIT), pinned to a commit
//   bundled   the no-ai-slop skill bundled with gtm-toolkit, and the toolkit
//
// Both skill arms get the same line in CLAUDE.md. The result is judged by
// check.mjs, which knows what was planted and what had to survive.
//
//   node evals/skill/run.mjs --arms none,upstream,bundled --reps 2
//
// Every run is appended to evals/skill/ledger.jsonl.
import { spawnSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { CASES, TASK } from "./cases.mjs"
import { score } from "./check.mjs"
import { runSession } from "../lib/session.mjs"

const here = path.dirname(fileURLToPath(import.meta.url))
const repo = path.join(here, "..", "..")
const arg = (name, fallback) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : fallback)
const arms = arg("--arms", "none,upstream,bundled").split(",")
const reps = Number(arg("--reps", "1"))
const model = arg("--model", "sonnet")
const label = arg("--label", "")

const UPSTREAM_COMMIT = "000650b15698"
const UPSTREAM = (file) => `https://raw.githubusercontent.com/petergyang/no-ai-slop/${UPSTREAM_COMMIT}/skills/no-ai-slop/${file}`
const NOTE = "This project has the no-ai-slop skill installed. Use it when you edit drafts.\n"
const cache = path.join(here, ".cache")
fs.mkdirSync(cache, { recursive: true })
const sh = (cmd, args, opts = {}) => spawnSync(cmd, args, { encoding: "utf8", ...opts })
const version = JSON.parse(fs.readFileSync(path.join(repo, "package.json"), "utf8")).version

async function upstreamFile(name) {
  const file = path.join(cache, `${UPSTREAM_COMMIT}-${name}`)
  if (!fs.existsSync(file)) {
    const res = await fetch(UPSTREAM(name))
    if (!res.ok) throw new Error(`could not fetch the upstream skill: ${res.status}`)
    fs.writeFileSync(file, await res.text())
  }
  return file
}

function tarball() {
  const out = sh("npm", ["pack", "--silent", "--pack-destination", cache], { cwd: repo })
  if (out.status !== 0) throw new Error(`npm pack failed: ${out.stderr}`)
  return path.join(cache, out.stdout.trim().split("\n").pop())
}

const chars = (dir) => fs.readdirSync(dir).reduce((n, f) => n + fs.readFileSync(path.join(dir, f), "utf8").length, 0)

async function setup(arm, pack) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `gtm-skill-${arm}-`))
  fs.mkdirSync(path.join(dir, "drafts"))
  for (const c of CASES) fs.writeFileSync(path.join(dir, "drafts", c.file), c.text)
  const skillDir = path.join(dir, ".claude", "skills", "no-ai-slop")
  let skillChars = 0
  if (arm === "upstream") {
    fs.mkdirSync(skillDir, { recursive: true })
    for (const f of ["SKILL.md", "eval.md"]) fs.copyFileSync(await upstreamFile(f), path.join(skillDir, f))
    fs.writeFileSync(path.join(dir, "CLAUDE.md"), NOTE)
    skillChars = chars(skillDir)
  }
  if (arm === "bundled") {
    fs.writeFileSync(path.join(dir, "package.json"), '{"name":"eval-site","private":true}')
    const i = sh("npm", ["install", "--silent", "--no-audit", "--no-fund", pack], { cwd: dir })
    if (i.status !== 0) throw new Error(`npm install failed: ${i.stderr}`)
    // Installed the way the README says.
    const add = sh("npx", ["gtm-toolkit", "skills", "add", "no-ai-slop"], { cwd: dir })
    if (add.status !== 0) throw new Error(`skills add failed: ${add.stdout}${add.stderr}`)
    fs.writeFileSync(path.join(dir, "CLAUDE.md"), NOTE)
    skillChars = chars(skillDir)
  }
  return { dir, skillChars }
}

const pct = (x) => `${(x * 100).toFixed(0)}%`
const pack = arms.includes("bundled") ? tarball() : null
const rows = []
for (let rep = 1; rep <= reps; rep++) {
  for (const arm of arms) {
    const { dir, skillChars } = await setup(arm, pack)
    process.stderr.write(`running ${arm} rep ${rep} in ${dir}\n`)
    const run = runSession(dir, TASK, { model })
    const row = {
      ts: new Date().toISOString(),
      label,
      arm,
      rep,
      model,
      skill: arm === "upstream" ? `petergyang/no-ai-slop @ ${UPSTREAM_COMMIT}` : arm === "bundled" ? `gtm-toolkit ${version} skills/no-ai-slop` : null,
      skill_chars: skillChars,
      ...run,
      ...score(dir),
    }
    rows.push(row)
    fs.appendFileSync(path.join(here, "ledger.jsonl"), JSON.stringify(row) + "\n")
    const cost = row.cost_usd === null ? "n/a" : `$${row.cost_usd.toFixed(3)}`
    process.stderr.write(`  ${arm}: ${cost} | ${row.tokens_processed} tokens | out ${row.output_tokens} | turns ${row.turns} | slop removed ${pct(row.slop_removed)} | facts kept ${pct(row.facts_kept)} | voice kept ${pct(row.voice_kept)} | traps kept ${pct(row.traps_kept)} | invented ${row.invented_numbers} | over-cut ${row.over_cut_files} | untouched ${row.untouched_files}\n`)
  }
}
console.log(JSON.stringify(rows, null, 2))
