// Shared by the end-to-end tests. Each test does what the docs at
// www.gtmascode.dev/docs tell a new user to do, against the built CLI in a
// throwaway project, and checks the result the docs promise.
//
// Written after running the published 0.5.4 by hand and finding that the
// documented flow did not work: lint could not load the config and failed the
// docs' own example post, --format json was not JSON, and fix applied nothing.
import { spawnSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..")
const CLI = path.join(root, "dist", "cli.js")

export const CONFIG = {
  framework: "nextjs",
  analytics: {},
  seo: { siteName: "Acme Docs", siteUrl: "https://acme.test", defaultTitle: "Acme Docs", defaultDescription: "Docs for Acme.", keywords: ["release checklist"] },
  content: { contentPath: "content", blogPath: "content/blog", outputPath: "public" },
  robots: { allowAIBots: true, customRules: [], sitemapUrl: "https://acme.test/sitemap.xml" },
  geo: { enabled: true, optimizeForAI: true, structuredData: true },
}

// The example post from the quick start. It must pass with no errors.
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

export function project(config = CONFIG, posts = { "2024-12-25-release-checklist.md": GOOD_POST }) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gtm-toolkit-test-"))
  if (config) fs.writeFileSync(path.join(dir, "gtm.config.js"), `module.exports = ${JSON.stringify(config, null, 2)};`)
  fs.mkdirSync(path.join(dir, "content", "blog"), { recursive: true })
  for (const [name, body] of Object.entries(posts)) fs.writeFileSync(path.join(dir, "content", "blog", name), body)
  return dir
}
export function run(dir, ...args) {
  const r = spawnSync(process.execPath, [CLI, ...args], { cwd: dir, encoding: "utf8", env: { ...process.env, FORCE_COLOR: "0", NO_COLOR: "1" }, input: "" })
  return { status: r.status, stdout: r.stdout, stderr: r.stderr, all: `${r.stdout}\n${r.stderr}` }
}
export const lintJson = (dir, ...paths) => JSON.parse(run(dir, "lint", ...(paths.length ? paths : ["content/blog"]), "--format", "json").stdout)
export const failed = (report, file = 0) => report[file].findings.filter((f) => !f.passed).map((f) => f.rule)

