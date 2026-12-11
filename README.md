# GTM Toolkit

**The first developer-native marketing automation platform** created by Raz Kaplan, bridging code and campaigns with optional AI integrations for intelligent content optimization.

👉 Available on npm: [gtm-toolkit](https://www.npmjs.com/package/gtm-toolkit)

[![npm version](https://badge.fury.io/js/gtm-toolkit.svg)](https://badge.fury.io/js/gtm-toolkit)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![TypeScript](https://img.shields.io/badge/TypeScript-007ACC?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![AI Ready](https://img.shields.io/badge/AI-Ready-blue)](https://www.gtmascode.dev/docs)

*Created and maintained by [Raz Kaplan](https://www.gtmascode.dev/).* 

> Transform your marketing workflow with Git-based campaigns, optional AI-powered content optimization, and automated SEO compliance.

## Why GTM Toolkit?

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

### What’s New in 0.6.1

- `slop` no longer reads link text or words inside double quotation marks: both are someone else's wording.
- `slop` catches the patterns written without contractions.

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

### What’s New in 0.5.3
- **Target audience briefs**: `gtm-toolkit init` now captures personas, jobs-to-be-done, and messaging resonance, saving everything to `reports/target-audience.md` so your audits stay aligned with the humans you serve.
- **Report scaffolding**: `gtm-toolkit generate --all` auto-creates placeholders for competitors/keywords/target audience, keeping strategy docs in sync across repos.
- **Google Gemini Integration**: Native support for Google's Generative AI SDK (@google/generative-ai) for keyword research and content analysis.
- **Configurable SEO Keywords**: Define your own primary and secondary keywords in `gtm.config.js`, replacing the old hardcoded defaults.
- **Improved Init Flow**: Interactive setup now prompts for AI API keys and handles existing analytics tags more gracefully.
- **Generative SEO insights**: When Generative Optimization is enabled, the toolkit exports AI Overview (AEO) keyword CSVs from Google Search Console, surfacing geo/AEO search terms that AI assistants are crawling.

Marketing teams and developers have been working in silos for too long. GTM Toolkit brings **marketing automation into the developer workflow** with:

- **Content as Code**: Version-controlled marketing content with automated validation
- **AI-Native**: Optional prompts for local assistants (Copilot, Cursor, Claude Desktop, Gemini, etc.) to drive intelligent content optimization
- **SEO Guard Rails**: Automated compliance checking with 16 SEO rules
- **Developer-First**: CLI tools, Git hooks, and CI/CD integration
- **Framework Agnostic**: Works with Next.js, Nuxt, Astro, or any custom setup

## Quick Start

```bash
# Install globally
npm install -g gtm-toolkit

# Or install in your project
npm install gtm-toolkit --save-dev

# Initialize in your project
gtm-toolkit init --framework nextjs

# Generate SEO files
gtm-toolkit generate --all

# Lint your content
gtm-toolkit lint content/blog
```

## Core Features

### AI-Powered Content Optimization
- **AI-ready integration layer** for intelligent content analysis and optimization
- **Competitor analysis** with automated benchmarking
- **Content gap identification** and strategy generation
- **Keyword research** with search intent classification

### Advanced SEO Engine
- **16 SEO rules** covering frontmatter, structure, links, images and readability
- **Real-time content scoring** with actionable suggestions
- **Automated frontmatter validation** (title, meta, keywords, readability)
- **Schema markup generation** for rich search results

### Google Search Console Integration
- **Performance tracking** with trend analysis
- **Keyword ranking monitoring** and opportunity identification
- **Indexing status monitoring** with automated alerts
- **SEO insights generation** with data-driven recommendations
- **AI Overview keyword export** highlighting AEO/GEO search terms so you can tailor content for generative engines

### Intelligent File Generation
- **Smart robots.txt** with AI bot controls (GPT, Claude, Gemini, Bing)
- **Dynamic XML sitemaps** with priority scoring and image support
- **Framework-specific optimization** for Next.js, Nuxt, Astro

### Developer Experience
- **Git hooks** for automated content validation
- **CLI tools** with interactive prompts
- **CI/CD integration** via GitHub Actions
- **TypeScript support** with full type safety

## Usage Examples

### SEO Content Linting
```bash
# Lint an entire content directory and show human-readable output
gtm-toolkit lint content/blog --format console

# Emit JSON results for CI tooling and fail the build on errors
gtm-toolkit lint "content/**/*.md" --format json --fail-on-error

# Lint a single file before opening a PR
gtm-toolkit lint content/blog/2024-01-01-launch.md
```

### AI-Powered Analysis
These commands generate prompts you can feed into local assistants such as Copilot, Cursor, or Claude Desktop.
```bash
# Analyze a competitor site (optional AI prompt)
gtm-toolkit analyze --competitor https://competitor.com --output competitor.json

# Generate content gap ideas (optional AI prompt)
gtm-toolkit analyze --gaps

# Research keywords with AI assistance
gtm-toolkit analyze --keywords "gtm as code" --output keywords.json
```

### Automated File Generation
```bash
# Generate robots.txt with AI bot controls
gtm-toolkit generate --robots

# Create comprehensive sitemap with images
gtm-toolkit generate --sitemap

# Generate complete SEO setup
gtm-toolkit generate --all --framework nextjs
```

### Google Search Console Integration
```bash
import { GoogleSearchConsoleClient } from 'gtm-toolkit';

const client = new GoogleSearchConsoleClient(credentials, 'https://yoursite.com');
const report = await client.generateSEOInsights({ days: 30 });
```

## CLI Overview

| Command | What it does |
| --- | --- |
| `gtm-toolkit init` | Detects your framework, scaffolds `gtm.config.js`, and optionally installs recommended dependencies. |
| `gtm-toolkit generate` | Writes `robots.txt`, `sitemap.xml`, and other SEO scaffolding for your framework. |
| `gtm-toolkit lint` | Runs the 16 SEO guard rails against Markdown content with console or JSON output. |
| `gtm-toolkit analyze` | Generates competitor, gap, and keyword prompts for local AI assistants. |
| `gtm-toolkit suggestions` | Builds an execution plan combining lint findings with prompts for local AI assistants. |
| `gtm-toolkit fix` | Applies auto-fixable issues from a plan, optionally reviewing each change interactively (includes local-AI prompts). |
| `gtm-toolkit audit` | Checks content files plus technical assets like `robots.txt` and `sitemap.xml`. |

## Programmatic API Highlights

```ts
import {
  lintContent,
  summarizeLintResults,
  generateRobots,
  generateSitemap,
  researchKeywords,
  GoogleSearchConsoleClient
} from 'gtm-toolkit';

const results = lintContent(markdownString, { filename: 'post.md' });
const { summary, score } = summarizeLintResults(results);

const robotsTxt = generateRobots(config, { includeAnalytics: true });
const sitemapXml = await generateSitemap(config, { contentPath: 'content', outputPath: 'public' });

const keywordIdeas = await researchKeywords('gtm as code', 'developers');
```

## Configuration

Create a `gtm.config.js` in your project root:

```javascript
module.exports = {
  framework: 'nextjs',
  seo: {
    siteName: 'Your Site Name',
    siteUrl: 'https://yoursite.com',
    defaultTitle: 'Your Default Title',
    defaultDescription: 'Your meta description',
    keywords: ['your', 'primary', 'keywords'], // [NEW] Custom primary keywords
    secondaryKeywords: ['secondary', 'terms'] // [NEW] Custom secondary keywords
  },
  content: {
    contentPath: 'content',
    blogPath: 'content/blog',
    outputPath: 'public'
  },
  robots: {
    allowAIBots: true,
    customRules: [
      'User-agent: GPTBot\\nAllow: /blog/',
      'User-agent: Claude-Web\\nAllow: /docs/'
    ],
    sitemapUrl: 'https://yoursite.com/sitemap.xml'
  },
  ai: {
    apiKey: process.env.GOOGLE_API_KEY, // [NEW] Use environment variable
    assistant: 'gemini',
    model: 'gemini-pro'
  }
}
```

## Environment Setup

```bash
# Required for AI-powered features via Google Gemini
GOOGLE_API_KEY=your_gemini_api_key

# Optional: Local assistant token
AI_ASSISTANT_KEY=optional_local_assistant_token

# Required for Google Search Console integration (optional)
GOOGLE_SEARCH_CONSOLE_CREDENTIALS=path/to/credentials.json
```

## SEO Guard Rails

GTM Toolkit implements proven SEO rules including:

### Must-Have Frontmatter
- ✅ **Title**: 45-70 characters with primary keyword
- ✅ **Date**: ISO format (YYYY-MM-DD)
- ✅ **Category**: From allowed categories
- ✅ **Summary**: 120-160 characters (meta description)
- ✅ **readTime**: Estimated reading time, e.g. "5 min read"

### Content Structure
- ✅ **Single H1**: From frontmatter title only
- ✅ **Hierarchical headings**: Proper H2→H3 flow
- ✅ **Keyword placement**: Natural primary keyword in first 100 words
- ✅ **Internal linking**: At least one internal link
- ✅ **Descriptive anchors**: No \"click here\" or bare URLs

### Technical SEO
- ✅ **Image alt text**: Meaningful descriptions for all images
- ✅ **No placeholders**: No lorem ipsum, #, /todo links
- ✅ **Valid Markdown**: No broken syntax
- ✅ **Keyword density**: Sensible density (<2.5%)

## Framework Integration

### Next.js
```bash
gtm-toolkit init --framework nextjs
# Generates: robots.txt, sitemap.xml, SEO components
```

### Nuxt
```bash
gtm-toolkit init --framework nuxt
# Generates: nuxt.config.js SEO setup, content validation
```

### Astro
```bash
gtm-toolkit init --framework astro
# Generates: Astro SEO components and content pipeline
```

### Custom Framework
```bash
gtm-toolkit init --framework custom
# Generates: Generic SEO files and validation rules
```

## CI/CD Integration

### GitHub Actions
```yaml
name: GTM Toolkit SEO Validation
on:
  pull_request:
    paths: ['content/**/*.md']

jobs:
  seo-validation:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '18'

      - name: Install GTM Toolkit
        run: npm install -g gtm-toolkit

      - name: Run SEO Linting
        run: gtm-toolkit lint --changed --format github
        env:
          AI_ASSISTANT_KEY: ${{ secrets.AI_ASSISTANT_KEY || 'not-set' }}
```

### Git Hooks
```bash
# Install pre-commit hooks
gtm-toolkit hooks install

# Automatically lints content before commits
# Prevents bad content from entering your repo
```

## Performance Tracking

GTM Toolkit provides comprehensive SEO and content performance monitoring through Google Search Console integration.

## Integrations

### Built-in Integrations
- ✅ **AI-Ready Integrations** - Intelligent content analysis and optimization
- ✅ **Google Search Console** - Performance tracking, keyword research, and indexing status
- ✅ **GitHub Actions** - CI/CD workflow integration

## Testing & Validation

```bash
# Run comprehensive test suite
npm test

# Test specific functionality
gtm-toolkit test seo-rules content/blog/
gtm-toolkit test robots-txt public/robots.txt
gtm-toolkit test sitemap public/sitemap.xml

# Performance benchmarking
gtm-toolkit benchmark --compare-competitors
```

## Documentation

- **[Getting Started Guide](https://gtmascode.dev/docs/getting-started)**
- **[API Reference](https://gtmascode.dev/docs/api)**
- **[Features Overview](https://gtmascode.dev/docs/features)**
- **[Best Practices](https://gtmascode.dev/docs/guides)**
- **[CLI Reference](https://gtmascode.dev/docs/api/commands)**

## Contributing

We welcome contributions! Please see our [Contributing Guide](CONTRIBUTING.md) for details.

## Attribution Requirement

This project is released under the MIT License with attribution. If you use GTM Toolkit in any public project, distribution, or documentation, please include a credit linking back to [Raz Kaplan](https://www.gtmascode.dev/) or [Raz Kaplan on LinkedIn](https://www.linkedin.com/in/razkaplan/).

### Development Setup
```bash
git clone https://github.com/razkaplan/gtm-toolkit.git
cd gtm-toolkit
npm install
npm run dev
```

### Running Tests
```bash
npm test                # Unit tests
npm run test:integration # Integration tests
npm run test:e2e        # End-to-end tests
```

## Roadmap

### v0.1.0 - Current Release
- ✅ AI-ready integration layer for content optimization
- ✅ 16 SEO rules with automated linting
- ✅ Google Search Console integration
- ✅ Smart robots.txt and sitemap generation
- ✅ CLI tools with interactive prompts
- ✅ TypeScript support and type safety

### v0.5.3 - AI & Config Update
- ✅ **Google Gemini Integration**: Replaced mock data with real AI calls
- ✅ **Dynamic Configuration**: Removed hardcoded keywords
- ✅ **Flexible Analysis**: Run keyword research with just an AI key (GSC optional)

### Future Enhancements
GTM Toolkit is actively developed with community input. Future enhancements will be driven by user feedback and real-world usage patterns.

## Use Cases

### Developer Marketing Teams
- Automate content validation in CI/CD pipelines
- Generate SEO-optimized documentation
- Track technical content performance
- Integrate marketing metrics with development workflows

### Content Teams
- Ensure consistent SEO compliance across all content
- Automate competitor analysis and content gap identification
- Generate data-driven content strategies
- Review and approve content in pull requests

### Growth Teams
- Connect marketing campaigns to code deployments
- Track feature launch performance automatically
- Generate changelog-driven marketing content
- Optimize conversion funnels with A/B testing

## Success Stories

> \"GTM Toolkit reduced our content creation time by 60% while improving our average SEO score by 40%. The AI-ready integration layer is game-changing for content optimization.\"
> — **Leading Developer Tools Company**

> \"Finally, a marketing tool that speaks developer language. Our entire go-to-market process is now in Git with automated quality gates.\"
> — **Y Combinator Startup**

## License

MIT License - see [LICENSE](LICENSE) file for details.

## Support

- **Documentation**: [gtmascode.dev/docs](https://gtmascode.dev/docs)
- **GitHub Issues**: [Report bugs or request features](https://github.com/razkaplan/gtm-toolkit/issues)
- **Website**: [gtmascode.dev](https://gtmascode.dev)

---

<div align="center">
  <strong>Built with ❤️ for the developer marketing community</strong><br>
  <sub>Transforming marketing from art to science, one commit at a time.</sub>
</div>
