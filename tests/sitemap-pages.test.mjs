// The sitemap lists pages the site has, and ranks posts by nothing site-specific.
//
// Written after the 2026-12-11 documentation audit: every sitemap listed
// /about, /services, /blog and /contact whether or not the site had them, and
// posts in the categories "gtm", "SEO" and "OUT-OF-STEALTH" (the author's own
// blog) got a higher priority.
import { test } from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"
import path from "node:path"
import { CONFIG, GOOD_POST, project, run } from "./helpers.mjs"

const sitemapFor = (config = CONFIG, posts) => {
  const dir = project(config, posts)
  const r = run(dir, "generate", "--sitemap")
  assert.equal(r.status, 0, r.all)
  return fs.readFileSync(path.join(dir, "public", "sitemap.xml"), "utf8")
}
const locs = (xml) => [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1])
const priorityOf = (xml, loc) => xml.match(new RegExp(`<loc>${loc.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}</loc>[\\s\\S]*?<priority>([\\d.]+)</priority>`))[1]

test("by default the sitemap lists the home page and the posts, and guesses no other page", () => {
  assert.deepEqual(locs(sitemapFor()).sort(), ["https://acme.test/", "https://acme.test/blog/2024-12-25-release-checklist"])
})

test("sitemap.pages adds the pages you name", () => {
  const xml = sitemapFor({ ...CONFIG, sitemap: { pages: ["/pricing", "about", "/blog/"] } })
  const listed = locs(xml)
  for (const page of ["https://acme.test/pricing", "https://acme.test/about", "https://acme.test/blog"]) assert.ok(listed.includes(page), page)
  assert.equal(listed.filter((l) => l === "https://acme.test/").length, 1, "the home page is listed once")
  assert.ok(!listed.includes("https://acme.test/contact"))
})

test("no category is worth more than another", () => {
  const post = (category) => GOOD_POST.replace('category: "playbooks"', `category: "${category}"`)
  const xml = sitemapFor(CONFIG, { "2024-12-25-a.md": post("gtm"), "2024-12-25-b.md": post("playbooks"), "2024-12-25-c.md": post("OUT-OF-STEALTH") })
  const p = (name) => priorityOf(xml, `https://acme.test/blog/2024-12-25-${name}`)
  assert.equal(p("a"), p("b"))
  assert.equal(p("c"), p("b"))
})
