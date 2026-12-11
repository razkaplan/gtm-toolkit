#!/usr/bin/env node
// The agent eval: the same content task, given to the same model, in three
// projects that differ in one thing.
//
//   toolkit  gtm-toolkit is installed in the project
//   skill    a marketing skill is installed in the project (seo-audit from
//            coreyhaines31/marketingskills, MIT, pinned to a commit)
//   bare     neither
//
// Every arm gets the same task and the same RULES.md. The skill arm also gets
// one line in CLAUDE.md saying the skill is installed. The toolkit arm gets
// the block the toolkit prints for agent instructions (guide --agents).
//
// Each run is a headless Claude Code session (`claude -p`) with no user
// settings, no MCP servers and the same tools. The run's token usage and cost
// come from the session's own report. The result is judged by check.mjs,
// which does not use gtm-toolkit.
//
//   node evals/agent/run.mjs --arms toolkit,skill,bare --reps 2 --model sonnet
//
// Every run is appended to evals/agent/ledger.jsonl.
import { spawnSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { RULES_MD, TASKS, writeFixture } from "./fixture.mjs"
import { score } from "./check.mjs"

const here = path.dirname(fileURLToPath(import.meta.url))
const repo = path.join(here, "..", "..")
const arg = (name, fallback) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : fallback)
const arms = arg("--arms", "toolkit,skill,bare").split(",")
const reps = Number(arg("--reps", "1"))
const model = arg("--model", "sonnet")
const posts = Number(arg("--posts", "30"))
const label = arg("--label", "")
// fix: audit, then fix everything. audit: find the problems and change nothing.
const task = arg("--task", "fix")
if (!TASKS[task]) throw new Error(`unknown task ${task}`)
const budget = arg("--max-budget-usd", "3")
// How the toolkit arm tells the agent about the toolkit: "block" (guide --agents) or "note" (one line).
const setupKind = arg("--setup", "block")

const SKILL_COMMIT = "2c919ba4149e"
const SKILL_URL = `https://raw.githubusercontent.com/coreyhaines31/marketingskills/${SKILL_COMMIT}/skills/seo-audit/SKILL.md`
const cache = path.join(here, ".cache")
fs.mkdirSync(cache, { recursive: true })

const sh = (cmd, args, opts = {}) => spawnSync(cmd, args, { encoding: "utf8", ...opts })
const version = JSON.parse(fs.readFileSync(path.join(repo, "package.json"), "utf8")).version

function toolkitTarball() {
  const out = sh("npm", ["pack", "--silent", "--pack-destination", cache], { cwd: repo })
  if (out.status !== 0) throw new Error(`npm pack failed: ${out.stderr}`)
  return path.join(cache, out.stdout.trim().split("\n").pop())
}

async function skillFile() {
  const file = path.join(cache, `seo-audit-${SKILL_COMMIT}.md`)
  if (!fs.existsSync(file)) {
    const res = await fetch(SKILL_URL)
    if (!res.ok) throw new Error(`could not fetch the skill: ${res.status}`)
    fs.writeFileSync(file, await res.text())
  }
  return file
}

async function setup(arm, tarball) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `gtm-agent-${arm}-`))
  const truth = writeFixture(dir, { posts })
  // The same rules document in every arm.
  fs.writeFileSync(path.join(dir, "RULES.md"), RULES_MD)
  fs.writeFileSync(path.join(dir, "mcp.json"), '{"mcpServers":{}}')
  if (arm === "toolkit") {
    fs.writeFileSync(path.join(dir, "package.json"), '{"name":"eval-site","private":true}')
    const i = sh("npm", ["install", "--silent", "--no-audit", "--no-fund", tarball], { cwd: dir })
    if (i.status !== 0) throw new Error(`npm install failed: ${i.stderr}`)
    const init = sh("npx", ["gtm-toolkit", "init", "--yes", "--skip-install", "--site-url", "https://acme.test", "--site-name", "Acme"], { cwd: dir })
    if (init.status !== 0) throw new Error(`init failed: ${init.stdout}${init.stderr}`)
    // Set up as the README says: the toolkit's own block in the agent's
    // instructions. --setup note uses the one-line note of the earlier runs.
    const block = sh("npx", ["gtm-toolkit", "guide", "--agents"], { cwd: dir })
    if (setupKind === "block" && block.status !== 0) throw new Error(`guide --agents failed: ${block.stderr}`)
    fs.writeFileSync(path.join(dir, "CLAUDE.md"), setupKind === "block" ? `${block.stdout.trim()}\n` : "This project uses gtm-toolkit to check and fix content. Start with `npx gtm-toolkit guide`.\n")
  }
  if (arm === "skill") {
    const skillDir = path.join(dir, ".claude", "skills", "seo-audit")
    fs.mkdirSync(skillDir, { recursive: true })
    fs.copyFileSync(await skillFile(), path.join(skillDir, "SKILL.md"))
    fs.writeFileSync(path.join(dir, "CLAUDE.md"), "This project has the seo-audit skill installed for checking content. Use it.\n")
  }
  const blog = path.join(dir, "content", "blog")
  const originals = Object.fromEntries(fs.readdirSync(blog).map((f) => [f, fs.readFileSync(path.join(blog, f), "utf8")]))
  return { dir, truth, originals }
}

function runAgent(dir) {
  const started = Date.now()
  const r = sh(
    "claude",
    [
      "-p", TASKS[task], "--model", model, "--output-format", "stream-json", "--verbose", "--setting-sources", "project", "--strict-mcp-config", "--mcp-config", "mcp.json",
      "--allowedTools", "Bash", "Read", "Edit", "Write", "Glob", "Grep", "Skill", "--permission-mode", "acceptEdits", "--max-budget-usd", budget,
    ],
    { cwd: dir, input: "", timeout: 25 * 60 * 1000, maxBuffer: 64 * 1024 * 1024 },
  )
  // The stream is one JSON event per line. The last "result" event carries the
  // cost of the whole session. Its usage does not: a session that waited on a
  // background command reports only the part after the wait. So usage is
  // summed here from the model's own messages, each counted once.
  let out = null
  const steps = []
  const usageByMessage = new Map()
  const toolkitCommands = []
  for (const line of (r.stdout || "").split("\n")) {
    let event
    try {
      event = JSON.parse(line)
    } catch {
      continue
    }
    if (event.type === "result") out = event
    if (event.type === "assistant" && event.message?.id && event.message.usage) usageByMessage.set(event.message.id, event.message.usage)
    for (const block of event.message?.content ?? []) {
      if (event.type === "assistant" && block.type === "tool_use") {
        const input = block.input ?? {}
        toolkitCommands.push(...[...JSON.stringify(input).matchAll(/gtm-toolkit ([a-z]+)((?: --?[a-z-]+)*)/g)].map((m) => `${m[1]}${m[2]}`))
        steps.push(`${block.name}: ${scrub(String(input.command ?? input.file_path ?? input.pattern ?? input.skill ?? "")).replace(/\s+/g, " ").slice(0, 140)}`)
      }
    }
  }
  const sum = (key) => [...usageByMessage.values()].reduce((a, u) => a + (u[key] ?? 0), 0)
  const usage = { input_tokens: sum("input_tokens"), cache_creation_input_tokens: sum("cache_creation_input_tokens"), cache_read_input_tokens: sum("cache_read_input_tokens"), output_tokens: sum("output_tokens") }
  return { out, steps, usage, messages: usageByMessage.size, toolkitCommands, wall_ms: Date.now() - started, exit: r.status, stderr: (r.stderr || "").slice(-400) }
}

// The session's transcript has what the stream does not: each model message
// with its final usage (the stream shows a message's usage as it starts, so
// its output count is short), and a timestamp on every event. Returns the
// usage summed over messages and the longest wait between two events. A
// shell command that hangs is parked for up to ten minutes; that is time on
// the clock and says nothing about the arm.
function fromTranscript(dir) {
  try {
    const projects = path.join(os.homedir(), ".claude", "projects")
    const folder = fs.readdirSync(projects).find((name) => name.endsWith(path.basename(dir)))
    const file = fs.readdirSync(path.join(projects, folder)).find((name) => name.endsWith(".jsonl"))
    const byMessage = new Map()
    const times = []
    for (const line of fs.readFileSync(path.join(projects, folder, file), "utf8").split("\n")) {
      let event
      try {
        event = JSON.parse(line)
      } catch {
        continue
      }
      const t = Date.parse(event.timestamp)
      if (!Number.isNaN(t)) times.push(t)
      if (event.type === "assistant" && event.message?.id && event.message.usage) byMessage.set(event.message.id, event.message.usage)
    }
    const sum = (key) => [...byMessage.values()].reduce((a, u) => a + (u[key] ?? 0), 0)
    return {
      usage: { input_tokens: sum("input_tokens"), cache_creation_input_tokens: sum("cache_creation_input_tokens"), cache_read_input_tokens: sum("cache_read_input_tokens"), output_tokens: sum("output_tokens") },
      messages: byMessage.size,
      longest_wait_seconds: Math.round(Math.max(0, ...times.slice(1).map((t, i) => t - times[i])) / 1000),
    }
  } catch {
    return null
  }
}

// The ledger is public. Paths on the machine that ran the eval stay off it.
function scrub(text) {
  return text
    .replaceAll(os.tmpdir(), "$TMP")
    .replace(/\/(?:private\/)?var\/folders\/[\w*]+\/[\w*]+(?:\/T)?/g, "$TMP")
    .replace(/\/(?:private\/)?tmp\/claude-\d+\/[^\s"']*/g, "$SCRATCH")
    .replace(/\/Users\/[\w.-]+\//g, "~/")
}

const pct = (x) => `${(x * 100).toFixed(0)}%`
const tarball = arms.includes("toolkit") ? toolkitTarball() : null
const rows = []
for (let rep = 1; rep <= reps; rep++) {
  for (const arm of arms) {
    const { dir, truth, originals } = await setup(arm, tarball)
    process.stderr.write(`running ${arm} rep ${rep} in ${dir}\n`)
    const run = runAgent(dir)
    const transcript = fromTranscript(dir)
    const u = transcript?.usage ?? run.usage
    const waited = transcript?.longest_wait_seconds ?? null
    const row = {
      ts: new Date().toISOString(),
      label,
      task,
      // 2: rules carry the tool's ids (SEO-001...) and include the file-name rule.
      // 1: rules had the eval's own names, which no tool output could be mapped to.
      protocol: 2,
      arm,
      rep,
      model,
      models_used: Object.keys(run.out?.modelUsage ?? {}),
      toolkit_version: arm === "toolkit" ? version : null,
      toolkit_setup: arm === "toolkit" ? setupKind : null,
      skill: arm === "skill" ? `coreyhaines31/marketingskills seo-audit @ ${SKILL_COMMIT}` : null,
      posts,
      ok: Boolean(run.out) && run.out.is_error === false,
      cost_usd: run.out?.total_cost_usd ?? null,
      // One model message is one turn of the loop.
      turns: transcript?.messages ?? run.messages,
      usage_source: transcript ? "transcript" : "stream (output tokens undercounted)",
      wall_seconds: Math.round(run.wall_ms / 1000),
      longest_wait_seconds: waited,
      toolkit_commands: run.toolkitCommands,
      input_tokens: u.input_tokens ?? null,
      cache_write_tokens: u.cache_creation_input_tokens ?? null,
      cache_read_tokens: u.cache_read_input_tokens ?? null,
      output_tokens: u.output_tokens ?? null,
      tokens_processed: (u.input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0) + (u.output_tokens ?? 0),
      tool_calls: run.steps.length,
      steps: run.steps,
      ...score(dir, truth, originals),
      ...(run.out ? {} : { error: `exit ${run.exit}: ${run.stderr}` }),
    }
    rows.push(row)
    fs.appendFileSync(path.join(here, "ledger.jsonl"), JSON.stringify(row) + "\n")
    const cost = row.cost_usd === null ? "n/a" : `$${row.cost_usd.toFixed(3)}`
    process.stderr.write(
      `  ${arm}: ${cost} | ${row.tokens_processed} tokens | out ${row.output_tokens} | turns ${row.turns} | fixed ${pct(row.fixed)} | audit recall ${pct(row.audit_recall)} precision ${pct(row.audit_precision)} | introduced ${row.introduced} | damaged ${row.damaged_posts}\n`,
    )
  }
}
console.log(JSON.stringify(rows, null, 2))
