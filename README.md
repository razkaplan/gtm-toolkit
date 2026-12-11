# GTM Toolkit

**A command-line toolkit that keeps a site's SEO rules, writing checks and generated SEO files in the repository, next to the content they apply to.** It lints markdown posts against 16 SEO rules, names AI-writing patterns by line, fixes what can be fixed mechanically, and writes robots.txt, sitemap.xml and llms.txt.

Available on npm: [gtm-toolkit](https://www.npmjs.com/package/gtm-toolkit)

[![npm version](https://badge.fury.io/js/gtm-toolkit.svg)](https://badge.fury.io/js/gtm-toolkit)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![TypeScript](https://img.shields.io/badge/TypeScript-007ACC?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)

*Created and maintained by [Raz Kaplan](https://www.gtmascode.dev/).*

## Quick Start

```bash
npm install --save-dev gtm-toolkit

# Write gtm.config.js without prompts. Nothing else is changed.
npx gtm-toolkit init --yes --site-url https://your-site.com

# Check your posts against the 16 SEO rules
npx gtm-toolkit lint content/blog

# Write robots.txt, sitemap.xml, llms.txt and seo/meta-tags.json
npx gtm-toolkit generate --all
```

`generate` needs `gtm.config.js`: without one it stops with exit code 1 and writes nothing. It leaves a file that exists alone. After adding posts, refresh the two files that list them with `npx gtm-toolkit generate --sitemap --llms --force`.

`init` without `--yes` asks questions instead, and can install helper packages. Neither form replaces a `gtm.config.js` that exists: `--yes` stops with exit code 1 unless you add `--force`, and the prompts ask first.

`init` reads the framework from `package.json` (Next.js, Nuxt or Astro) and uses that framework's content and public folders. `--framework` overrides what it finds. With nothing to detect it uses the Next.js folders, `content` and `public`.

## Commands

| Command | What it does |
| --- | --- |
| `gtm-toolkit init` | Writes `gtm.config.js`, with prompts or with `--yes` and flags. |
| `gtm-toolkit lint [paths]` | Checks markdown against the 16 SEO guard rails. Formats: console, compact, json. `--fail-on-error` exits 1. |
| `gtm-toolkit slop [paths]` | Names AI-writing patterns by file and line. `--fail-on-hard` exits 1. |
| `gtm-toolkit fix [path]` | Makes the mechanical fixes (`--auto`), lists the rest in a worksheet (`--worksheet`), writes your answers in (`--apply`). |
| `gtm-toolkit suggestions [path]` | Writes the plan `fix` works from: `fix-execution-plan.md` and `.json`. It names only commands this CLI has and gives no time estimates. `--max-per-file <n>` keeps the n most important items for each file. |
| `gtm-toolkit generate` | Writes `robots.txt`, `sitemap.xml`, `llms.txt` and `seo/meta-tags.json`. Leaves a file that exists alone unless you pass `--force`. |
| `gtm-toolkit audit` | Summarises lint results across content (`--content`) and checks that robots.txt and sitemap.xml exist (`--technical`). With no flag it does both. |
| `gtm-toolkit analyze` | Prepares a prompt for a local assistant (`--gaps`, `--competitor <url>`). The gaps prompt is built from your post titles and the competitor URLs you list in `reports/competitors.md`. `--keywords` needs Search Console credentials or an AI API key. Prints JSON and nothing else on stdout, so it can be piped; `--output <file>` saves it. |
| `gtm-toolkit guide` | The whole workflow and every rule on one screen. `--agents` prints a block for AGENTS.md. |
| `gtm-toolkit eval` | Checks this install against the promises in this README. |
| `gtm-toolkit skills` | Lists and installs the bundled agent skills. |

Run any command with `--help` for its options. A command that could not do what was asked exits 1: `generate` when a file cannot be written, `analyze --keywords` without credentials, and `init`, `generate`, `audit` or `analyze` given a word where a flag was meant (`generate robots` for `generate --robots`).

## What the toolkit gives you

### Check your install

```bash
gtm-toolkit eval
```

Runs every promise this README makes against the copy you installed, in throwaway projects, and prints the score. No model, no network. It prints only what is broken, and exits 1 if anything is. `gtm-toolkit eval --list` shows the other evals and where they run.

### Working with a coding agent

An agent can run the whole check-and-fix loop in three commands and read the result in a few lines.

```bash
gtm-toolkit guide                               # the workflow and every rule, on one screen
gtm-toolkit lint content --format compact       # one line per problem, nothing for clean files
gtm-toolkit fix content --auto --worksheet      # makes the mechanical fixes, lists the rest in gtm-fixes.json
gtm-toolkit fix --apply gtm-fixes.json          # writes your answers into the posts
```

Tell your agent the toolkit is there. This adds a ten-line block with the loop above to its instructions:

```bash
gtm-toolkit guide --agents >> AGENTS.md
```

Some problems need words: a title that is too short needs a better title. The worksheet lists each of those with the text as it is now and an empty `replacement`. You or your agent write the words, and the toolkit finds the place, makes the edit and checks the answer against the same rule. An answer that still breaks its rule is not written; it stays in the worksheet with the reason.

`evals/` holds two evals. One checks every promise in this README against the CLI. The other gives the same content job to an agent with the toolkit, with a marketing skill, and with neither. On a 30-post blog the agent with the toolkit fixed everything for $0.109 a session, against $0.172 with the skill and $0.145 with neither; on 120 posts, $0.148 against $0.286 and $0.255. The method, every run and the limits are in [evals/README.md](evals/README.md).

### Catch AI slop before it ships

`gtm-toolkit slop` names the patterns that make writing read as machine-made, with the file, the line and a fix. It does not guess who wrote the text: a named pattern on a numbered line is something you can check.

```bash
gtm-toolkit slop content --format compact
```

```
content/blog/2025-01-10-launch-notes.md:8: binary contrast (hard): "this is not a checklist, it's" -> state the second half directly and drop the negation
content/blog/2025-01-10-launch-notes.md:10: banned word (hard): "leverage" -> cut or replace "leverage"
content/blog/2025-01-10-launch-notes.md:14: assistant residue (hard): "I hope this helps" -> delete it: it was written to whoever asked for the draft, not to the reader
1 file, 1 with findings, 9 hard, 1 review
```

- **hard** findings need no judgment: binary contrasts, puffery, text written to whoever asked for the draft, unfilled placeholders, links that still carry a chatbot's tracking tag. `--fail-on-hard` exits 1 on them, for CI.
- **review** findings depend on the sentence, and you may keep them.
- Code, inline code and quoted text are not read.
- `--em-dashes none` (or `writing: { emDashes: "none" }` in the config) makes every em dash a hard finding.

The word lists and most patterns are adapted from Peter Yang's [no-ai-slop](https://github.com/petergyang/no-ai-slop) skill (MIT). See `THIRD_PARTY_NOTICES.md`.

### The no-ai-slop skill

An agent skill that edits a draft until it stops reading as AI-generated, and keeps the writer's facts and voice. It runs `gtm-toolkit slop` to find the patterns and again to check its own edit.

```bash
gtm-toolkit skills add no-ai-slop            # this project: .claude/skills/no-ai-slop
gtm-toolkit skills add no-ai-slop --global   # every project: ~/.claude/skills/no-ai-slop
```

It never replaces a copy you have edited unless you pass `--force`.

The skill is adapted from Peter Yang's [no-ai-slop](https://github.com/petergyang/no-ai-slop) (MIT). What this version changes:

- The agent finds patterns with the checker and verifies its edit with the checker, in place of grading itself against a list of questions.
- The word lists live in the tool, so the skill loads 40% of the text.
- It covers tells the original does not: text written to whoever asked for the draft, unfilled placeholders, chatbot tracking links, claims that a subject shaped a wider conversation.
- It says what must not be touched: numbers, names, quotations, links, code, and the writer's own rough sentences.
- It edits files in place and reports in five lines.

How it compares with the original and with no skill is measured in [evals/README.md](evals/README.md).

### Funnel: every post leads somewhere

Content that ranks and sends the reader nowhere is half a funnel. Tell the toolkit where posts should lead:

```js
// gtm.config.js
funnel: {
  ctaUrl: "https://your-site.com/book",
  ctaText: "Book a session",
  ctaLine: "Want help with this? [Book a session](https://your-site.com/book).",
}
```

- `lint` flags every post that does not link to `ctaUrl` (rule GTM-001). With no `funnel` configured the rule does not run.
- `fix --auto` appends `ctaLine` to posts that lack the link, once.

### Funnel: be readable by AI assistants

`gtm-toolkit generate --llms` writes `llms.txt`: your site's name and description, every post with its address, date and summary, and your call to action. Assistants read a page like this before deciding what to cite.

### What’s New in 0.6.2

Eighteen fixes from running every command and comparing what it did with what this README said. The ones you are most likely to meet come first.

- `generate` and `audit` read `content.contentPath` and `content.outputPath` for every file. robots.txt and sitemap.xml used to go to `public/` whatever the config said.
- `robots.customRules` is written into robots.txt.
- `generate --force` writes the chosen files again, so `sitemap.xml` and `llms.txt` can follow new posts. Without it nothing is overwritten.
- `init` no longer replaces a `gtm.config.js` that exists unless you pass `--force` or answer yes to its question.
- `init` uses the framework it detects. `--framework` used to default to `nextjs` and win.
- Exit codes: `analyze --keywords` without credentials, a `generate` that cannot write, and a word where a flag was meant all exit 1. `audit` with no flag runs both audits.
- `analyze` prints only JSON on stdout, and `--output` works with `--gaps` and `--keywords` as well as `--competitor`.
- `suggestions` and `fix` no longer recommend commands that do not exist or print time estimates, `--max-per-file` works, and a clean project has nothing left to review.
- `.mdx` posts pass the file-name rule (SEO-006).
- The AI overview keyword export (`reports/ai-overview-keywords.csv`) no longer fails on its own filter.
- `init` adds `secrets/` to `.gitignore` when it stores a Search Console key there, and no longer writes a Gemini API key into `gtm.config.js`: set `GEMINI_API_KEY`.
- `sitemap.xml` lists the home page, your posts and the pages you name in `sitemap.pages`. It used to list `/about`, `/services`, `/blog` and `/contact` for every site.
- `robots.allowAIBots: false` closes only the AI crawlers. It used to drop the Googlebot, bingbot and social crawler groups too.
- `generate` stops without a `gtm.config.js`. It used to write files for `https://example.com`.
- Lint details: an info finding (SEO-040) is printed as info, the summary line says what its numbers are out of, a bare URL as link text fails SEO-014, and one or two keyword mentions in a short post no longer fail SEO-052.
- Every config key `init` writes is read by a command. Four keys that nothing read are no longer written (the changelog names them); `seo.twitterHandle`, `seo.facebookAppId`, `analytics.ga4`, `analytics.posthog` and `ai.model` are now used.
- The `analyze` prompts are about your project: the competitor prompt names your site, and the gaps prompt lists the competitors in `reports/competitors.md`.
- Help text no longer calls `suggestions` "AI-powered" or `analyze` "AI-driven". Both write prompts for an assistant you run; only `analyze --keywords` can call a model.
- See [CHANGELOG.md](CHANGELOG.md) for each one in full.

### What’s New in 0.6.1

- `slop` no longer reads link text or words inside double quotation marks: both are someone else's wording.
- `lint` no longer reads fenced code blocks as prose.

### What’s New in 0.6.0
- **The quick start works as documented.** `lint`, `audit` and `suggestions` now read `gtm.config.js`, and a post with an unquoted `date:` no longer fails.
- **Rules that fit your site.** Categories are free unless you list them in `content.categories`. Keyword rules are skipped until you set `seo.keywords`.
- **`fix` applies fixes.** Three are automatic: date format, read time, and an H1 in the body. The rest are listed as manual work.
- **`init --yes`** sets a project up with no prompts, for CI and coding agents.
- **`generate --meta`** writes `seo/meta-tags.json`.
- **A slop check.** `gtm-toolkit slop` names AI-writing patterns by line.
- **Funnel checks.** A call-to-action rule with an automatic fix, and `generate --llms`.
- **Built for agents too.** `guide`, `lint --format compact`, and a `fix` that can be run twice.
- See [CHANGELOG.md](CHANGELOG.md) for the full list.

## Configuration

`init --yes` writes this file. Everything in it can be edited by hand.

```javascript
module.exports = {
  framework: 'nextjs',
  analytics: {},
  seo: {
    siteName: 'Your Site',
    siteUrl: 'https://your-site.com',
    defaultTitle: 'Your Site',
    defaultDescription: 'Your Site website'
  },
  content: {
    contentPath: 'content',
    outputPath: 'public'
  },
  robots: {
    allowAIBots: true,
    customRules: [],
    sitemapUrl: 'https://your-site.com/sitemap.xml'
  },
  geo: { enabled: true }
};
```

Keys you add when you want what they switch on:

| Key | Effect |
| --- | --- |
| `content.contentPath`, `content.outputPath` | Where posts are read from, and where `generate` writes robots.txt, sitemap.xml and llms.txt. `audit` looks in the same two folders. |
| `seo.keywords`, `seo.secondaryKeywords` | The keyword checks run only when these are set: the title (SEO-001), the summary (SEO-004), the opening (SEO-012) and keyword density (SEO-052). |
| `seo.twitterHandle`, `seo.facebookAppId` | Written into `seo/meta-tags.json` by `generate --meta`, as `twitter.site` and `facebook.appId`. |
| `analytics.ga4`, `analytics.posthog` | The ids `init` records (`--ga4-id`, `--posthog-key`). `generate --meta` writes them into `seo/meta-tags.json` under `analytics`, for the code that builds your page head. The toolkit adds no tracking script. |
| `geo.enabled` | With Search Console connected, `generate` also writes `reports/ai-overview-keywords.csv`. |
| `ai.model` | The Gemini model `analyze --keywords` asks. Default: `gemini-flash-latest`. |
| `content.categories` | Posts must use one of these categories. Without it, any category passes. |
| `funnel.ctaUrl`, `funnel.ctaText`, `funnel.ctaLine` | Rule GTM-001, its automatic fix, and the call to action in llms.txt. |
| `writing.emDashes: 'none'` | Every em dash is a hard `slop` finding. |
| `sitemap.pages` | Pages to list in sitemap.xml besides the home page and the posts, such as `['/about', '/pricing']`. Nothing else is guessed. |
| `robots.customRules` | Lines added to robots.txt, such as `'Disallow: /drafts/'`. A line before any `User-agent:` line joins the group for every crawler. A `User-agent:` line starts a group, and replaces the generated group for that crawler. |
| `robots.allowAIBots: false` | AI crawlers are listed as disallowed in robots.txt. Search and social crawlers (Googlebot, bingbot, facebookexternalhit, Twitterbot) keep their groups. |
| `analytics.gsc` | Search Console credentials, by file path. `analyze --keywords` needs this or a Gemini API key. |

Secrets stay out of `gtm.config.js`, which is committed with the project:

- The Gemini API key for `analyze --keywords` is read from the `GEMINI_API_KEY` environment variable. `init` does not ask for it or store it. (`ai.apiKey` in the config is still read, for projects that already keep it there.)
- When `init` stores a Search Console key in `secrets/`, it adds `secrets/` to `.gitignore`.

## Use it in CI

```yaml
name: Content checks
on: [pull_request]
jobs:
  content:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 20
      - run: npm ci
      - run: npx gtm-toolkit lint content --format compact --fail-on-error
      - run: npx gtm-toolkit slop content --format compact --fail-on-hard
```

Both commands exit 1 when they find something that must be fixed, and print one line per problem.

## Use it from code

```ts
import { lintContent, summarizeLintResults } from 'gtm-toolkit';

const results = lintContent(markdownString, { filename: '2025-01-10-launch-notes.md' });
const { summary, score } = summarizeLintResults(results);
```

The package also exports `generateRobots`, `generateSitemap`, `researchKeywords` and `GoogleSearchConsoleClient`. Their types ship with the package.

## Known limits in 0.6

Found while checking the documentation against the published package. They are listed here so nobody finds them the hard way.

- The sitemap and `llms.txt` read three folders under `content.contentPath`: `blog`, `service` and `project`.
- `audit` is a report: it exits 0 whatever it finds. To fail a build on content problems, use `lint --fail-on-error`.

## Evals

Three evals live in [`evals/`](evals/README.md): the promise eval (also built in as `gtm-toolkit eval`), an agent eval that measures cost with the toolkit against a marketing skill and against nothing, and a skill eval for the bundled no-ai-slop skill. Each has its method, its results and its limits written down.

## Development

```bash
git clone https://github.com/razkaplan/gtm-toolkit.git
cd gtm-toolkit
npm install
npm test          # builds, then runs the end-to-end tests and the promise eval
```

Bugs and requests: [GitHub Issues](https://github.com/razkaplan/gtm-toolkit/issues).

## Attribution Requirement

This project is released under the MIT License with attribution. If you use GTM Toolkit in any public project, distribution, or documentation, please include a credit linking back to [Raz Kaplan](https://www.gtmascode.dev/) or [Raz Kaplan on LinkedIn](https://www.linkedin.com/in/razkaplan/).

## License

MIT. See [LICENSE](LICENSE) and [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

## Support

- Documentation: [gtmascode.dev/docs](https://www.gtmascode.dev/docs)
- Issues: [github.com/razkaplan/gtm-toolkit/issues](https://github.com/razkaplan/gtm-toolkit/issues)
