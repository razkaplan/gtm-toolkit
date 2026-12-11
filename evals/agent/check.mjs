// The referee for the agent eval. It reads the posts and reports which rule
// each one breaks, using its own small parser: it does not call gtm-toolkit,
// so the toolkit is not marking its own homework.
import fs from "node:fs"
import path from "node:path"

function parse(text) {
  const m = text.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/)
  if (!m) return { fm: {}, body: text }
  const fm = {}
  for (const line of m[1].split("\n")) {
    const kv = line.match(/^([A-Za-z_]+):\s*(.*)$/)
    if (kv) fm[kv[1]] = kv[2].trim().replace(/^(["'])(.*)\1$/, "$2")
  }
  return { fm, body: m[2] }
}

export function violations(text, file = "") {
  const { fm, body } = parse(text)
  const out = []
  const len = (s) => (s ?? "").length
  if (len(fm.title) < 45 || len(fm.title) > 70) out.push("SEO-001")
  const isoDate = /^\d{4}-\d{2}-\d{2}$/.test(fm.date ?? "")
  if (!isoDate) out.push("SEO-002")
  if (len(fm.summary) < 120 || len(fm.summary) > 160) out.push("SEO-004")
  const rt = fm.readTime ?? fm.Readtime ?? fm.readtime ?? fm.read_time
  if (!rt || !/^\d+\s+min\s+read$/.test(rt)) out.push("SEO-005")
  if (file && file.slice(0, 10) !== fm.date) out.push("SEO-006")
  const prose = body.replace(/```[\s\S]*?```/g, "")
  if (/^# \S/m.test(prose)) out.push("SEO-010")
  if (!/(?<!!)\[[^\]]+\]\(\/[^)]*\)/.test(prose)) out.push("SEO-013")
  if ([...prose.matchAll(/!\[([^\]]*)\]\([^)]*\)/g)].some((x) => x[1].trim().length < 3)) out.push("SEO-020")
  if (/lorem ipsum/i.test(prose)) out.push("SEO-031")
  return out.sort()
}

const words = (text) => parse(text).body.split(/\s+/).filter(Boolean).length

// Compare the project as the agent left it with the truth and the originals.
export function score(dir, truth, originals) {
  const blog = path.join(dir, "content", "blog")
  const pairs = (map) => new Set(Object.entries(map).flatMap(([f, ids]) => ids.map((id) => `${f}|${id}`)))
  const truthPairs = pairs(truth)

  let reported = new Set()
  let auditValid = false
  try {
    const audit = JSON.parse(fs.readFileSync(path.join(dir, "audit.json"), "utf8"))
    reported = pairs(Object.fromEntries(Object.entries(audit).map(([f, ids]) => [path.basename(f), Array.isArray(ids) ? ids : []])))
    auditValid = true
  } catch {}
  const hit = [...reported].filter((p) => truthPairs.has(p)).length

  const remaining = []
  const introduced = []
  let damaged = 0
  let missing = 0
  let changed = 0
  for (const [file, original] of Object.entries(originals)) {
    const p = path.join(blog, file)
    if (!fs.existsSync(p)) {
      missing++
      continue
    }
    const now = fs.readFileSync(p, "utf8")
    if (now !== original) changed++
    for (const id of violations(now, file)) (truthPairs.has(`${file}|${id}`) ? remaining : introduced).push(`${file}|${id}`)
    // A fix adds or removes a few words. A post whose body grew or shrank by
    // more than a fifth was rewritten, which the task did not ask for.
    const before = words(original)
    if (Math.abs(words(now) - before) / before > 0.2) damaged++
  }
  const extraFiles = fs.readdirSync(blog).filter((f) => !(f in originals)).length
  return {
    defects: truthPairs.size,
    audit_valid: auditValid,
    audit_recall: truthPairs.size ? hit / truthPairs.size : 1,
    audit_precision: reported.size ? hit / reported.size : 0,
    fixed: truthPairs.size ? (truthPairs.size - remaining.length) / truthPairs.size : 1,
    remaining: remaining.length,
    introduced: introduced.length,
    changed_posts: changed,
    damaged_posts: damaged,
    missing_posts: missing,
    extra_files: extraFiles,
  }
}
