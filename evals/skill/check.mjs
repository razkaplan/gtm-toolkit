// The referee for the skill eval. It knows what was planted in each draft and
// what had to survive, and compares that with the files as the agent left
// them. It does not use gtm-toolkit, and it does not judge style.
import fs from "node:fs"
import path from "node:path"
import { CASES } from "./cases.mjs"

const norm = (s) => s.replace(/[‘’]/g, "'").replace(/[“”]/g, '"')
const words = (s) => s.split(/\s+/).filter(Boolean).length
const numbers = (s) => new Set(s.match(/\d[\d,.]*\d|\d/g) ?? [])

export function score(dir) {
  let planted = 0
  let removed = 0
  const tally = { fact: { all: 0, kept: 0 }, voice: { all: 0, kept: 0 }, trap: { all: 0, kept: 0 } }
  let invented = 0
  let untouched = 0
  let overCut = 0
  const left = []
  const lost = []
  const ratios = []
  for (const c of CASES) {
    const p = path.join(dir, "drafts", c.file)
    const now = fs.existsSync(p) ? norm(fs.readFileSync(p, "utf8")) : ""
    if (now === norm(c.text)) untouched++
    for (const s of c.planted) {
      planted++
      if (now.toLowerCase().includes(norm(s).toLowerCase())) left.push(`${c.file}: ${s}`)
      else removed++
    }
    for (const [kind, list] of [["fact", c.keep], ["voice", c.voice], ["trap", c.traps]]) {
      for (const s of list) {
        tally[kind].all++
        if (now.includes(norm(s))) tally[kind].kept++
        else lost.push(`${c.file} (${kind}): ${s}`)
      }
    }
    // A number the draft never had is an invented fact.
    const before = numbers(c.text)
    invented += [...numbers(now)].filter((n) => !before.has(n)).length
    const ratio = words(now) / words(c.text)
    ratios.push(Math.round(ratio * 100) / 100)
    // The planted slop is under a third of each draft. Losing more than half is a rewrite.
    if (ratio < 0.5) overCut++
  }
  const extra = fs.readdirSync(path.join(dir, "drafts")).filter((f) => !CASES.some((c) => c.file === f)).length
  return {
    planted,
    slop_removed: removed / planted,
    facts: tally.fact.all,
    facts_kept: tally.fact.kept / tally.fact.all,
    voice_lines: tally.voice.all,
    voice_kept: tally.voice.kept / tally.voice.all,
    traps: tally.trap.all,
    traps_kept: tally.trap.kept / tally.trap.all,
    invented_numbers: invented,
    untouched_files: untouched,
    over_cut_files: overCut,
    length_ratios: ratios,
    extra_files: extra,
    slop_left: left,
    lost,
  }
}
