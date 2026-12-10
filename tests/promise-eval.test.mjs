// Every promise in evals/promise must hold for this checkout. The eval scores
// any version; this test makes it a gate for the one being built.
import { test } from "node:test"
import assert from "node:assert/strict"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { CONFIG, GOOD_POST, PROMISES, harness } from "../evals/promise/promises.mjs"

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..")
const h = harness(root)

for (const p of PROMISES) {
  test(`promise kept: ${p.promise}`, () => {
    assert.equal(Boolean(p.check(h)), true, `${p.id} (${p.source})`)
  })
}

test("robots.txt: one group per crawler, AI crawlers named, private paths closed", () => {
  const dir = h.project()
  h.run(dir, "generate", "--robots")
  const robots = h.read(dir, "public", "robots.txt")
  const agents = [...robots.matchAll(/^User-agent: (.+)$/gm)].map((m) => m[1])
  assert.equal(new Set(agents).size, agents.length, "no crawler appears twice")
  for (const bot of ["GPTBot", "OAI-SearchBot", "ChatGPT-User", "ClaudeBot", "Claude-User", "Google-Extended", "PerplexityBot", "CCBot"]) assert.ok(agents.includes(bot), bot)
  assert.match(robots, /User-agent: ClaudeBot\nAllow: \/\nDisallow: \/admin\/\n/, "open crawlers still keep out of private paths")
  assert.doesNotMatch(robots, /GoogleAnalytics|Google-Site-Verification/, "no groups for things that are not crawlers")
  assert.match(robots, /User-agent: \*\n[\s\S]*?Crawl-delay: 1/, "the crawl delay is in the one default group")
})

test("sitemap: a post is listed at its slug or its file name, never at a guess from its title", () => {
  const dir = h.project(undefined, {
    "2024-12-25-release-checklist.md": '---\ntitle: "A Title That Is Not The Address"\ndate: 2024-12-25\n---\n\nBody.\n',
    "notes.mdx": '---\ntitle: "Notes"\npermalink: "/field-notes/"\n---\n\nBody.\n',
  })
  h.run(dir, "generate", "--sitemap")
  const xml = h.read(dir, "public", "sitemap.xml")
  assert.ok(xml.includes("<loc>https://acme.test/blog/2024-12-25-release-checklist</loc>"))
  assert.ok(xml.includes("<loc>https://acme.test/blog/field-notes</loc>"))
  assert.ok(!xml.includes("a-title-that-is-not-the-address"))
})

test("call to action: one rule, counted separately from the SEO rules, and fixed without duplicates", () => {
  const line = "Want help with this? [Book a session](https://acme.test/book)."
  const config = { ...CONFIG, funnel: { ctaUrl: "https://acme.test/book/", ctaLine: line } }
  const dir = h.project(config)
  assert.equal(h.lint(dir).length, h.lint(h.project()).length + 1, "one extra rule, only with a call to action configured")
  const dry = h.run(dir, "fix", "content", "--dry-run", "--auto")
  assert.ok(dry.all.includes(`+ ${line}`), "the dry run shows the line it would add")
  h.run(dir, "fix", "content", "--auto")
  h.run(dir, "fix", "content", "--auto")
  assert.equal(h.read(dir, "content", "blog", "2024-12-25-release-checklist.md").split(line).length - 1, 1)
  // A line that does not contain the link would not satisfy the rule, so it is not applied.
  const wrong = h.project({ ...CONFIG, funnel: { ctaUrl: "https://acme.test/book", ctaLine: "Get in touch." } })
  h.run(wrong, "fix", "content", "--auto")
  assert.ok(!h.read(wrong, "content", "blog", "2024-12-25-release-checklist.md").includes("Get in touch."))
})

test("llms.txt: newest first, and sections only for content that exists", () => {
  const dir = h.project(CONFIG, {
    "2024-12-25-older.md": GOOD_POST,
    "2025-03-01-newer.md": GOOD_POST.replace("date: 2024-12-25", "date: 2025-03-01").replace("A Release Checklist That Keeps Your Content Honest", "A Newer Post About The Same Release Checklist"),
  })
  h.run(dir, "generate", "--llms")
  const txt = h.read(dir, "public", "llms.txt")
  assert.ok(txt.indexOf("2025-03-01-newer") < txt.indexOf("2024-12-25-older"))
  assert.ok(!txt.includes("## Services") && !txt.includes("## Next step"), "no empty sections, and no call to action when none is configured")
})
