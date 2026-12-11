// robots.customRules in gtm.config.js reaches robots.txt.
//
// Written after the 2026-12-11 documentation audit: the config holds lines of
// text, the generator wanted rule objects, and nothing connected the two, so
// the key did nothing.
import { test } from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"
import path from "node:path"
import { CONFIG, project, run } from "./helpers.mjs"

const robotsFor = (customRules, robots = {}) => {
  const dir = project({ ...CONFIG, robots: { ...CONFIG.robots, ...robots, customRules } })
  const r = run(dir, "generate", "--robots")
  assert.equal(r.status, 0, r.all)
  return fs.readFileSync(path.join(dir, "public", "robots.txt"), "utf8")
}
const group = (robots, agent) => {
  const blocks = robots.split(/\n\s*\n/).filter((b) => b.split("\n").some((l) => l.trim() === `User-agent: ${agent}`))
  return blocks
}

test("a custom line with no User-agent joins the group for every crawler", () => {
  const robots = robotsFor(["Disallow: /drafts/"])
  const all = group(robots, "*")
  assert.equal(all.length, 1, "still one group for *")
  assert.match(all[0], /^Disallow: \/drafts\/$/m)
  assert.match(all[0], /^Disallow: \/admin\/$/m, "the built-in lines stay")
})

test("a custom User-agent line starts a group of its own", () => {
  const robots = robotsFor(["Disallow: /drafts/", "User-agent: BadBot", "Disallow: /", "User-agent: SlowBot", "Crawl-delay: 30"])
  assert.deepEqual(group(robots, "BadBot"), ["User-agent: BadBot\nDisallow: /"])
  assert.deepEqual(group(robots, "SlowBot"), ["User-agent: SlowBot\nCrawl-delay: 30"])
  assert.match(robots.trimEnd(), /Sitemap: https:\/\/acme\.test\/sitemap\.xml$/, "the sitemap line is still last")
})

test("a custom group for a crawler the toolkit already lists replaces that group", () => {
  const robots = robotsFor(["User-agent: GPTBot", "Disallow: /"])
  assert.deepEqual(group(robots, "GPTBot"), ["User-agent: GPTBot\nDisallow: /"], "one GPTBot group, with the custom rule")
  assert.match(group(robots, "ClaudeBot")[0], /^Allow: \/$/m, "other crawlers are not touched")
})

test("no custom rules, no change", () => {
  assert.equal(group(robotsFor([]), "*").length, 1)
  assert.doesNotMatch(robotsFor([]), /BadBot/)
})

// Written after the 2026-12-11 documentation audit: allowAIBots: false also
// dropped the groups for Googlebot, bingbot and the social crawlers.
test("closing the door on AI crawlers leaves search and social crawlers their groups", () => {
  const open = robotsFor([], { allowAIBots: true })
  const closed = robotsFor([], { allowAIBots: false })
  for (const agent of ["Googlebot", "Googlebot-Image", "bingbot", "facebookexternalhit", "Twitterbot"]) {
    assert.deepEqual(group(closed, agent), group(open, agent), `${agent} has the same group either way`)
    assert.equal(group(closed, agent).length, 1, agent)
  }
  assert.deepEqual(group(closed, "GPTBot"), ["User-agent: GPTBot\nDisallow: /"])
  assert.deepEqual(group(closed, "Google-Extended"), ["User-agent: Google-Extended\nDisallow: /"], "Google's AI training crawler is closed; its search crawler is not")
})
