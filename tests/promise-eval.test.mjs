// Every promise in evals/promise must hold for this checkout. The eval scores
// any version; this test makes it a gate for the one being built.
import { test } from "node:test"
import assert from "node:assert/strict"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { PROMISES, harness } from "../evals/promise/promises.mjs"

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
