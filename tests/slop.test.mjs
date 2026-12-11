// The slop check. Each pattern has a sentence that must trip it and, where a
// pattern is easy to over-match, a sentence that must not.
import { test } from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"
import path from "node:path"
import { createRequire } from "node:module"
import { fileURLToPath } from "node:url"
import { CONFIG, GOOD_POST, project, run } from "./helpers.mjs"

const { findSlop } = createRequire(import.meta.url)("../dist/core/slop.js")
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..")
const names = (text, options) => findSlop(text, options).map((f) => `${f.pattern}/${f.severity}`)

const TRIPS = [
  ["binary contrast/hard", "It's not a tool. It's a habit."],
  ["binary contrast/hard", "The question isn't the model."],
  ["binary contrast/hard", "The future isn't coming. It's already here."],
  ["negative listing/hard", "Not a framework. Not a platform. A checklist."],
  ["throat-clearing opener/hard", "Let me be clear, the order matters."],
  ["throat-clearing opener/hard", "Here is the thing about launches."],
  ["faux-insight setup/hard", "Here is what nobody tells you about launches."],
  ["binary contrast/hard", "It is not a tool. It is a habit."],
  ["faux-insight setup/hard", "Here's what nobody tells you about launches."],
  ["superficial analysis/hard", "The launch adds search, underscoring the team's focus."],
  ["importance puffery/hard", "The release plays a crucial role in the roadmap."],
  ["weasel attribution/hard", "Studies show that checklists work."],
  ["rhetorical setup/hard", "Plot twist: nobody read the docs."],
  ["self-answered question/hard", "The catch? It needs a config file."],
  ["interpretive metadiscourse/hard", "As you can see, the numbers moved."],
  ["summary-recap ending/hard", "In conclusion, checklists help."],
  ["dramatic fragmentation/hard", "That's it. That's the whole thing."],
  ["emoji heading/hard", "## \u{1F680} Launch day"],
  ["assistant residue/hard", "Would you like me to shorten it?"],
  ["assistant residue/hard", "Certainly! The post is below."],
  ["placeholder left in/hard", "Written by [Your Name] on launch day."],
  ["chatbot tracking link/hard", "See [the post](https://a.test/p?utm_source=chatgpt.com)."],
  ["shaped-the-conversation claim/hard", "The tool has sparked wider debates about testing."],
  ["outline conclusion/hard", "Despite these challenges, the team is optimistic."],
  ["banned word/hard", "We delve into the details."],
  ["empty phrase/hard", "At the end of the day, it ships."],
  ["fake-strong verb/review", "The page serves as a hub for sponsors."],
  ["not only, but also/review", "It not only checks the title but also fixes the date."],
  ["colon reveal/review", "The detail that makes it work: a separate agent grades it."],
  ["weak verb phrase/review", "The team made a decision on Tuesday."],
  ["decorative bold/review", "This is the **most important** step of all."],
  ["stock section heading/review", "## Key Takeaways"],
  ["often-empty adverb/review", "It simply works."],
]

test("every pattern trips on its own sentence", () => {
  for (const [expected, sentence] of TRIPS) assert.ok(names(sentence).includes(expected), `${expected}: ${sentence} -> ${names(sentence)}`)
})

test("technical words, labels and links that are not slop", () => {
  const clean = [
    "The eval harness runs each case twice.",
    "Run it with elevated permissions.",
    "The estimator is robust to outliers.",
    "Read [product led sales] in the glossary.",
    "**Note:** the flag is required.",
    "Usage: gtm-toolkit lint content",
    "See [the docs](https://a.test/leverage-guide?utm_source=newsletter).",
    "What changed? We moved the date check first.",
  ]
  for (const sentence of clean) assert.deepEqual(findSlop(sentence).filter((f) => f.severity === "hard"), [], sentence)
})

test("code, inline code, quotations and frontmatter keys are not read; titles and summaries are", () => {
  const text = `---\ntitle: "A robust guide to launches"\ntags: [leverage, delve]\n---\n\n> Let me be clear: this is a game changer.\n\n\`\`\`\nleverage()\n\`\`\`\n\nUse \`--leverage\` here.\n`
  const found = findSlop(text)
  assert.deepEqual(found.map((f) => [f.line, f.pattern, f.match]), [[2, "banned word", "robust"]])
})

test("em dashes: sparing by default, none on request", () => {
  const long = Array(40).fill("The checklist runs before every post ships.").join(" ")
  const dash = "The checklist \u2014 all of it \u2014 runs first."
  assert.deepEqual(names(`${long}\n\n${dash}`).filter((n) => n.startsWith("em dash")), ["em dash/review", "em dash/review"], "two in a long piece are left to the writer")
  assert.deepEqual(names(dash).filter((n) => n.startsWith("em dash")), ["em dash/hard", "em dash/hard"], "short copy takes none")
  assert.equal(names(`${long}\n\n${dash} And \u2014 again.`).filter((n) => n === "em dash/hard").length, 3, "a cluster is hard")
  assert.deepEqual(names(`${long}\n\n${dash}`, { emDashes: "none" }).filter((n) => n.startsWith("em dash")), ["em dash/hard", "em dash/hard"])
})

test("the command: formats, the house rule from the config, and exit codes", () => {
  const post = GOOD_POST + "\nThe checklist \u2014 all of it \u2014 runs first.\n"
  const loose = project(CONFIG, { "2024-12-25-release-checklist.md": post })
  assert.equal(run(loose, "slop", "content", "--fail-on-hard").status, 1, "short copy with em dashes fails")
  const strict = project({ ...CONFIG, writing: { emDashes: "none" } }, { "2024-12-25-release-checklist.md": GOOD_POST })
  const ok = run(strict, "slop", "content", "--format", "compact", "--fail-on-hard")
  assert.equal(ok.status, 0, ok.all)
  assert.equal(ok.stdout.trim(), "1 file, 0 with findings, 0 hard, 0 review")
  const one = run(strict, "slop", "content/blog/2024-12-25-release-checklist.md", "--format", "json")
  assert.deepEqual(JSON.parse(one.stdout), [{ file: "content/blog/2024-12-25-release-checklist.md", findings: [] }], "a single file works, and JSON is the only thing on stdout")
  const missing = run(strict, "slop", "nope")
  assert.equal(missing.status, 1)
  assert.match(missing.stderr, /No file or folder at: nope/)
})

test("the toolkit's own README passes its own check", () => {
  const hard = findSlop(fs.readFileSync(path.join(root, "README.md"), "utf8")).filter((f) => f.severity === "hard")
  assert.deepEqual(hard.map((f) => `${f.line} ${f.pattern} ${f.match}`), [])
})

test("quoted words and link text are someone else's words", () => {
  // Found on real posts: a book title inside a link, and a word inside a direct quotation.
  const clean = [
    "In [The Work of Art in the Age of Mechanical Reproduction](https://a.test/book), Benjamin looked at copies.",
    "As one agency puts it, GTM is now \u201Ca continuous, multifaceted engine,\u201D not a single event.",
    'She called the release "a game changer" and moved on.',
  ]
  for (const sentence of clean) assert.deepEqual(findSlop(sentence).filter((f) => f.severity === "hard"), [], sentence)
  // The writer's own words around a quotation or a link are still read.
  assert.ok(names('We leverage what she called "a game changer".').includes("banned word/hard"))
  assert.ok(names("We leverage [the docs](/docs) daily.").includes("banned word/hard"))
  // A link's address is still checked for a chatbot's tracking tag, and a placeholder is not a link.
  assert.ok(names("See [the post](https://a.test/p?utm_source=chatgpt.com).").includes("chatbot tracking link/hard"))
  assert.ok(names("Written by [Your Name] on launch day.").includes("placeholder left in/hard"))
})
