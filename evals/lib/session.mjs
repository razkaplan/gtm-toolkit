// One headless Claude Code session, and what it cost.
//
// The session runs with no user settings and no MCP servers, in the project
// folder it is given. Cost comes from the session's own result. Token usage
// and waits come from the session transcript, which has each model message
// with its final usage and a timestamp on every event; the output stream
// shows a message's usage as it starts, so its output count is short, and a
// session that waited on a parked command reports only the part after it.
import { spawnSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"

// The ledgers are public. Paths on the machine that ran the eval stay off them.
export function scrub(text) {
  return text
    .replaceAll(os.tmpdir(), "$TMP")
    .replace(/\/(?:private\/)?var\/folders\/[\w*]+\/[\w*]+(?:\/T)?/g, "$TMP")
    .replace(/\/(?:private\/)?tmp\/claude-\d+\/[^\s"']*/g, "$SCRATCH")
    .replace(/\/Users\/[\w.-]+\//g, "~/")
}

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
      input_tokens: sum("input_tokens"),
      cache_write_tokens: sum("cache_creation_input_tokens"),
      cache_read_tokens: sum("cache_read_input_tokens"),
      output_tokens: sum("output_tokens"),
      turns: byMessage.size,
      longest_wait_seconds: Math.round(Math.max(0, ...times.slice(1).map((t, i) => t - times[i])) / 1000),
    }
  } catch {
    return null
  }
}

export function runSession(dir, prompt, { model = "sonnet", budget = "3", tools = ["Bash", "Read", "Edit", "Write", "Glob", "Grep", "Skill"] } = {}) {
  fs.writeFileSync(path.join(dir, "mcp.json"), '{"mcpServers":{}}')
  const started = Date.now()
  const r = spawnSync(
    "claude",
    ["-p", prompt, "--model", model, "--output-format", "stream-json", "--verbose", "--setting-sources", "project", "--strict-mcp-config", "--mcp-config", "mcp.json", "--allowedTools", ...tools, "--permission-mode", "acceptEdits", "--max-budget-usd", budget],
    { cwd: dir, input: "", timeout: 25 * 60 * 1000, maxBuffer: 64 * 1024 * 1024, encoding: "utf8" },
  )
  let result = null
  const steps = []
  const commands = []
  for (const line of (r.stdout || "").split("\n")) {
    let event
    try {
      event = JSON.parse(line)
    } catch {
      continue
    }
    if (event.type === "result") result = event
    for (const block of event.message?.content ?? []) {
      if (event.type === "assistant" && block.type === "tool_use") {
        const input = block.input ?? {}
        commands.push(...[...JSON.stringify(input).matchAll(/gtm-toolkit ([a-z]+)((?: --?[a-z-]+)*)/g)].map((m) => `${m[1]}${m[2]}`))
        steps.push(`${block.name}: ${scrub(String(input.command ?? input.file_path ?? input.pattern ?? input.skill ?? "")).replace(/\s+/g, " ").slice(0, 140)}`)
      }
    }
  }
  const usage = fromTranscript(dir)
  const u = usage ?? { input_tokens: null, cache_write_tokens: null, cache_read_tokens: null, output_tokens: null, turns: null, longest_wait_seconds: null }
  return {
    ok: Boolean(result) && result.is_error === false,
    cost_usd: result?.total_cost_usd ?? null,
    models_used: Object.keys(result?.modelUsage ?? {}),
    wall_seconds: Math.round((Date.now() - started) / 1000),
    ...u,
    tokens_processed: usage ? u.input_tokens + u.cache_write_tokens + u.cache_read_tokens + u.output_tokens : null,
    usage_source: usage ? "transcript" : "none",
    tool_calls: steps.length,
    toolkit_commands: commands,
    steps,
    ...(result ? {} : { error: scrub(`exit ${r.status}: ${(r.stderr || "").slice(-300)}`) }),
  }
}
