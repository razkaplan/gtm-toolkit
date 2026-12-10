// The package's links are how people and tools confirm that gtm-toolkit on
// npm is the official CLI documented at www.gtmascode.dev.
import { test } from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..")
const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"))

test("homepage is the product site, repository is the source", () => {
  assert.equal(pkg.name, "gtm-toolkit")
  assert.equal(pkg.homepage, "https://www.gtmascode.dev/toolkit")
  assert.equal(pkg.repository.url, "https://github.com/razkaplan/gtm-toolkit.git")
  assert.equal(pkg.bugs.url, "https://github.com/razkaplan/gtm-toolkit/issues")
  assert.equal(pkg.license, "MIT")
})

test("the CLI is installable: a bin entry that ships in the package", () => {
  assert.deepEqual(pkg.bin, { "gtm-toolkit": "dist/cli.js" })
  assert.ok(pkg.files.some((f) => f === "dist" || f.startsWith("dist")), "dist is published")
  assert.ok(!pkg.files.some((f) => f.startsWith("tests")), "tests are not published")
})

test("the changelog has an entry for the version being published", () => {
  const changelog = fs.readFileSync(path.join(root, "CHANGELOG.md"), "utf8")
  assert.ok(changelog.includes(`## [${pkg.version}]`), `CHANGELOG.md has no entry for ${pkg.version}`)
})
