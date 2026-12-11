// The bundled no-ai-slop skill: it ships, it installs, and it stays in step
// with the checker it tells the agent to run.
import { test } from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { spawnSync } from "node:child_process"
import { createRequire } from "node:module"
import { fileURLToPath } from "node:url"

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..")
const skill = (f) => fs.readFileSync(path.join(root, "skills", "no-ai-slop", f), "utf8")
const { BANNED_WORDS, EMPTY_PHRASES, EMPTY_ADVERBS } = createRequire(import.meta.url)("../dist/core/slop.js")

test("the skill is a valid skill and names its source", () => {
  const text = skill("SKILL.md")
  const front = text.match(/^---\n([\s\S]*?)\n---\n/)[1]
  assert.match(front, /^name: no-ai-slop$/m)
  const description = front.match(/^description: (.+)$/m)[1]
  assert.ok(description.length > 80 && description.length < 500, "a description an agent can match a task to")
  assert.ok(text.includes("https://github.com/petergyang/no-ai-slop") && text.includes("MIT"), "credits the skill it is adapted from")
  assert.ok(fs.readFileSync(path.join(root, "THIRD_PARTY_NOTICES.md"), "utf8").includes("Copyright (c) 2026 Peter Yang"))
  assert.doesNotMatch(text + skill("eval.md") + skill("patterns.md"), /\u2014/, "no em dashes in a skill that removes them")
})

test("the skill tells the agent to use the checker, before and after", () => {
  const text = skill("SKILL.md")
  assert.ok(text.includes("npx gtm-toolkit slop <file-or-folder> --format compact"))
  assert.match(text, /Run the tool again/)
  assert.match(text, /patterns\.md/, "and what to do without it")
  assert.match(skill("eval.md"), /gtm-toolkit slop/)
})

test("the skill is shorter than the one it is adapted from", () => {
  // Upstream SKILL.md + eval.md at the pinned commit: 14,067 characters, all
  // loaded when the skill runs. Here patterns.md is read only without the tool.
  const always = skill("SKILL.md").length + skill("eval.md").length
  assert.ok(always < 14067 * 0.6, `SKILL.md + eval.md is ${always} characters`)
})

test("patterns.md lists every word and phrase the checker looks for", () => {
  const text = skill("patterns.md").toLowerCase()
  const straight = (s) => s.replace(/-/g, " ")
  for (const word of [...BANNED_WORDS, ...EMPTY_PHRASES, ...EMPTY_ADVERBS]) {
    // "game-changer" and "it is worth noting" are spelling variants of entries that are listed.
    if (["game-changer", "it is worth noting", "it is important to note"].includes(word)) continue
    assert.ok(text.includes(word) || straight(text).includes(straight(word)), `patterns.md is missing: ${word}`)
  }
})

test("--global installs under the home folder, and only there", () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "gtm-home-"))
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), "gtm-cwd-"))
  const r = spawnSync(process.execPath, [path.join(root, "dist", "cli.js"), "skills", "add", "no-ai-slop", "--global"], { cwd, encoding: "utf8", env: { ...process.env, HOME: home, USERPROFILE: home } })
  assert.equal(r.status, 0, r.stderr)
  assert.ok(fs.existsSync(path.join(home, ".claude", "skills", "no-ai-slop", "SKILL.md")))
  assert.ok(!fs.existsSync(path.join(cwd, ".claude")), "nothing in the project")
  assert.match(r.stdout, /~\/\.claude\/skills\/no-ai-slop/)
})
