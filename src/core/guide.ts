// `gtm-toolkit guide`: the whole workflow on one screen.
//
// Written for a reader with no time: a person in a hurry, or a coding agent
// that would otherwise call --help on every command to find the same thing.
// The rule list comes from the rules themselves, so it cannot go stale.
import { FUNNEL_RULES, SEO_RULES } from './seo-rules';
import { AUTO_FIXABLE_RULES } from './auto-fix';

export function buildGuide(): string {
  const rules = SEO_RULES.map(rule => {
    const auto = AUTO_FIXABLE_RULES.includes(rule.id) ? ' (auto)' : '';
    return `  ${rule.id} ${rule.severity.padEnd(7)} ${rule.description}${auto}`;
  });

  return [
    'gtm-toolkit: working guide',
    '',
    'Check and fix content (markdown with frontmatter, default folder: content/):',
    '  1. gtm-toolkit lint <path> --format compact    one line per problem: file, rule, message',
    '  2. gtm-toolkit fix <path> --auto --worksheet   makes the fixes marked (auto) below, then prints and saves',
    '                                                 gtm-fixes.json: one entry per problem that needs words',
    '  3. write each "replacement" in gtm-fixes.json, then run: gtm-toolkit fix --apply gtm-fixes.json',
    '     An answer that still breaks its rule is not written. It stays in the file with the reason.',
    '  4. lint again. Anything still listed is edited by hand.',
    '  lint is the check for these rules: there is no need to write another checker.',
    '  Add --fail-on-error to lint to get exit code 1 when an error remains.',
    '  A clean run prints only the summary line, e.g. "30 files, 0 with problems, 0 errors, 0 warnings".',
    '',
    'Rules:',
    ...rules,
    ...FUNNEL_RULES.map(rule => `  ${rule.id} ${rule.severity.padEnd(7)} ${rule.description}; runs when funnel.ctaUrl is set (auto when funnel.ctaLine is set)`),
    '',
    'Frontmatter a post needs: title, date (YYYY-MM-DD), category, summary, readTime ("5 min read").',
    'The keyword checks in SEO-001, SEO-004, SEO-012 and SEO-052 run only when seo.keywords is set in gtm.config.js.',
    'Categories are free unless content.categories lists the allowed ones.',
    '',
    'Other commands:',
    '  gtm-toolkit init --yes --site-url <url>       write gtm.config.js without prompts',
    '  gtm-toolkit generate --all                    robots.txt, sitemap.xml, llms.txt, seo/meta-tags.json (add --force to refresh files that exist)',
    '  gtm-toolkit lint <path> --format json         every rule for every file, as JSON',
    '  gtm-toolkit fix <path> --dry-run --auto       show the lines that would change',
    '  gtm-toolkit slop <path> --format compact      AI-writing patterns, one line per finding: file, line, pattern, fix',
    '  gtm-toolkit audit --all                       a summary score for content and site files',
  ].join('\n');
}

// `gtm-toolkit guide --agents`: a block for the project's agent instructions
// (AGENTS.md, CLAUDE.md). An agent that has to look the workflow up often
// does not, and writes its own checker instead. This puts the loop where the
// agent already reads.
export function buildAgentBlock(): string {
  return [
    '## Content checks (gtm-toolkit)',
    '',
    'This project checks and fixes its content with gtm-toolkit. Use it; do not write another checker.',
    '',
    '- Find problems: `npx gtm-toolkit lint <path> --format compact`. One line per problem: file, rule id, message.',
    '- Fix them: `npx gtm-toolkit fix <path> --auto --worksheet` makes the mechanical fixes, then prints and saves',
    '  `gtm-fixes.json`, one entry per problem that needs words. Write each `"replacement"` in that file, then run',
    '  `npx gtm-toolkit fix --apply gtm-fixes.json`. An answer that still breaks its rule is refused with the reason.',
    '- Check again with lint. Edit by hand only what is still listed.',
    '- Every rule, on one screen: `npx gtm-toolkit guide`.',
  ].join('\n');
}
