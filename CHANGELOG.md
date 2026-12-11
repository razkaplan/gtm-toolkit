
## [0.6.2] - 2026-12-11

Eighteen fixes from running every command in the published 0.6.0 and comparing what it did with what the documentation said. Each has a test that failed before the fix.

### Fixed
- `generate` writes `robots.txt` and `sitemap.xml` to `content.outputPath`, and the sitemap reads posts from `content.contentPath`. Both files always went to `public/` and the sitemap always read `content/`, while `llms.txt` already followed the config. `audit` reads the same two folders, so it no longer reports a missing robots.txt that sits in the configured folder.
- `robots.customRules` reaches `robots.txt`. The config holds lines of text and the generator wanted rule objects, so the key did nothing. A line before any `User-agent:` line joins the group for every crawler; a `User-agent:` line starts a group, and replaces the generated group for that crawler, so no crawler is listed twice.
- A failed Search Console fetch no longer writes a "No keyword data available" table to `reports/keywords.md`. That file then stopped every later run from writing a real report. Nothing is written when there is no data, the reason is printed on one line, and an empty report left by an earlier version no longer blocks the next run.
- `init` no longer replaces a `gtm.config.js` that exists. `init --yes` stops with exit code 1 and changes nothing; `--force` replaces the file on purpose. With prompts, `init` asks first, and with no terminal to ask on it stops the same way `--yes` does.
- `init` uses the framework it detects. `--framework` defaulted to `nextjs` and beat detection, so an Astro project was told "Detected framework: nextjs" and given nextjs settings. The flag now has no default: it overrides detection only when it is passed, and the output says where the answer came from. The content and output folders come from the framework: Astro gets `src/content` and `public`. Nuxt and Astro projects used to get `dist` as the output folder, which is build output, not the folder the site serves.
- `analyze --keywords` exits 1 when it stops for missing credentials, and when the research fails. It used to exit 0.
- `audit` with no flag runs both audits. It used to print a heading, do nothing and exit 0.
- `init`, `generate`, `audit` and `analyze` refuse a word where a flag was meant. `generate robots` used to run the audit, write nothing and print "Generation complete!"; it now prints `Unknown argument "robots". Did you mean --robots?` and exits 1.
- `generate` exits 1 when a file cannot be written.
- `analyze` prints JSON and nothing else on stdout, so the result can be piped. The banner and a list of flags used to come first. Progress and notes go to stderr.
- `analyze --output <file>` works with `--gaps` and `--keywords`. Only `--competitor` honoured it.
- The plan from `suggestions` recommends only commands that exist. It used to name `gtm-toolkit track --schedule weekly` and `gtm-toolkit audit --compare baseline.json`, which the CLI never had. A test now checks every command and flag the plan mentions against `--help`.
- `suggestions --max-per-file <n>` limits the plan to the n most important items for each file. The flag was accepted and ignored.
- `fix` and `suggestions` on a clean project report nothing to do. A ready-made assistant prompt was added for every file and counted as a problem, so a project with no findings still showed "Manual review: 2".
- `.mdx` posts pass the file-name rule (SEO-006). The rule accepted only `.md`, so every `.mdx` post failed it although `.mdx` files are linted.
- The AI overview keyword export (`reports/ai-overview-keywords.csv`, written by `generate` when Search Console is connected) no longer fails on every run. Its default filter starts with `(?i)`, which Search Console accepts and JavaScript does not, and the export checked the filter with JavaScript before sending it. The filter is now checked without the flag group and sent with it.
- `init` with prompts adds `secrets/` to `.gitignore` when it stores a Search Console key there. It used to print "(git-ignored)" and never write the file.
- `init` no longer prints `export GSC_CREDENTIALS_FILE=...`. No code reads that variable; the path is in `gtm.config.js` under `analytics.gsc.credentialsPath`.
- `robots.allowAIBots: false` closes only the AI crawlers. It also dropped the groups for Googlebot, Googlebot-Image, bingbot, facebookexternalhit and Twitterbot. Those crawlers then fell under the group for every crawler, so they were not blocked, but they lost their own rules.
- `generate` stops with exit code 1 when the folder has no `gtm.config.js`, and writes nothing. It used to write a `robots.txt` and a `sitemap.xml` for `https://example.com` without a word.
- `lint` prints an info finding as `[info]`. SEO-040 (sentence length) has severity info and was printed as `[warning]`.
- The console summary line adds up and says what it is out of: `errors: 0 | warnings: 1 | passed: 16 of 17 (16 SEO rules and the call-to-action rule)`. Info findings get their own count when there are any. The JSON summary gains an `info` field.
- SEO-014 catches a bare URL used as link text (`[https://...](...)`, `[www...](...)`). It only caught the exact words "click here", "here", "link" and "read more".
- SEO-052 no longer fails a short post for one or two mentions of a keyword: one keyword in 38 words is 2.6%. A keyword with punctuation in it (`c++`) no longer breaks the rule.
- Rule descriptions match the rules: SEO-040 says "over 30 words" (it said "25-30"), and SEO-006 says it checks the date prefix (it said "matching title gist", which it never checked).
- Documentation: SEO-004 (summary) is a keyword rule too once `seo.keywords` is set. The 0.6.0 notes named only SEO-001, SEO-012 and SEO-052; that line is corrected, and `guide` and the README name all four.
- The competitor prompt from `analyze --competitor` names the site it is run for (`seo.siteName`). It asked for "Opportunities for GTM Toolkit content to outperform" on every site.
- The gaps prompt from `analyze --gaps` lists the competitor URLs in `reports/competitors.md`. It always said "Competitor notes: None provided" and never read the file. The three placeholder addresses in the untouched template are not listed; with no real entry, the prompt says where to add them.
- Help text says what the commands do. `suggestions` was "AI-powered" and `analyze` "AI-driven"; both write prompts for an assistant you run yourself and call no model. The one exception is named: `analyze --keywords` asks Gemini when `GEMINI_API_KEY` is set. `suggestions --no-ai` is described as what it is: it leaves the assistant prompts out of the plan.

### Added
- `generate --force` writes the chosen files again when they exist: `robots.txt`, `sitemap.xml`, `llms.txt`, `seo/meta-tags.json` and `reports/keywords.md`. Without the flag nothing is overwritten, as before, and the message for a skipped file names the flag. `reports/competitors.md` and `reports/target-audience.md` are notes a person writes and are never written twice.

### Changed
- `analyze --keywords` prints one JSON document: the Search Console queries, the keyword ideas and the prompt for a local assistant under `prompt`. It used to print two documents with a line of text between them. Two analyses in one run (`--gaps --competitor <url>`) also print one document, keyed by analysis.
- The plan and the console output carry no time estimates ("Estimated total time: 1.8 hours") and no promised results ("15-25% increase", "better rankings within 2-4 weeks", "prevent SEO penalties"). Nobody measured them. `estimatedTime` and `summary.estimatedTotalTime` are gone from `fix-execution-plan.json`.
- `init` no longer asks for a Gemini API key and never writes one into `gtm.config.js`, a file that is committed. `analyze --keywords` reads the key from the `GEMINI_API_KEY` environment variable. `ai.apiKey` in an existing config is still read. If your config holds a key and the file is in git, move the key to the environment and rotate it.
- `sitemap.xml` lists the home page, the posts, and the pages named in the new `sitemap.pages` config key. It used to list `/about`, `/services`, `/blog` and `/contact` for every site, whether or not the site had them. If your site has those pages, add them: `sitemap: { pages: ['/about', '/blog'] }`.
- Sitemap priority no longer depends on the category. Posts in "gtm", "SEO" and "OUT-OF-STEALTH" got +0.1, a leftover from the author's own site.
- `init` writes only config keys that a command reads. `content.blogPath`, `geo.optimizeForAI`, `geo.structuredData` and `ai.assistant` were written and documented, and nothing read them. They are gone from new configs and from the README. An existing config that has them still loads; the keys are ignored, as they always were.
- `seo.twitterHandle` and `seo.facebookAppId` are read: `generate --meta` writes them into `seo/meta-tags.json` as `twitter.site` and `facebook.appId`.
- `analytics.ga4` and `analytics.posthog` are read: `generate --meta` writes the ids into `seo/meta-tags.json` under `analytics`, for the code that builds the page head. A provider with `enabled: false` is left out.
- `ai.model` is read: it picks the Gemini model for `analyze --keywords`. The client had `gemini-pro` hard-coded, a name Google no longer lists. The default is now the `gemini-flash-latest` alias.

## [0.6.1] - 2026-12-11

### Fixed
- `slop` no longer reads link text or words inside double quotation marks. Both are someone else's wording: a book title in a link ("The Work of Art in the Age of Mechanical Reproduction") and a word inside a direct quotation were reported as the writer's slop. Found by running 0.6.0 over 28 real posts.
- `lint` no longer reads fenced code blocks as prose. A `#` comment in a shell sample failed the H1 rule (SEO-010), and `example.com` in a code sample failed the placeholder rule (SEO-031).

## [0.6.0] - 2026-12-10

### Added
- `evals/promise`: every promise the README and docs make, as a check that scores any version of the toolkit. 0.5.4 keeps 10 of 26; this release keeps 26 of 26, and `npm test` holds it there.
- `funnel.ctaUrl` in the config adds rule GTM-001: every post links to the call to action. With `funnel.ctaLine` set, `fix --auto` appends that line to posts that lack the link.
- `generate --llms` writes `llms.txt`, the site index AI assistants read: each post with its address, date and summary, and the call to action. `generate --all` includes it.
- `fix --worksheet` lists the problems that need words (title, summary, alt text, placeholder text, a missing internal link or call to action) in `gtm-fixes.json`, each with the current text. `fix --apply gtm-fixes.json` writes the answers into the posts and refuses any answer that still breaks its rule.
- A bundled agent skill, no-ai-slop, and `skills add no-ai-slop [--global]` to install it. The skill edits a draft until `slop` reports no hard findings and keeps facts, quotations, code and the writer's voice. Adapted from Peter Yang's skill (MIT).
- `eval` checks the installed copy against every promise in the README and prints the score. The promise eval now ships in the package.
- `slop` names AI-writing patterns in content, with the file, the line and a fix. Hard findings can fail CI (`--fail-on-hard`); `--em-dashes none` enforces a no-em-dash rule. Patterns adapted from Peter Yang's no-ai-slop skill (MIT).
- `guide --agents` prints a short block for a project's agent instructions (AGENTS.md, CLAUDE.md), so an agent uses the toolkit and does not write its own checker.
- `guide` prints the whole workflow and every rule on one screen, for people in a hurry and for coding agents.
- `lint --format compact` prints one line per problem, nothing for a clean file, and one summary line.
- `fix` settles a date that can be read two ways (10/01/2025) from the file's date prefix, when the two agree.
- `fix` skips fixes that have already been made, so it can be run again, with or without a plan on disk.
- The CLI no longer prints Node's punycode deprecation warning on every run.
- `init --yes` sets a project up without prompts, for CI and coding agents. It writes `gtm.config.js` from flags (`--site-url`, `--site-name`, `--content-path`, `--ga4-id`, `--posthog-key`, `--no-ai-bots`) and changes no other file. It refuses to run without a site URL.

### Fixed
- `lint`, `audit` and `suggestions` now read `gtm.config.js`. The file was looked up as a package name and never found, so `lint` printed a stack trace and every project was linted with built-in defaults.
- An unquoted `date: 2024-12-25` no longer fails the date and filename rules (SEO-002, SEO-006).
- `--format json` prints only JSON. The banner used to be printed first.
- `audit` uses the same linter and settings as `lint`, so the two always agree on a file.

- `fix` now works with the plan `suggestions` writes by default. It used to stop with "Markdown plan parsing not implemented". `suggestions` writes a JSON copy of the plan next to the markdown, and `fix` reads that.
- `fix` applies the fixes it reports. Three are automatic: rewriting a date as YYYY-MM-DD when the day is certain (SEO-002), adding a read time from the word count (SEO-005), and turning an H1 in the body into an H2 (SEO-010). Before, the apply step was a stub: it changed nothing and still exited 0.
- `fix --dry-run` shows the lines that would change.
- `generate --meta` writes `seo/meta-tags.json`, filled in from the config. It used to report "Meta tags template generated" and write nothing.

- `sitemap.xml` lists each post at the address it is served at: its `slug` or `permalink` if it has one, otherwise its file name. Addresses used to be guessed from the post title, which produced URLs that did not exist.
- `robots.txt` has one group per crawler. It used to write `User-agent: *` twice, and groups for "GoogleAnalytics" and "Google-Site-Verification", which are not crawlers.
- `robots.txt` names the AI crawlers in use today (GPTBot, OAI-SearchBot, ChatGPT-User, ClaudeBot, Claude-SearchBot, Claude-User, Google-Extended, PerplexityBot, Perplexity-User, CCBot, Applebot-Extended). `allowAIBots` opens or closes all of them.
- The internal-link rule (SEO-013) no longer counts an image as a link. A post with an image and no link to another page used to pass.
- `analyze --gaps` builds its prompt from the titles of your own posts. It used to say "no topics recorded".

### Changed
- Title and summary length, heading order and image alt text are no longer labelled auto-fixable. They need writing, so they are listed as manual work and are never counted as applied.
- `fix` exits with code 1 when a fix it attempted could not be applied.
- Lint rules no longer carry the author's own blog settings. Categories are accepted freely unless the project lists them in `content.categories`. Keyword rules (SEO-001, SEO-004, SEO-012, SEO-052) are skipped until `seo.keywords` is set. The read time field is accepted as `readTime`, `Readtime`, `readtime` or `read_time`.
- `npm test` builds the CLI and runs end-to-end tests of the documented quick start.

## [0.5.4] - 2026-12-10

### Package metadata
- `homepage` now points to the product site, https://www.gtmascode.dev/toolkit, where the docs live. `repository` still points to the source on GitHub. No code changes.

## [Unreleased] - 2025-10-23

### Major Features
- Added Google Search Console AEO keyword export. When Generative Optimization is enabled, `gtm-toolkit generate` now builds `reports/ai-overview-keywords.csv`, filtering queries with purpose-built regex to surface AI-overview behaviour.

### Analytics & Tracking
- GA4 detection now scans all `app/` and `pages/` entry points; flags mismatching IDs and optionally injects the `next/script` snippet automatically.
- Updated AI bot prompt copy to reference Gemini instead of Bard.

### CLI Improvements
- `gtm-toolkit generate` runs a full audit before generation, so teams can review gaps prior to writing new files.
- `gtm-toolkit analyze` prints an entry-points summary (competitor, gaps, keywords) when invoked, preventing empty runs.

### Workflow & Quality
- Added `npm run security-check` to the standard test suite (alongside lint/build/runtime-check).
- Temporary integration test directory is pruned before the security scan to keep the repo clean.
- Replaced all third-party authorship references; README now credits Raz Kaplan explicitly and introduces an MIT license with attribution links.
- Replaced previous Claude-specific helpers with local AI instruction builders; CLI now outputs prompts users can paste into Copilot, Cursor, Claude Desktop, etc.

### Community Callout
- This release still has a handful of UX rough edges (init metadata detection, analytics setup, strategy docs). I’m aware they need polish and would love help from contributors—issues and PRs are very welcome.

### Next Steps for Docs & Marketing
- Document the new AEO CSV workflow and how to interpret AI-overview keyword reports.
- Publish a how-to on automatic GA4 detection/insertion so teams know what happens during init.
- Highlight the audit-first generation flow in the release post, framing it as a quality gate for SEO ops.
