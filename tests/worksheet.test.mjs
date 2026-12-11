// The worksheet: fix --worksheet lists the problems that need words, and
// fix --apply writes the answers in. These run the built CLI in a temp project.
import { test } from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"
import path from "node:path"
import { CONFIG, GOOD_POST, project, run } from "./helpers.mjs"

const FILE = "2024-12-25-release-checklist.md"
const sheetOf = (dir, name = "gtm-fixes.json") => JSON.parse(fs.readFileSync(path.join(dir, name), "utf8"))
const fill = (dir, answers, name = "gtm-fixes.json") => {
  const sheet = sheetOf(dir, name)
  for (const f of sheet.fixes) if (f.current in answers || f.rule in answers) f.replacement = answers[f.current] ?? answers[f.rule]
  fs.writeFileSync(path.join(dir, name), JSON.stringify(sheet))
}
const post = (dir) => fs.readFileSync(path.join(dir, "content", "blog", FILE), "utf8")

test("a clean post gives an empty worksheet", () => {
  const dir = project()
  const r = run(dir, "fix", "content", "--auto", "--worksheet")
  assert.equal(r.status, 0, r.all)
  assert.deepEqual(sheetOf(dir).fixes, [])
  assert.match(r.stdout, /0 problems need words/)
  assert.doesNotMatch(r.stdout, /GTM Toolkit v/, "no banner around output a script reads")
})

test("each image and each placeholder sentence gets its own entry", () => {
  const body = GOOD_POST + "\n![](/img/a.png)\n\nSee [the docs](#) for more. This part is fine.\n\n![](/img/b.png)\n\n![A labelled chart](/img/c.png)\n"
  const dir = project(CONFIG, { [FILE]: body })
  run(dir, "fix", "content", "--auto", "--worksheet")
  const fixes = sheetOf(dir).fixes
  assert.deepEqual(fixes.map((f) => [f.rule, f.current]), [
    ["SEO-020", "![](/img/a.png)"],
    ["SEO-020", "![](/img/b.png)"],
    ["SEO-031", "See [the docs](#) for more."],
  ])

  fill(dir, { "![](/img/a.png)": "Chart of checklist failures", "![](/img/b.png)": "Screenshot of [the] checklist", "See [the docs](#) for more.": "See [the docs](/docs) for more." })
  const r = run(dir, "fix", "--apply", "gtm-fixes.json")
  assert.equal(r.status, 0, r.all)
  const after = post(dir)
  assert.ok(after.includes("![Chart of checklist failures](/img/a.png)"))
  assert.ok(after.includes("![Screenshot of the checklist](/img/b.png)"), "brackets in alt text would break the image")
  assert.ok(after.includes("See [the docs](/docs) for more. This part is fine."))
  assert.ok(after.includes("![A labelled chart](/img/c.png)"), "an image that had alt text is untouched")
  assert.match(r.stdout, /3 written, 0 not written, 0 unanswered/)
})

test("an unanswered entry stays, and an answer that breaks the rule is not written", () => {
  const body = GOOD_POST.replace('summary: "A five-minute walkthrough of the release checklist we run on every post before it ships, and the mistakes it catches for us."', "summary: >\n  Too short\n  to pass.").replace("See [the full list](/docs/checklist) for each rule.", "")
  const dir = project(CONFIG, { [FILE]: body })
  run(dir, "fix", "content", "--auto", "--worksheet", "todo.json")
  assert.deepEqual(sheetOf(dir, "todo.json").fixes.map((f) => f.rule).sort(), ["SEO-004", "SEO-013"])
  assert.ok(!fs.existsSync(path.join(dir, "gtm-fixes.json")), "the worksheet goes where it was asked to go")

  // A link to another site is not an internal link.
  fill(dir, { "SEO-013": "Read [the guide](https://elsewhere.test/guide)." }, "todo.json")
  const first = run(dir, "fix", "--apply", "todo.json")
  assert.equal(first.status, 1)
  assert.equal(post(dir), body, "nothing was written")
  const left = sheetOf(dir, "todo.json").fixes
  assert.equal(left.length, 2)
  assert.match(left.find((f) => f.rule === "SEO-013").refused, /internal link/i)
  assert.equal(left.find((f) => f.rule === "SEO-004").refused, undefined)
  assert.match(first.stdout, /0 written, 1 not written, 1 unanswered/)

  fill(dir, { "SEO-013": "The steps are in [the full list](/docs/checklist).", "SEO-004": "A walkthrough of the release checklist we run on every post before it ships, the order of its steps, and the mistakes it catches." }, "todo.json")
  const second = run(dir, "fix", "--apply", "todo.json")
  assert.equal(second.status, 0, second.all)
  const after = post(dir)
  assert.match(after, /^summary: "A walkthrough of the release checklist/m)
  assert.doesNotMatch(after, /Too short|to pass\./, "a value written over several lines is replaced whole")
  assert.ok(after.trimEnd().endsWith("The steps are in [the full list](/docs/checklist)."))
  assert.deepEqual(sheetOf(dir, "todo.json").fixes, [])
})

test("apply says so when there is no worksheet, and a dry run writes none", () => {
  const dir = project()
  const r = run(dir, "fix", "--apply", "nope.json")
  assert.equal(r.status, 1)
  assert.match(r.stderr, /No worksheet at nope\.json/)
  run(dir, "fix", "content", "--auto", "--dry-run", "--worksheet")
  assert.ok(!fs.existsSync(path.join(dir, "gtm-fixes.json")))
})
