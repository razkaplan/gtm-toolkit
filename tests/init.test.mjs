import { test } from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"
import path from "node:path"
import { CONFIG, GOOD_POST, project, run, lintJson, failed } from "./helpers.mjs"

test("init --yes sets a project up without asking anything", () => {
  const dir = project(null)
  const r = run(dir, "init", "--yes", "--skip-install", "--site-url", "https://acme.test", "--site-name", "Acme Docs", "--analytics", "none")
  assert.equal(r.status, 0, r.all)
  const cfgPath = path.join(dir, "gtm.config.js")
  assert.ok(fs.existsSync(cfgPath), "gtm.config.js is written")
  const cfg = JSON.parse(fs.readFileSync(cfgPath, "utf8").replace(/^module\.exports = /, "").replace(/;\s*$/, ""))
  assert.equal(cfg.seo.siteUrl, "https://acme.test")
  assert.equal(cfg.seo.siteName, "Acme Docs")
  assert.equal(cfg.robots.sitemapUrl, "https://acme.test/sitemap.xml")
  assert.equal(cfg.robots.allowAIBots, true)
  // And the project works straight away.
  assert.equal(run(dir, "lint", "content/blog", "--fail-on-error").status, 0)
})

test("init --yes refuses to guess the site URL", () => {
  const dir = project(null)
  const r = run(dir, "init", "--yes", "--skip-install")
  assert.equal(r.status, 1)
  assert.match(r.all, /--site-url/)
  assert.ok(!fs.existsSync(path.join(dir, "gtm.config.js")), "no config that points at a placeholder domain")
})

test("init --yes changes nothing but gtm.config.js, and takes the other flags", () => {
  const dir = project(null)
  fs.mkdirSync(path.join(dir, "app"), { recursive: true })
  const layout = "export default function Layout({ children }) { return <html><body>{children}</body></html> }\n"
  fs.writeFileSync(path.join(dir, "app", "layout.tsx"), layout)
  const before = fs.readdirSync(dir).sort()
  const r = run(dir, "init", "--yes", "--skip-install", "--site-url", "https://acme.test/", "--content-path", "posts", "--ga4-id", "G-ABCDE12345", "--no-ai-bots")
  assert.equal(r.status, 0, r.all)
  assert.deepEqual(fs.readdirSync(dir).sort(), [...before, "gtm.config.js"].sort(), "one new file")
  assert.equal(fs.readFileSync(path.join(dir, "app", "layout.tsx"), "utf8"), layout, "the layout is not touched")
  const cfg = JSON.parse(fs.readFileSync(path.join(dir, "gtm.config.js"), "utf8").replace(/^module\.exports = /, "").replace(/;\s*$/, ""))
  assert.equal(cfg.seo.siteUrl, "https://acme.test", "no trailing slash")
  assert.equal(cfg.seo.siteName, "acme.test", "the host name stands in for a missing site name")
  assert.equal(cfg.content.contentPath, "posts")
  assert.equal(cfg.analytics.ga4.measurementId, "G-ABCDE12345")
  assert.equal(cfg.analytics.posthog, undefined)
  assert.equal(cfg.robots.allowAIBots, false)
  const fresh = project(null)
  assert.equal(run(fresh, "init", "--yes", "--site-url", "https://acme.test", "--ga4-id", "nope").status, 1, "a malformed GA4 id is refused")
  assert.ok(!fs.existsSync(path.join(fresh, "gtm.config.js")), "and no config is written")
})

// Written after the 2026-12-11 documentation audit: init replaced an existing
// gtm.config.js without asking, with prompts and with --yes.
test("init --yes refuses to replace a gtm.config.js that exists", () => {
  const dir = project()
  const cfgPath = path.join(dir, "gtm.config.js")
  const before = fs.readFileSync(cfgPath, "utf8")
  const r = run(dir, "init", "--yes", "--skip-install", "--site-url", "https://other.test")
  assert.equal(r.status, 1, r.all)
  assert.equal(fs.readFileSync(cfgPath, "utf8"), before, "the config is untouched")
  assert.match(r.all, /already exists/)
  assert.match(r.all, /--force/, "it says how to replace it on purpose")
})

test("init --yes --force replaces it", () => {
  const dir = project()
  const r = run(dir, "init", "--yes", "--force", "--skip-install", "--site-url", "https://other.test")
  assert.equal(r.status, 0, r.all)
  assert.ok(fs.readFileSync(path.join(dir, "gtm.config.js"), "utf8").includes("https://other.test"))
})

test("init with prompts and no terminal to answer on also leaves an existing config alone", () => {
  const dir = project()
  const cfgPath = path.join(dir, "gtm.config.js")
  const before = fs.readFileSync(cfgPath, "utf8")
  const r = run(dir, "init", "--skip-install")
  assert.equal(r.status, 1, r.all)
  assert.equal(fs.readFileSync(cfgPath, "utf8"), before)
  assert.match(r.all, /--force/)
})

// Written after the 2026-12-11 documentation audit: --framework defaulted to
// "nextjs" and beat detection, so an Astro project was told "Detected
// framework: nextjs" and given nextjs settings.
const withPackage = (deps) => {
  const dir = project(null)
  fs.writeFileSync(path.join(dir, "package.json"), JSON.stringify({ name: "site", dependencies: deps }))
  return dir
}
const readConfig = (dir) => JSON.parse(fs.readFileSync(path.join(dir, "gtm.config.js"), "utf8").replace(/^module\.exports = /, "").replace(/;\s*$/, ""))

test("init detects the framework from package.json and uses its folders", () => {
  const dir = withPackage({ astro: "^5.0.0" })
  const r = run(dir, "init", "--yes", "--skip-install", "--site-url", "https://acme.test")
  assert.equal(r.status, 0, r.all)
  assert.match(r.all, /Detected framework: astro/)
  const cfg = readConfig(dir)
  assert.equal(cfg.framework, "astro")
  assert.equal(cfg.content.contentPath, "src/content", "Astro keeps content in src/content")
  assert.equal(cfg.content.outputPath, "public", "robots.txt belongs in the folder Astro serves, not in its build output")
})

test("--framework beats detection, and is not reported as detected", () => {
  const dir = withPackage({ astro: "^5.0.0" })
  const r = run(dir, "init", "--yes", "--skip-install", "--site-url", "https://acme.test", "--framework", "nuxt")
  assert.equal(readConfig(dir).framework, "nuxt")
  assert.doesNotMatch(r.all, /Detected framework/)
  assert.match(r.all, /--framework/)
})

test("with nothing to detect, init says so and falls back to nextjs settings", () => {
  const dir = project(null)
  const r = run(dir, "init", "--yes", "--skip-install", "--site-url", "https://acme.test")
  assert.doesNotMatch(r.all, /Detected framework/, "nothing was detected")
  assert.match(r.all, /No framework detected/)
  const cfg = readConfig(dir)
  assert.equal(cfg.framework, "nextjs")
  assert.equal(cfg.content.contentPath, "content")
  assert.equal(cfg.content.outputPath, "public")
})

test("a framework the toolkit has no settings for is recorded as custom", () => {
  const dir = withPackage({ gatsby: "^5.0.0" })
  run(dir, "init", "--yes", "--skip-install", "--site-url", "https://acme.test")
  const cfg = readConfig(dir)
  assert.equal(cfg.framework, "custom")
  assert.equal(cfg.content.outputPath, "static", "Gatsby serves static/")
})
