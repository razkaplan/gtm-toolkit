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

test("the README states the real number of lint rules", async () => {
  // The README said "50+ SEO rules" while the linter had 16.
  const { createRequire } = await import("node:module")
  let rules
  try {
    rules = createRequire(import.meta.url)("../dist/core/seo-rules.js").SEO_RULES
  } catch {
    return // dist is not built; `npm test` builds it first
  }
  const readme = fs.readFileSync(path.join(root, "README.md"), "utf8")
  const claims = [...readme.matchAll(/(\d+)\+? (?:proven )?SEO (?:rules|guard rails)/g)].map((m) => m[0])
  assert.ok(claims.length >= 3, "the README still says how many rules there are")
  for (const claim of claims) assert.match(claim, new RegExp(`^${rules.length} `), `"${claim}" but there are ${rules.length} rules`)
  assert.equal(readme.includes(`What’s New in ${pkg.version}`), true, "the README has a section for the version being published")
})

test("the built-in eval and the third-party notice ship in the package", () => {
  for (const f of ["evals/promise/promises.mjs", "evals/promise/run.mjs", "THIRD_PARTY_NOTICES.md"]) {
    assert.ok(pkg.files.includes(f), `${f} is published`)
    assert.ok(fs.existsSync(path.join(root, f)), `${f} exists`)
  }
  // The eval must run from an install: nothing outside the package, and no dependency of its own.
  const promises = fs.readFileSync(path.join(root, "evals/promise/promises.mjs"), "utf8")
  const imports = [...promises.matchAll(/^import .* from "([^"]+)"/gm)].map((m) => m[1])
  assert.ok(imports.length > 0 && imports.every((name) => name.startsWith("node:")), `only Node built-ins: ${imports}`)
})
