// What init does with secrets is what it says it does.
//
// Written after the 2026-12-11 documentation audit. With prompts, init said the
// Search Console key in secrets/ was "(git-ignored)" and never wrote
// .gitignore, printed `export GSC_CREDENTIALS_FILE=...` although nothing reads
// that variable, and saved the Gemini API key as plain text in gtm.config.js,
// a file that is committed.
//
// The prompts need a terminal, which the suite does not have, so these tests
// call the same functions the prompts call.
import { test } from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { createRequire } from "node:module"
import { fileURLToPath } from "node:url"
import { CONFIG, project, run } from "./helpers.mjs"

const require = createRequire(import.meta.url)
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..")
const init = require(path.join(root, "dist", "commands", "init.js"))
const { aiApiKey } = require(path.join(root, "dist", "utils", "ai-key.js"))
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "gtm-toolkit-test-"))

test("storing a key in secrets/ adds secrets/ to .gitignore", () => {
  const dir = tmp()
  assert.equal(init.ignoreSecretsFolder(dir), "added")
  assert.match(fs.readFileSync(path.join(dir, ".gitignore"), "utf8"), /^secrets\/$/m)
})

test("an existing .gitignore keeps its lines, and is not written twice", () => {
  const dir = tmp()
  fs.writeFileSync(path.join(dir, ".gitignore"), "node_modules/\n.env")
  assert.equal(init.ignoreSecretsFolder(dir), "added")
  const text = fs.readFileSync(path.join(dir, ".gitignore"), "utf8")
  assert.match(text, /^node_modules\/\n\.env\n/, "what was there stays, on its own lines")
  assert.equal(init.ignoreSecretsFolder(dir), "present")
  assert.equal(fs.readFileSync(path.join(dir, ".gitignore"), "utf8"), text)
})

test("a project that already ignores secrets is left alone", () => {
  for (const line of ["secrets", "secrets/", "/secrets/", "/secrets"]) {
    const dir = tmp()
    fs.writeFileSync(path.join(dir, ".gitignore"), `dist/\n${line}\n`)
    assert.equal(init.ignoreSecretsFolder(dir), "present", line)
  }
})

test("the config init builds from the prompts holds no API key", () => {
  const config = init.configFromAnswers({
    framework: "nextjs", folders: { publicDir: "public", contentDir: "content" },
    siteName: "Acme", siteUrl: "https://acme.test", defaultTitle: "Acme", defaultDescription: "Docs.",
    contentPath: "content", allowAIBots: true, enableGEO: true, analytics: {}, gscCredentialsPath: "./secrets/gsc-service-account.json",
  })
  assert.equal(JSON.stringify(config).includes("apiKey"), false)
  assert.equal(config.analytics.gsc.credentialsPath, "./secrets/gsc-service-account.json", "the key file is named by path, in the config")
})

test("init no longer tells you to export a variable nothing reads, or claims a folder is ignored without checking", () => {
  const built = fs.readFileSync(path.join(root, "dist", "commands", "init.js"), "utf8")
  assert.ok(!built.includes("GSC_CREDENTIALS_FILE"))
  assert.ok(!built.includes("(git-ignored)"))
  assert.ok(!/Gemini API Key/i.test(built), "and it does not ask for a key it would have to store")
})

test("the AI key comes from the environment, or from the config for projects that already keep it there", () => {
  assert.equal(aiApiKey({ ai: { apiKey: "from-config" } }, {}), "from-config")
  assert.equal(aiApiKey({}, { GEMINI_API_KEY: "from-env" }), "from-env")
  assert.equal(aiApiKey({ ai: { apiKey: "" } }, { GEMINI_API_KEY: "from-env" }), "from-env")
  assert.equal(aiApiKey({}, {}), undefined)
})

test("analyze --keywords names the environment variable when it has no credentials", () => {
  const r = run(project(CONFIG), "analyze", "--keywords", "release checklist")
  assert.equal(r.status, 1)
  assert.match(r.all, /GEMINI_API_KEY/)
})
