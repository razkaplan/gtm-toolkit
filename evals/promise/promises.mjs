// The promise eval: every promise the README and the docs make about
// gtm-toolkit, as a check that runs the CLI in a throwaway project.
//
// It runs against any version, so a published release and a local build can
// be scored on the same scale:
//
//   node evals/promise/run.mjs --label local
//   node evals/promise/run.mjs --package /path/to/node_modules/gtm-toolkit --label 0.5.4
//
// A promise passes or fails; there is no partial credit. The score is the
// share of promises kept.
import { spawnSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"

export const CONFIG = {
  framework: "nextjs",
  analytics: {},
  seo: { siteName: "Acme Docs", siteUrl: "https://acme.test", defaultTitle: "Acme Docs", defaultDescription: "Docs for Acme.", keywords: ["release checklist"] },
  content: { contentPath: "content", blogPath: "content/blog", outputPath: "public" },
  robots: { allowAIBots: true, customRules: [], sitemapUrl: "https://acme.test/sitemap.xml" },
  geo: { enabled: true, optimizeForAI: true, structuredData: true },
}

export const GOOD_POST = `---
title: "A Release Checklist That Keeps Your Content Honest"
date: 2024-12-25
category: "playbooks"
summary: "A five-minute walkthrough of the release checklist we run on every post before it ships, and the mistakes it catches for us."
readTime: "6 min read"
---

Every post we publish goes through a release checklist first. It takes five minutes and it catches the mistakes we used to ship.

## What the checklist covers

The list is short. It checks the title, the summary, the date and the links. See [the full list](/docs/checklist) for each rule.

## Why it is worth five minutes

A broken link or a missing summary costs more to fix after launch than before it.
`
// A post with three mechanical problems (date, read time, an H1 in the body)
// and five that need a writer (title, summary, alt text, placeholder, link).
export const MESSY_POST = `---
title: "Launch notes"
date: 10/01/2025
category: "playbooks"
summary: "What we shipped."
---

# Launch notes

We shipped the release checklist update. Lorem ipsum dolor sit amet. It changes the order of the steps.

![](/img/chart.png)
`
// A post with eight planted AI-writing patterns, one or two per line.
export const SLOPPY_POST = `---
title: "Launch Notes for the January Release Checklist Update"
date: 2025-01-10
category: "playbooks"
summary: "What we shipped in the January release checklist update, why we changed the order of the steps, and what it means for your next launch."
readTime: "1 min read"
---
Here's the thing: this is not a checklist, it's a habit.

We leverage the checklist on every post, highlighting our commitment to quality.

The update marks a pivotal moment for the team.

I hope this helps! Let me know if you'd like a shorter version.

Read [the announcement](https://acme.test/news?utm_source=chatgpt.com) for the details.

The result? Fewer broken links.
`
const FILE = "2024-12-25-release-checklist.md"

export function harness(packageDir) {
  const cli = path.join(packageDir, "dist", "cli.js")
  const project = (config = CONFIG, posts = { [FILE]: GOOD_POST }) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gtm-promise-"))
    if (config) fs.writeFileSync(path.join(dir, "gtm.config.js"), `module.exports = ${JSON.stringify(config, null, 2)};`)
    fs.mkdirSync(path.join(dir, "content", "blog"), { recursive: true })
    for (const [name, body] of Object.entries(posts)) fs.writeFileSync(path.join(dir, "content", "blog", name), body)
    return dir
  }
  const run = (dir, ...args) => {
    const r = spawnSync(process.execPath, [cli, ...args], { cwd: dir, encoding: "utf8", env: { ...process.env, FORCE_COLOR: "0", NO_COLOR: "1" }, input: "", timeout: 60000 })
    return { status: r.status, stdout: r.stdout ?? "", stderr: r.stderr ?? "", all: `${r.stdout ?? ""}\n${r.stderr ?? ""}` }
  }
  // Findings for one file, whatever else the CLI prints around the JSON.
  const lint = (dir) => {
    const out = run(dir, "lint", "content/blog", "--format", "json").stdout
    const start = out.indexOf("[")
    const report = JSON.parse(out.slice(start))
    return report[0].findings
  }
  const failedRules = (dir) => lint(dir).filter((f) => !f.passed).map((f) => f.rule)
  const read = (dir, ...p) => fs.readFileSync(path.join(dir, ...p), "utf8")
  const readme = fs.existsSync(path.join(packageDir, "README.md")) ? fs.readFileSync(path.join(packageDir, "README.md"), "utf8") : ""
  return { project, run, lint, failedRules, read, readme, post: (edit) => ({ [FILE]: edit(GOOD_POST) }), file: (dir) => path.join(dir, "content", "blog", FILE) }
}

const has = (list, rule) => list.includes(rule)

export const PROMISES = [
  {
    id: "setup-without-terminal",
    promise: "A project can be set up in CI or by a script, with no prompts",
    source: 'README: "Developer-First: CLI tools, Git hooks, and CI/CD integration"',
    check: (h) => {
      const dir = h.project(null)
      const r = h.run(dir, "init", "--yes", "--skip-install", "--site-url", "https://acme.test")
      return r.status === 0 && fs.existsSync(path.join(dir, "gtm.config.js")) && h.read(dir, "gtm.config.js").includes("https://acme.test")
    },
  },
  {
    id: "lint-uses-config",
    promise: "lint uses the keywords in gtm.config.js",
    source: 'README: "Configurable SEO Keywords: Define your own primary and secondary keywords in gtm.config.js"',
    check: (h) => {
      const dir = h.project({ ...CONFIG, seo: { ...CONFIG.seo, keywords: ["zebra crossing"] } })
      const out = h.run(dir, "lint", "content/blog").all
      return out.includes("zebra crossing") && !/Cannot find module|Failed to load config/.test(out)
    },
  },
  {
    id: "valid-post-passes",
    promise: "A post that follows the documented frontmatter has no errors",
    source: "Docs quick start, step 3",
    check: (h) => {
      const dir = h.project()
      return h.run(dir, "lint", "content/blog", "--fail-on-error").status === 0 && h.lint(dir).filter((f) => !f.passed && f.severity === "error").length === 0
    },
  },
  {
    id: "unquoted-date",
    promise: "date: 2024-12-25, written without quotes, is a valid date",
    source: "Docs quick start, frontmatter template",
    check: (h) => !has(h.failedRules(h.project()), "SEO-002") && !has(h.failedRules(h.project()), "SEO-006"),
  },
  {
    id: "catches-short-title",
    promise: "lint flags a title that is too short",
    source: 'README: "Automated compliance checking"',
    check: (h) => has(h.failedRules(h.project(CONFIG, h.post((p) => p.replace("A Release Checklist That Keeps Your Content Honest", "Release checklist")))), "SEO-001"),
  },
  {
    id: "catches-missing-alt",
    promise: "lint flags an image with no alt text",
    source: 'README: SEO rules, "Images have meaningful alt text"',
    check: (h) => has(h.failedRules(h.project(CONFIG, h.post((p) => p + "\n![](/img/chart.png)\n"))), "SEO-020"),
  },
  {
    id: "catches-placeholder",
    promise: "lint flags placeholder text left in a post",
    source: 'README: SEO rules, "No placeholder links or lorem ipsum"',
    check: (h) => has(h.failedRules(h.project(CONFIG, h.post((p) => p + "\nLorem ipsum dolor sit amet.\n"))), "SEO-031"),
  },
  {
    id: "catches-no-internal-link",
    promise: "lint flags a post with no internal link",
    source: 'README: SEO rules, "At least one internal link"',
    check: (h) => has(h.failedRules(h.project(CONFIG, h.post((p) => p.replace("See [the full list](/docs/checklist) for each rule.", "See the full list for each rule.")))), "SEO-013"),
  },
  {
    id: "image-is-not-a-link",
    promise: "An image is not counted as an internal link",
    source: 'README: SEO rules, "At least one internal link"',
    check: (h) => {
      const post = (p) => p.replace("See [the full list](/docs/checklist) for each rule.", "See the full list for each rule.") + "\n![Diagram of the checklist](/img/checklist.png)\n"
      return has(h.failedRules(h.project(CONFIG, h.post(post))), "SEO-013")
    },
  },
  {
    id: "json-is-json",
    promise: "--format json prints JSON that a program can parse as is",
    source: 'README: "console or JSON output"',
    check: (h) => {
      try {
        return Array.isArray(JSON.parse(h.run(h.project(), "lint", "content/blog", "--format", "json").stdout))
      } catch {
        return false
      }
    },
  },
  {
    id: "compact-output",
    promise: "--format compact prints one line per problem, nothing for a clean file, and one summary line",
    source: 'README: "Working with a coding agent"',
    check: (h) => {
      const dir = h.project(CONFIG, {
        "2024-12-25-clean.md": GOOD_POST,
        "2024-12-25-broken.md": GOOD_POST.replace("A Release Checklist That Keeps Your Content Honest", "Short").replace('readTime: "6 min read"\n', ""),
      })
      const r = h.run(dir, "lint", "content/blog", "--format", "compact")
      const lines = r.stdout.trim().split("\n")
      return (
        lines.length === 3 &&
        /^content\/blog\/2024-12-25-broken\.md: SEO-001 error: /.test(lines[0]) &&
        /^content\/blog\/2024-12-25-broken\.md: SEO-005 error: /.test(lines[1]) &&
        /^2 files, 1 with problems, 2 errors, 0 warnings$/.test(lines[2]) &&
        !r.stdout.includes("\u001b")
      )
    },
  },
  {
    id: "guide-command",
    promise: "gtm-toolkit guide prints a short working guide: the check and fix loop, every rule, and which rules fix themselves",
    source: 'README: "Working with a coding agent"',
    check: (h) => {
      const r = h.run(h.project(), "guide")
      const rules = h.lint(h.project()).map((f) => f.rule)
      const out = r.stdout
      return r.status === 0 && out.split("\n").length <= 70 && rules.every((id) => out.includes(id)) && /--format compact/.test(out) && /fix[^\n]*--auto/.test(out) && /SEO-002[^\n]*\(auto\)/.test(out) && /--worksheet/.test(out) && /fix --apply/.test(out)
    },
  },
  {
    id: "fix-is-rerunnable",
    promise: "fix can be run again after it has fixed things, with or without a plan on disk, and reports nothing left to do",
    source: 'README: "Working with a coding agent"',
    check: (h) => {
      const dir = h.project(CONFIG, h.post((p) => p.replace('readTime: "6 min read"\n', "")))
      h.run(dir, "suggestions", "content", "--no-ai")
      const first = h.run(dir, "fix", "content", "--auto")
      const second = h.run(dir, "fix", "content", "--auto")
      return first.status === 0 && /Applied: 1/.test(first.all) && second.status === 0 && !/Failed: [1-9]/.test(second.all) && h.failedRules(dir).length === 0
    },
  },
  {
    id: "exit-codes",
    promise: "--fail-on-error exits 1 when a post has an error and 0 when none does",
    source: "Docs: CI usage",
    check: (h) => {
      const bad = h.project(CONFIG, h.post((p) => p.replace("A Release Checklist That Keeps Your Content Honest", "Short")))
      return h.run(bad, "lint", "content/blog", "--fail-on-error").status === 1 && h.run(h.project(), "lint", "content/blog", "--fail-on-error").status === 0
    },
  },
  {
    id: "rule-count-is-true",
    promise: "The number of rules the README states is the number of rules that run",
    source: "README, feature list",
    check: (h) => {
      const claims = [...h.readme.matchAll(/(\d+)\+? (?:proven )?SEO (?:rules|guard rails)/g)].map((m) => Number(m[1]))
      const actual = h.lint(h.project()).length
      return claims.length > 0 && claims.every((n) => n === actual) && !/\d+\+ (?:proven )?SEO (?:rules|guard rails)/.test(h.readme)
    },
  },
  {
    id: "robots-from-config",
    promise: "robots.txt carries the sitemap address from the config",
    source: 'README: "Smart robots.txt"',
    check: (h) => {
      const dir = h.project()
      h.run(dir, "generate", "--robots")
      return /^Sitemap: https:\/\/acme\.test\/sitemap\.xml$/m.test(h.read(dir, "public", "robots.txt"))
    },
  },
  {
    id: "robots-ai-switch",
    promise: "allowAIBots: false blocks AI crawlers, true lets them in",
    source: 'README: "robots.txt with AI bot controls"',
    check: (h) => {
      const closed = h.project({ ...CONFIG, robots: { ...CONFIG.robots, allowAIBots: false } })
      h.run(closed, "generate", "--robots")
      const open = h.project()
      h.run(open, "generate", "--robots")
      return /User-agent: GPTBot\nDisallow: \/\n/.test(h.read(closed, "public", "robots.txt")) && !/User-agent: GPTBot\nDisallow: \/\n/.test(h.read(open, "public", "robots.txt"))
    },
  },
  {
    id: "robots-current-crawlers",
    promise: "The AI crawler controls cover the crawlers in use today: GPTBot, ClaudeBot, Google-Extended, PerplexityBot",
    source: 'README: "AI bot controls (GPT, Claude, Gemini, Bing)"',
    check: (h) => {
      const dir = h.project({ ...CONFIG, robots: { ...CONFIG.robots, allowAIBots: false } })
      h.run(dir, "generate", "--robots")
      const robots = h.read(dir, "public", "robots.txt")
      return ["GPTBot", "ClaudeBot", "Google-Extended", "PerplexityBot"].every((bot) => new RegExp(`User-agent: ${bot}\\nDisallow: /`).test(robots))
    },
  },
  {
    id: "robots-well-formed",
    promise: "robots.txt has one group per crawler",
    source: "Implied by generating a robots.txt at all",
    check: (h) => {
      const dir = h.project()
      h.run(dir, "generate", "--robots")
      const agents = [...h.read(dir, "public", "robots.txt").matchAll(/^User-agent: (.+)$/gm)].map((m) => m[1])
      return new Set(agents).size === agents.length
    },
  },
  {
    id: "sitemap-lists-posts",
    promise: "sitemap.xml lists every post under the site's own domain",
    source: 'Docs quick start: "Builds public/sitemap.xml from static routes + markdown content"',
    check: (h) => {
      const dir = h.project(CONFIG, { [FILE]: GOOD_POST, "2025-01-10-second-post.md": GOOD_POST.replace("2024-12-25", "2025-01-10") })
      h.run(dir, "generate", "--sitemap")
      const xml = h.read(dir, "public", "sitemap.xml")
      const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1])
      return locs.every((l) => l.startsWith("https://acme.test")) && locs.filter((l) => l.includes("/blog/") && l !== "https://acme.test/blog/").length === 2
    },
  },
  {
    id: "sitemap-urls-exist",
    promise: "A post's address in the sitemap is the address the post is served at: its slug, or its file name",
    source: "Implied: a sitemap of addresses that do not exist is harmful",
    check: (h) => {
      const dir = h.project(CONFIG, { [FILE]: GOOD_POST, "2025-01-10-has-slug.md": GOOD_POST.replace("2024-12-25", "2025-01-10").replace('readTime:', 'slug: "custom-address"\nreadTime:') })
      h.run(dir, "generate", "--sitemap")
      const xml = h.read(dir, "public", "sitemap.xml")
      return xml.includes("<loc>https://acme.test/blog/2024-12-25-release-checklist</loc>") && xml.includes("<loc>https://acme.test/blog/custom-address</loc>")
    },
  },
  {
    id: "never-overwrites",
    promise: "generate does not overwrite a robots.txt or sitemap.xml that already exists",
    source: "CLI output: \"Skipping to avoid overriding\"",
    check: (h) => {
      const dir = h.project()
      fs.mkdirSync(path.join(dir, "public"))
      fs.writeFileSync(path.join(dir, "public", "robots.txt"), "mine\n")
      h.run(dir, "generate", "--all")
      return h.read(dir, "public", "robots.txt") === "mine\n"
    },
  },
  {
    id: "meta-template-written",
    promise: "generate --meta writes the template it reports",
    source: 'Docs quick start: "Adds a meta tags template when --meta is passed"',
    check: (h) => {
      const dir = h.project()
      const before = new Set(walk(dir))
      const r = h.run(dir, "generate", "--meta")
      const created = walk(dir).filter((f) => !before.has(f) && !f.includes("reports"))
      return r.status === 0 && created.some((f) => /meta/i.test(f) && fs.readFileSync(f, "utf8").includes("Acme Docs"))
    },
  },
  {
    id: "audit-agrees-with-lint",
    promise: "audit and lint report the same number of issues for the same content",
    source: "Both describe themselves as running the SEO rules",
    check: (h) => {
      const dir = h.project(CONFIG, h.post((p) => p.replace("A Release Checklist That Keeps Your Content Honest", "Short")))
      const m = h.run(dir, "audit", "--content").all.match(/(\d+) files?, (\d+) issues?/)
      return Boolean(m) && Number(m[2]) === h.failedRules(dir).length
    },
  },
  {
    id: "suggestions-writes-plan",
    promise: "suggestions writes a plan to fix-execution-plan.md",
    source: "CLI help",
    check: (h) => {
      const dir = h.project(CONFIG, h.post((p) => p.replace('readTime: "6 min read"\n', "")))
      return h.run(dir, "suggestions", "content", "--no-ai").status === 0 && fs.existsSync(path.join(dir, "fix-execution-plan.md"))
    },
  },
  {
    id: "dry-run-is-dry",
    promise: "fix --dry-run changes no file",
    source: "CLI help",
    check: (h) => {
      const dir = h.project(CONFIG, h.post((p) => p.replace("date: 2024-12-25", 'date: "December 25, 2024"')))
      const before = h.read(dir, "content", "blog", FILE)
      h.run(dir, "suggestions", "content", "--no-ai")
      const r = h.run(dir, "fix", "content", "--dry-run", "--auto")
      return r.status === 0 && h.read(dir, "content", "blog", FILE) === before
    },
  },
  {
    id: "fix-applies-fixes",
    promise: "suggestions followed by fix repairs what it calls auto-fixable",
    source: 'README: "fix: Apply fixes"',
    check: (h) => {
      const dir = h.project(CONFIG, h.post((p) => p.replace("date: 2024-12-25", 'date: "December 25, 2024"')))
      h.run(dir, "suggestions", "content", "--no-ai")
      h.run(dir, "fix", "content", "--auto")
      return /^date: "?2024-12-25"?$/m.test(h.read(dir, "content", "blog", FILE)) && !has(h.failedRules(dir), "SEO-002")
    },
  },
  {
    id: "fix-reports-failures",
    promise: "fix says so, and exits non-zero, when it could not apply a fix",
    source: "Implied by a command that reports results",
    check: (h) => {
      const dir = h.project(CONFIG, h.post((p) => p.replace("date: 2024-12-25", 'date: "03/04/2024"')))
      const before = h.read(dir, "content", "blog", FILE)
      h.run(dir, "suggestions", "content", "--no-ai")
      const r = h.run(dir, "fix", "content", "--auto")
      return r.status !== 0 && /Failed: 1/.test(r.all) && h.read(dir, "content", "blog", FILE) === before
    },
  },
  {
    id: "gap-prompt-knows-content",
    promise: "analyze --gaps builds its prompt from the content you already have",
    source: 'CLI: "Identify opportunities across your own content footprint"',
    check: (h) => {
      const out = h.run(h.project(), "analyze", "--gaps").all
      return /Release Checklist/i.test(out) && !/no topics recorded/i.test(out)
    },
  },
  {
    id: "cta-rule",
    promise: "With a call to action configured, lint flags every post that does not link to it, and stays silent when none is configured",
    source: 'README: "Funnel: every post leads somewhere"',
    check: (h) => {
      const funnel = { ...CONFIG, funnel: { ctaUrl: "https://acme.test/book" } }
      const without = h.failedRules(h.project(funnel))
      const withLink = h.failedRules(h.project(funnel, h.post((p) => p + "\nWant help with this? [Book a session](https://acme.test/book).\n")))
      const unconfigured = h.lint(h.project()).map((f) => f.rule)
      return has(without, "GTM-001") && !has(withLink, "GTM-001") && !unconfigured.includes("GTM-001")
    },
  },
  {
    id: "cta-autofix",
    promise: "With a call-to-action line configured, fix --auto adds it to posts that lack it, once",
    source: 'README: "Funnel: every post leads somewhere"',
    check: (h) => {
      const line = "Want help with this? [Book a session](https://acme.test/book)."
      const dir = h.project({ ...CONFIG, funnel: { ctaUrl: "https://acme.test/book", ctaLine: line } })
      h.run(dir, "fix", "content", "--auto")
      h.run(dir, "fix", "content", "--auto")
      const text = h.read(dir, "content", "blog", "2024-12-25-release-checklist.md")
      return text.split(line).length === 2 && text.trimEnd().endsWith(line) && !has(h.failedRules(dir), "GTM-001")
    },
  },
  {
    id: "llms-txt",
    promise: "generate --llms writes llms.txt: the site, each post with its address, date and summary, and the call to action",
    source: 'README: "Funnel: be readable by AI assistants"',
    check: (h) => {
      const dir = h.project({ ...CONFIG, funnel: { ctaUrl: "https://acme.test/book", ctaText: "Book a session" } })
      const r = h.run(dir, "generate", "--llms")
      const txt = h.read(dir, "public", "llms.txt")
      fs.writeFileSync(path.join(dir, "public", "llms.txt"), "mine\n")
      h.run(dir, "generate", "--llms")
      return (
        r.status === 0 &&
        txt.startsWith("# Acme Docs\n") &&
        /^> Docs for Acme\.$/m.test(txt) &&
        // Each line carries the date, so an assistant can tell how fresh a post is.
        txt.includes("- [A Release Checklist That Keeps Your Content Honest](https://acme.test/blog/2024-12-25-release-checklist): 2024-12-25. A five-minute walkthrough") &&
        txt.includes("[Book a session](https://acme.test/book)") &&
        h.read(dir, "public", "llms.txt") === "mine\n"
      )
    },
  },
  {
    id: "worksheet-lists-the-writing",
    promise: "fix --auto --worksheet makes the mechanical fixes and writes a worksheet with one entry for each thing that needs words, with the current text",
    source: 'README: "Working with a coding agent"',
    check: (h) => {
      const dir = h.project(CONFIG, { "2025-01-10-launch-notes.md": MESSY_POST })
      const r = h.run(dir, "fix", "content", "--auto", "--worksheet")
      if (r.status !== 0 || !fs.existsSync(path.join(dir, "gtm-fixes.json"))) return false
      const sheet = JSON.parse(h.read(dir, "gtm-fixes.json"))
      const by = Object.fromEntries(sheet.fixes.map((f) => [f.rule, f]))
      const post = h.read(dir, "content", "blog", "2025-01-10-launch-notes.md")
      return (
        // The mechanical fixes were made and are not in the worksheet.
        /^date: 2025-01-10$/m.test(post) && /^readTime: /m.test(post) && !by["SEO-002"] && !by["SEO-005"] && !by["SEO-010"] &&
        by["SEO-001"].current === "Launch notes" &&
        by["SEO-004"].current === "What we shipped." &&
        by["SEO-020"].current === "![](/img/chart.png)" &&
        by["SEO-031"].current === "Lorem ipsum dolor sit amet." &&
        by["SEO-013"].current === "" &&
        sheet.fixes.every((f) => f.replacement === null && f.file === "content/blog/2025-01-10-launch-notes.md" && typeof f.needs === "string")
      )
    },
  },
  {
    id: "worksheet-apply",
    promise: "fix --apply writes the filled-in worksheet into the posts; an answer that still breaks its rule is not written and stays in the worksheet with the reason",
    source: 'README: "Working with a coding agent"',
    check: (h) => {
      const dir = h.project(CONFIG, { "2025-01-10-launch-notes.md": MESSY_POST })
      h.run(dir, "fix", "content", "--auto", "--worksheet")
      const sheet = JSON.parse(h.read(dir, "gtm-fixes.json"))
      const answers = {
        "SEO-001": "Too short",
        "SEO-004": "What we shipped in the January release checklist update, why we changed the order of the steps, and what it means for your next launch.",
        "SEO-020": "Bar chart of release checklist failures per month",
        "SEO-031": "",
        "SEO-013": "The full list is in [the release checklist](/docs/checklist).",
      }
      for (const f of sheet.fixes) f.replacement = answers[f.rule]
      fs.writeFileSync(path.join(dir, "gtm-fixes.json"), JSON.stringify(sheet))
      const first = h.run(dir, "fix", "--apply", "gtm-fixes.json")
      const post = h.read(dir, "content", "blog", "2025-01-10-launch-notes.md")
      const left = JSON.parse(h.read(dir, "gtm-fixes.json")).fixes
      const firstOk =
        first.status === 1 && // one answer was refused
        post.includes('title: "Launch notes"') && // the short title was not written
        post.includes(answers["SEO-004"]) && post.includes("![Bar chart of release checklist failures per month](/img/chart.png)") && !/lorem ipsum/i.test(post) && post.includes(answers["SEO-013"]) &&
        left.length === 1 && left[0].rule === "SEO-001" && left[0].replacement === null && /9 chars/.test(left[0].refused) &&
        /SEO-001/.test(first.stdout)
      left[0].replacement = "Release Checklist Launch Notes for the January Update"
      fs.writeFileSync(path.join(dir, "gtm-fixes.json"), JSON.stringify({ fixes: left }))
      const second = h.run(dir, "fix", "--apply", "gtm-fixes.json")
      const errors = h.lint(dir).filter((f) => !f.passed && f.severity === "error")
      return firstOk && second.status === 0 && errors.length === 0 && JSON.parse(h.read(dir, "gtm-fixes.json")).fixes.length === 0
    },
  },
  {
    id: "guide-for-agents",
    promise: "guide --agents prints a short block for a project's agent instructions (AGENTS.md, CLAUDE.md): the check, the worksheet loop, and where the rules are",
    source: 'README: "Working with a coding agent"',
    check: (h) => {
      const out = h.run(h.project(), "guide", "--agents").stdout
      return (
        out.startsWith("## Content checks (gtm-toolkit)") &&
        out.split("\n").length <= 14 &&
        /lint <path> --format compact/.test(out) && /fix <path> --auto --worksheet/.test(out) && /fix --apply gtm-fixes\.json/.test(out) && /gtm-toolkit guide/.test(out) &&
        h.readme.includes("gtm-toolkit guide --agents >> AGENTS.md")
      )
    },
  },
  {
    id: "slop-finds-patterns",
    promise: "gtm-toolkit slop names each AI-writing pattern it finds, with the file, the line and a fix, and --fail-on-hard exits 1",
    source: 'README: "Catch AI slop before it ships"',
    check: (h) => {
      const dir = h.project(CONFIG, { "2025-01-10-launch-notes.md": SLOPPY_POST })
      const r = h.run(dir, "slop", "content", "--format", "compact", "--fail-on-hard")
      const lines = r.stdout.trim().split("\n")
      const at = (n, pattern) => lines.some((l) => l.startsWith(`content/blog/2025-01-10-launch-notes.md:${n}: ${pattern} (hard): `) && l.includes(" -> "))
      return (
        r.status === 1 &&
        at(8, "throat-clearing opener") && at(8, "binary contrast") && at(10, "banned word") && at(10, "superficial analysis") && at(12, "importance puffery") &&
        at(14, "assistant residue") && at(16, "chatbot tracking link") && at(18, "self-answered question") &&
        /^1 file, 1 with findings, \d+ hard, \d+ review$/.test(lines.at(-1))
      )
    },
  },
  {
    id: "slop-leaves-good-writing",
    promise: "slop reports nothing hard in plain writing, and does not read code blocks, inline code or quoted text",
    source: 'README: "Catch AI slop before it ships"',
    check: (h) => {
      const quoted = GOOD_POST + "\n> Let me be clear: this is a game changer.\n\n```\nleverage = robust_delve()\n```\n\nThe flag is `--leverage`, and the eval harness runs it.\n"
      const dir = h.project(CONFIG, { "2024-12-25-release-checklist.md": quoted })
      const r = h.run(dir, "slop", "content", "--format", "json")
      const report = JSON.parse(r.stdout)
      return r.status === 0 && report.length === 1 && report[0].findings.filter((f) => f.severity === "hard").length === 0
    },
  },
  {
    id: "eval-built-in",
    promise: "gtm-toolkit eval checks the installed copy against the promises in this README and prints the score; it exits 1 when one is broken",
    source: 'README: "Check your install"',
    check: (h) => {
      // Run on one other promise, so the eval does not run itself.
      const one = h.run(h.project(), "eval", "--only", "valid-post-passes")
      const list = h.run(h.project(), "eval", "--list")
      const none = h.run(h.project(), "eval", "--only", "no-such-promise")
      return one.status === 0 && /1 of 1 promises kept, 100%/.test(one.stdout) && /promises\s+built in/.test(list.stdout) && /agent/.test(list.stdout) && none.status === 1
    },
  },
  {
    id: "skill-installs",
    promise: "skills add no-ai-slop copies the bundled skill into the project's .claude/skills, and never replaces a copy someone has edited unless told to",
    source: 'README: "The no-ai-slop skill"',
    check: (h) => {
      const dir = h.project()
      const first = h.run(dir, "skills", "add", "no-ai-slop")
      const skill = path.join(dir, ".claude", "skills", "no-ai-slop")
      const files = fs.existsSync(skill) ? fs.readdirSync(skill).sort() : []
      const again = h.run(dir, "skills", "add", "no-ai-slop")
      fs.appendFileSync(path.join(skill, "SKILL.md"), "\nMy own rule.\n")
      const refused = h.run(dir, "skills", "add", "no-ai-slop")
      const kept = h.read(dir, ".claude", "skills", "no-ai-slop", "SKILL.md").includes("My own rule.")
      const forced = h.run(dir, "skills", "add", "no-ai-slop", "--force")
      return (
        first.status === 0 && JSON.stringify(files) === JSON.stringify(["SKILL.md", "eval.md", "patterns.md"]) &&
        /^name: no-ai-slop$/m.test(h.read(dir, ".claude", "skills", "no-ai-slop", "SKILL.md")) &&
        again.status === 0 && /up to date/.test(again.stdout) &&
        refused.status === 1 && kept &&
        forced.status === 0 && !h.read(dir, ".claude", "skills", "no-ai-slop", "SKILL.md").includes("My own rule.") &&
        /no-ai-slop/.test(h.run(dir, "skills", "list").stdout) && h.run(dir, "skills", "add", "nope").status === 1
      )
    },
  },
  {
    id: "generate-follows-config-paths",
    promise: "generate reads posts from content.contentPath and writes robots.txt, sitemap.xml and llms.txt to content.outputPath, and audit looks in the same folders",
    source: 'README: "Configuration", the content.contentPath and content.outputPath row',
    check: (h) => {
      const dir = h.project({ ...CONFIG, content: { contentPath: "posts", outputPath: "static" } }, {})
      fs.mkdirSync(path.join(dir, "posts", "blog"), { recursive: true })
      fs.writeFileSync(path.join(dir, "posts", "blog", FILE), GOOD_POST)
      const r = h.run(dir, "generate", "--all")
      const written = ["robots.txt", "sitemap.xml", "llms.txt"].every((f) => fs.existsSync(path.join(dir, "static", f)))
      return (
        r.status === 0 && written && !fs.existsSync(path.join(dir, "public")) &&
        h.read(dir, "static", "sitemap.xml").includes("/blog/2024-12-25-release-checklist</loc>") &&
        /No issues found/.test(h.run(dir, "audit", "--technical").all)
      )
    },
  },
  {
    id: "robots-custom-rules",
    promise: "robots.customRules is written into robots.txt: loose lines join the group for every crawler, and a User-agent line starts a group that replaces the generated one",
    source: 'README: "Configuration", the robots.customRules row',
    check: (h) => {
      const dir = h.project({ ...CONFIG, robots: { ...CONFIG.robots, customRules: ["Disallow: /drafts/", "User-agent: GPTBot", "Disallow: /"] } })
      h.run(dir, "generate", "--robots")
      const groups = h.read(dir, "public", "robots.txt").split(/\n\s*\n/)
      const of = (agent) => groups.filter((g) => g.split("\n").includes(`User-agent: ${agent}`))
      return of("*").length === 1 && /^Disallow: \/drafts\/$/m.test(of("*")[0]) && of("GPTBot").length === 1 && of("GPTBot")[0] === "User-agent: GPTBot\nDisallow: /"
    },
  },
  {
    id: "generate-force-refreshes",
    promise: "generate leaves a file that exists alone, and with --force writes the chosen files again so the sitemap and llms.txt follow new posts",
    source: 'README: "Quick Start" and the generate row of "Commands"',
    check: (h) => {
      const dir = h.project()
      h.run(dir, "generate", "--all")
      fs.appendFileSync(path.join(dir, "public", "robots.txt"), "\n# edited by hand\n")
      fs.writeFileSync(path.join(dir, "content", "blog", "2025-03-01-newer.md"), GOOD_POST.replace("date: 2024-12-25", "date: 2025-03-01"))
      const plain = h.run(dir, "generate", "--all")
      const untouched = !h.read(dir, "public", "sitemap.xml").includes("2025-03-01-newer") && h.read(dir, "public", "robots.txt").includes("# edited by hand")
      const forced = h.run(dir, "generate", "--sitemap", "--llms", "--force")
      return (
        plain.status === 0 && untouched && /--force/.test(plain.all) && forced.status === 0 &&
        h.read(dir, "public", "sitemap.xml").includes("2025-03-01-newer") && h.read(dir, "public", "llms.txt").includes("2025-03-01-newer") &&
        h.read(dir, "public", "robots.txt").includes("# edited by hand")
      )
    },
  },
  {
    id: "init-keeps-existing-config",
    promise: "init does not replace a gtm.config.js that exists: --yes stops with exit code 1 unless --force is passed",
    source: 'README: "Quick Start"',
    check: (h) => {
      const dir = h.project()
      const before = h.read(dir, "gtm.config.js")
      const refused = h.run(dir, "init", "--yes", "--skip-install", "--site-url", "https://other.test")
      const kept = h.read(dir, "gtm.config.js") === before
      const forced = h.run(dir, "init", "--yes", "--force", "--skip-install", "--site-url", "https://other.test")
      return refused.status === 1 && kept && /--force/.test(refused.all) && forced.status === 0 && h.read(dir, "gtm.config.js").includes("https://other.test")
    },
  },
  {
    id: "init-detects-framework",
    promise: "init reads the framework from package.json and uses its content and public folders; --framework overrides it",
    source: 'README: "Quick Start"',
    check: (h) => {
      const config = (dir) => JSON.parse(h.read(dir, "gtm.config.js").replace(/^module\.exports = /, "").replace(/;\s*$/, ""))
      const astro = () => {
        const dir = h.project(null)
        fs.writeFileSync(path.join(dir, "package.json"), JSON.stringify({ name: "site", dependencies: { astro: "^5.0.0" } }))
        return dir
      }
      const detected = astro()
      const r = h.run(detected, "init", "--yes", "--skip-install", "--site-url", "https://acme.test")
      const overridden = astro()
      h.run(overridden, "init", "--yes", "--skip-install", "--site-url", "https://acme.test", "--framework", "nuxt")
      const c = config(detected)
      return r.status === 0 && /Detected framework: astro/.test(r.all) && c.framework === "astro" && c.content.contentPath === "src/content" && c.content.outputPath === "public" && config(overridden).framework === "nuxt"
    },
  },
  {
    id: "honest-exit-codes",
    promise: "A command that could not do what was asked exits 1: analyze --keywords without credentials, and a word where a flag was meant; audit with no flag runs both audits",
    source: 'README: "Commands"',
    check: (h) => {
      const dir = h.project()
      const keywords = h.run(dir, "analyze", "--keywords", "release checklist")
      const word = h.run(dir, "generate", "robots")
      const audit = h.run(dir, "audit")
      return (
        keywords.status === 1 && word.status === 1 && /--robots/.test(word.all) && !fs.existsSync(path.join(dir, "public")) &&
        audit.status === 0 && /Content audit complete/.test(audit.all) && /Technical SEO audit complete/.test(audit.all)
      )
    },
  },
  {
    id: "analyze-json-pipeable",
    promise: "analyze prints JSON and nothing else on stdout, and --output saves it in every mode",
    source: 'README: "Commands", the analyze row',
    check: (h) => {
      const dir = h.project()
      const gaps = JSON.parse(h.run(dir, "analyze", "--gaps").stdout)
      const competitor = JSON.parse(h.run(dir, "analyze", "--competitor", "https://rival.test").stdout)
      const saved = h.run(dir, "analyze", "--gaps", "--output", "gaps.json")
      return /Content Gap/.test(gaps.title) && /rival\.test/.test(competitor.prompt) && saved.stdout.trim() === "" && JSON.parse(h.read(dir, "gaps.json")).title === gaps.title
    },
  },
  {
    id: "plan-names-real-commands",
    promise: "The plan suggestions writes names only commands and flags this CLI has, gives no time estimates, and --max-per-file limits it",
    source: 'README: "Commands", the suggestions row',
    check: (h) => {
      const dir = h.project(CONFIG, { "2025-01-10-launch-notes.md": MESSY_POST })
      const r = h.run(dir, "suggestions", "content")
      const text = r.all + h.read(dir, "fix-execution-plan.md")
      const real = [...text.matchAll(/gtm-toolkit ([a-z]+)((?: --[a-z-]+)*)/g)].every(([, command, flags]) => {
        const help = h.run(dir, command, "--help")
        return help.status === 0 && (flags.match(/--[a-z-]+/g) ?? []).every((flag) => help.stdout.includes(flag))
      })
      h.run(dir, "suggestions", "content", "--no-ai", "--max-per-file", "2")
      const limited = JSON.parse(h.read(dir, "fix-execution-plan.json")).fixes.length === 2
      return r.status === 0 && real && limited && !/total time|\d+(\.\d+)? (hours|minutes)\b/i.test(text)
    },
  },
  {
    id: "mdx-posts-lint-clean",
    promise: "An .mdx post is held to the same rules as a .md post, the file-name rule included",
    source: "README: lint checks markdown; .mdx files are picked up by default",
    check: (h) => {
      const dir = h.project(CONFIG, { "2024-12-25-release-checklist.mdx": GOOD_POST })
      return h.failedRules(dir).length === 0 && has(h.failedRules(h.project(CONFIG, { "release-checklist.mdx": GOOD_POST })), "SEO-006")
    },
  },
  {
    id: "secrets-stay-out-of-config",
    promise: "The Gemini API key is read from GEMINI_API_KEY, and the config init writes holds no key",
    source: 'README: "Configuration", the note on secrets',
    check: (h) => {
      const dir = h.project(null)
      h.run(dir, "init", "--yes", "--skip-install", "--site-url", "https://acme.test")
      const r = h.run(dir, "analyze", "--keywords", "release checklist")
      return !/apiKey/.test(h.read(dir, "gtm.config.js")) && r.status === 1 && /GEMINI_API_KEY/.test(r.all)
    },
  },
  {
    id: "sitemap-lists-real-pages",
    promise: "sitemap.xml lists the home page, the posts and the pages named in sitemap.pages, and guesses no others",
    source: 'README: "Configuration", the sitemap.pages row',
    check: (h) => {
      const locs = (dir) => [...h.read(dir, "public", "sitemap.xml").matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]).sort()
      const plain = h.project()
      h.run(plain, "generate", "--sitemap")
      const named = h.project({ ...CONFIG, sitemap: { pages: ["/pricing"] } })
      h.run(named, "generate", "--sitemap")
      return JSON.stringify(locs(plain)) === JSON.stringify(["https://acme.test/", "https://acme.test/blog/2024-12-25-release-checklist"]) && locs(named).includes("https://acme.test/pricing")
    },
  },
  {
    id: "ai-bots-off-keeps-search",
    promise: "robots.allowAIBots: false disallows the AI crawlers and leaves the search and social crawlers their groups",
    source: 'README: "Configuration", the robots.allowAIBots row',
    check: (h) => {
      const dir = h.project({ ...CONFIG, robots: { ...CONFIG.robots, allowAIBots: false } })
      h.run(dir, "generate", "--robots")
      const robots = h.read(dir, "public", "robots.txt")
      return /User-agent: GPTBot\nDisallow: \/\n/.test(robots) && /User-agent: Googlebot\nAllow: \/\n/.test(robots) && /User-agent: bingbot\nAllow: \/\n/.test(robots) && /User-agent: Twitterbot\n/.test(robots)
    },
  },
  {
    id: "generate-needs-config",
    promise: "generate writes nothing without gtm.config.js and exits 1, so no file is ever written for a placeholder domain",
    source: 'README: "Quick Start"',
    check: (h) => {
      const dir = h.project(null)
      const r = h.run(dir, "generate", "--all")
      return r.status === 1 && /gtm-toolkit init/.test(r.all) && !fs.existsSync(path.join(dir, "public")) && !fs.existsSync(path.join(dir, "reports"))
    },
  },
  {
    id: "keyword-rules-named",
    promise: "The keyword checks are the title (SEO-001), the summary (SEO-004), the opening (SEO-012) and density (SEO-052), and they run only when seo.keywords is set",
    source: 'README: "Configuration", the seo.keywords row',
    check: (h) => {
      const without = h.failedRules(h.project({ ...CONFIG, seo: { ...CONFIG.seo, keywords: undefined } }))
      const absent = h.failedRules(h.project({ ...CONFIG, seo: { ...CONFIG.seo, keywords: ["zebra crossing"] } }))
      return without.length === 0 && JSON.stringify(absent.sort()) === JSON.stringify(["SEO-001", "SEO-004", "SEO-012"])
    },
  },
  {
    id: "config-keys-are-read",
    promise: "The config init writes holds only keys a command reads, and seo.twitterHandle, seo.facebookAppId and the analytics ids reach seo/meta-tags.json",
    source: 'README: "Configuration"',
    check: (h) => {
      const fresh = h.project(null)
      h.run(fresh, "init", "--yes", "--skip-install", "--site-url", "https://acme.test")
      const written = h.read(fresh, "gtm.config.js")
      const dir = h.project({ ...CONFIG, seo: { ...CONFIG.seo, twitterHandle: "@acmedocs", facebookAppId: "123" }, analytics: { ga4: { measurementId: "G-ABCDE12345", enabled: true } } })
      h.run(dir, "generate", "--meta")
      const meta = JSON.parse(h.read(dir, "seo", "meta-tags.json"))
      return !/blogPath|optimizeForAI|structuredData|assistant/.test(written) && meta.twitter.site === "@acmedocs" && meta.facebook.appId === "123" && meta.analytics.ga4.measurementId === "G-ABCDE12345"
    },
  },
  {
    id: "gaps-reads-competitors",
    promise: "The gaps prompt is built from the project's post titles and the competitor URLs in reports/competitors.md, and the competitor prompt names the project's site",
    source: 'README: "Commands", the analyze row',
    check: (h) => {
      const dir = h.project()
      fs.mkdirSync(path.join(dir, "reports"))
      fs.writeFileSync(path.join(dir, "reports", "competitors.md"), "- https://rival.test\n- https://competitor-one.com\n")
      const gaps = JSON.parse(h.run(dir, "analyze", "--gaps").stdout).prompt
      const competitor = JSON.parse(h.run(dir, "analyze", "--competitor", "https://rival.test").stdout).prompt
      return /- https:\/\/rival\.test/.test(gaps) && !/competitor-one/.test(gaps) && /A Release Checklist/.test(gaps) && /Acme Docs/.test(competitor) && !/GTM Toolkit/.test(competitor)
    },
  },
  {
    id: "help-claims-no-model",
    promise: "No command's help text claims to be AI-powered; suggestions and analyze say they write prompts, and analyze names the one mode that can call a model",
    source: 'README: "Commands", the analyze and suggestions rows',
    check: (h) => {
      const dir = h.project()
      const helps = ["suggestions", "analyze", "fix", "audit", "generate", "lint"].map((c) => h.run(dir, c, "--help").stdout)
      return helps.every((t) => t.length > 0 && !/AI[- ](powered|driven)/i.test(t)) && /calls no model/i.test(helps[0]) && /GEMINI_API_KEY/.test(helps[1])
    },
  },
  {
    id: "no-runtime-noise",
    promise: "Commands print no Node deprecation warnings",
    source: "Implied: output a script or an agent reads should carry only the result",
    check: (h) => {
      const dir = h.project()
      return ["lint content/blog --format compact", "guide", "generate --robots"].every((c) => !/DeprecationWarning|trace-deprecation/.test(h.run(dir, ...c.split(" ")).all))
    },
  },
  {
    id: "no-stack-traces",
    promise: "Normal use prints no stack trace",
    source: "Implied",
    check: (h) => {
      const dir = h.project()
      const out = ["lint content/blog", "audit --all", "suggestions content --no-ai", "generate --all"].map((c) => h.run(dir, ...c.split(" ")).all).join("\n")
      return !/Require stack|^\s+at .*\(.*:\d+:\d+\)/m.test(out)
    },
  },
]

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.name === "node_modules" ? [] : e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]))
}
