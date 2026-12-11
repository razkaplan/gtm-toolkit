// Help text says what a command does, and does not claim a model it never calls.
//
// Written after the 2026-12-11 documentation audit: `suggestions` was
// "AI-powered" and `analyze` "AI-driven". Both write prompts for an assistant
// the user runs. Only `analyze --keywords` can call a model, and only with a
// Gemini key.
import { test } from "node:test"
import assert from "node:assert/strict"
import { project, run } from "./helpers.mjs"

const dir = project()
const COMMANDS = ["init", "generate", "analyze", "audit", "guide", "lint", "slop", "eval", "skills", "suggestions", "fix"]

test("no help text calls a command AI-powered or AI-driven", () => {
  const all = [run(dir, "--help"), ...COMMANDS.map((c) => run(dir, c, "--help"))]
  for (const r of all) {
    assert.equal(r.status, 0, r.all)
    assert.doesNotMatch(r.stdout, /AI[- ](powered|driven)/i)
  }
})

test("analyze says which part can call a model", () => {
  const help = run(dir, "analyze", "--help").stdout
  assert.match(help, /prompt/i, "it prepares prompts")
  assert.match(help, /GEMINI_API_KEY/, "and names the one mode that can call a model, with the key it needs")
})

test("suggestions says it calls no model, and --no-ai says what it leaves out", () => {
  const help = run(dir, "suggestions", "--help").stdout
  assert.match(help, /calls no model/i)
  assert.match(help, /--no-ai\s+leave the assistant prompts out/i)
})
