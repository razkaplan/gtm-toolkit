// Every key init writes, and every key the README documents, is read by a command.
//
// Written after the 2026-12-11 documentation audit. No command read
// content.blogPath, geo.optimizeForAI, geo.structuredData, ai.model,
// ai.assistant, seo.twitterHandle, seo.facebookAppId, analytics.ga4 or
// analytics.posthog, and the Gemini client had the model name hard-coded.
// Each is now either used or no longer written.
import { test } from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"
import path from "node:path"
import { createRequire } from "node:module"
import { fileURLToPath } from "node:url"
import { CONFIG, project, run } from "./helpers.mjs"

const require = createRequire(import.meta.url)
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..")
const dist = (...p) => require(path.join(root, "dist", ...p))
const readConfig = (dir) => JSON.parse(fs.readFileSync(path.join(dir, "gtm.config.js"), "utf8").replace(/^module\.exports = /, "").replace(/;\s*$/, ""))
const metaFor = (config) => {
  const dir = project(config)
  const r = run(dir, "generate", "--meta")
  assert.equal(r.status, 0, r.all)
  return JSON.parse(fs.readFileSync(path.join(dir, "seo", "meta-tags.json"), "utf8"))
}

test("init --yes writes no key that nothing reads", () => {
  const dir = project(null)
  run(dir, "init", "--yes", "--skip-install", "--site-url", "https://acme.test")
  const cfg = readConfig(dir)
  assert.deepEqual(Object.keys(cfg).sort(), ["analytics", "content", "framework", "geo", "robots", "seo"])
  assert.deepEqual(Object.keys(cfg.content).sort(), ["contentPath", "outputPath"])
  assert.deepEqual(cfg.geo, { enabled: true })
})

test("the config built from the prompts is as lean", () => {
  const cfg = dist("commands", "init.js").configFromAnswers({
    framework: "nextjs", folders: { publicDir: "public", contentDir: "content" },
    siteName: "Acme", siteUrl: "https://acme.test", defaultTitle: "Acme", defaultDescription: "Docs.",
    contentPath: "content", allowAIBots: true, enableGEO: false, analytics: {}, gscCredentialsPath: null,
  })
  assert.deepEqual(Object.keys(cfg).sort(), ["analytics", "content", "framework", "geo", "robots", "seo"])
  assert.deepEqual(cfg.geo, { enabled: false })
  assert.equal(cfg.content.blogPath, undefined)
})

test("seo.twitterHandle and seo.facebookAppId reach the meta tags", () => {
  const meta = metaFor({ ...CONFIG, seo: { ...CONFIG.seo, twitterHandle: "acmedocs", facebookAppId: "1234567890" } })
  assert.equal(meta.twitter.site, "@acmedocs", "the handle is written with its @")
  assert.equal(meta.facebook.appId, "1234567890")
  const plain = metaFor(CONFIG)
  assert.equal(plain.twitter.site, undefined)
  assert.equal(plain.facebook, undefined, "nothing is added for a key that is not set")
})

test("analytics.ga4 and analytics.posthog reach the meta tags, for the code that builds the page head", () => {
  const meta = metaFor({ ...CONFIG, analytics: { ga4: { measurementId: "G-ABCDE12345", enabled: true }, posthog: { apiKey: "phc_test", host: "https://eu.posthog.com", enabled: true } } })
  assert.deepEqual(meta.analytics, { ga4: { measurementId: "G-ABCDE12345" }, posthog: { apiKey: "phc_test", host: "https://eu.posthog.com" } })
  const off = metaFor({ ...CONFIG, analytics: { ga4: { measurementId: "G-ABCDE12345", enabled: false } } })
  assert.equal(off.analytics, undefined, "a provider that is switched off is left out")
})

test("ai.model picks the Gemini model, and the client no longer carries a hard-coded one", () => {
  const { aiModel, DEFAULT_AI_MODEL } = dist("utils", "ai-key.js")
  assert.equal(aiModel({ ai: { model: "gemini-9-test" } }), "gemini-9-test")
  assert.equal(aiModel({}), DEFAULT_AI_MODEL)
  assert.notEqual(DEFAULT_AI_MODEL, "gemini-pro")
  const { AIClient } = dist("ai", "client.js")
  assert.equal(new AIClient("not-a-key", "gemini-9-test").modelName, "gemini-9-test")
  assert.equal(new AIClient("not-a-key").modelName, DEFAULT_AI_MODEL)
  assert.ok(!fs.readFileSync(path.join(root, "dist", "ai", "client.js"), "utf8").includes("gemini-pro"))
})

test("the README documents no key that nothing reads", () => {
  const readme = fs.readFileSync(path.join(root, "README.md"), "utf8")
  for (const key of ["blogPath", "optimizeForAI", "structuredData", "ai.assistant"]) assert.ok(!readme.includes(key), key)
  for (const key of ["seo.twitterHandle", "seo.facebookAppId", "analytics.ga4", "analytics.posthog", "ai.model"]) assert.ok(readme.includes(key), `${key} is documented now that it is read`)
})
