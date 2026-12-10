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
    '  1. gtm-toolkit lint <path> --format compact   one line per problem: file, rule, message',
    '  2. gtm-toolkit fix <path> --auto              applies the fixes marked (auto) below',
    '  3. edit the remaining problems by hand, then lint again',
    '  Add --fail-on-error to lint to get exit code 1 when an error remains.',
    '  A clean run prints only the summary line, e.g. "30 files, 0 with problems, 0 errors, 0 warnings".',
    '',
    'Rules:',
    ...rules,
    ...FUNNEL_RULES.map(rule => `  ${rule.id} ${rule.severity.padEnd(7)} ${rule.description}; runs when funnel.ctaUrl is set (auto when funnel.ctaLine is set)`),
    '',
    'Frontmatter a post needs: title, date (YYYY-MM-DD), category, summary, readTime ("5 min read").',
    'Keyword rules run only when seo.keywords is set in gtm.config.js.',
    'Categories are free unless content.categories lists the allowed ones.',
    '',
    'Other commands:',
    '  gtm-toolkit init --yes --site-url <url>       write gtm.config.js without prompts',
    '  gtm-toolkit generate --all                    robots.txt, sitemap.xml, llms.txt, seo/meta-tags.json (never overwrites)',
    '  gtm-toolkit lint <path> --format json         every rule for every file, as JSON',
    '  gtm-toolkit fix <path> --dry-run --auto       show the lines that would change',
    '  gtm-toolkit audit --all                       a summary score for content and site files',
  ].join('\n');
}
