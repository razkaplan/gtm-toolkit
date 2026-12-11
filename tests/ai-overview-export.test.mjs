// The AI overview keyword export gets as far as Search Console.
//
// Written after the 2026-12-11 documentation audit: the default filter starts
// with (?i), which Search Console (RE2) accepts and JavaScript does not. The
// export checked it with `new RegExp` first, so it failed on every run before
// asking Search Console anything.
import { test } from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"
import path from "node:path"
import { createRequire } from "node:module"
import { fileURLToPath } from "node:url"
import { CONFIG, project, run } from "./helpers.mjs"

const require = createRequire(import.meta.url)
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..")
const gsc = require(path.join(root, "dist", "integrations", "google-search-console.js"))

test("the default filter is accepted, and still asks Search Console to ignore case", () => {
  const expression = gsc.checkedSearchConsoleRegex()
  assert.ok(expression.startsWith("(?i)"), "RE2's ignore-case flag is sent as it is")
  assert.match(expression, /chatgpt/)
})

test("a filter of your own is checked the same way", () => {
  assert.equal(gsc.checkedSearchConsoleRegex("(?i)^how to"), "(?i)^how to")
  assert.equal(gsc.checkedSearchConsoleRegex("^how to"), "^how to")
  assert.throws(() => gsc.checkedSearchConsoleRegex("(unclosed"), /Invalid regex/)
  assert.throws(() => gsc.checkedSearchConsoleRegex("(?i)(unclosed"), /Invalid regex/)
})

test("generate no longer stops the export at the filter", () => {
  // Credentials that cannot sign: the export now fails where it should, at
  // Search Console, and not before.
  const dir = project({ ...CONFIG, analytics: { gsc: { enabled: true, credentialsPath: "secrets/gsc.json", siteUrl: "https://acme.test" } } })
  fs.mkdirSync(path.join(dir, "secrets"))
  fs.writeFileSync(path.join(dir, "secrets", "gsc.json"), JSON.stringify({ type: "service_account", client_email: "x@y.iam.gserviceaccount.com", private_key: "not a key", project_id: "p" }))
  const r = run(dir, "generate", "--sitemap")
  assert.doesNotMatch(r.all, /Invalid regex|Invalid regular expression/, r.all)
})
