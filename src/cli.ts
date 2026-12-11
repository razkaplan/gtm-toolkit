#!/usr/bin/env node

// A dependency still loads Node's built-in punycode module, and Node answers
// with a two-line deprecation warning (DEP0040) on every run. It says nothing
// about the user's project, so it is dropped. Other warnings pass through.
const emitWarning = process.emitWarning.bind(process);
process.emitWarning = ((warning: unknown, ...rest: unknown[]) => {
  const first = rest[0] as { code?: string } | string | undefined;
  const code = typeof first === 'object' && first !== null ? first.code : rest[1];
  if (code === 'DEP0040') return;
  return (emitWarning as (...args: unknown[]) => void)(warning, ...rest);
}) as typeof process.emitWarning;

import { Command } from 'commander';
import chalk from 'chalk';
import { initCommand } from './commands/init';
import { generateCommand } from './commands/generate';
import { analyzeCommand } from './commands/analyze';
import { auditCommand } from './commands/audit';
import { createSuggestionsCommand } from './commands/suggestions';
import { createFixCommand } from './commands/fix';
import { createLintCommand } from './commands/lint';
import { createSlopCommand } from './commands/slop';
import { createEvalCommand } from './commands/eval';
import { createSkillsCommand } from './commands/skills';
import { buildAgentBlock, buildGuide } from './core/guide';

const program = new Command();
const version = require('../package.json').version as string;

program
  .name('gtm-toolkit')
  .description('Continuous Marketing Automation Toolkit - SEO, GEO, and Analytics')
  .version(version);

// ASCII Art Banner
const banner = `
${chalk.cyan('GTM Toolkit')} ${chalk.gray(`v${version}`)}
${chalk.gray('Continuous Marketing Automation')}
`;

// Machine-readable output must be the only thing on stdout.
const argv = process.argv.slice(2);
const machineFormats = ['json', 'compact'];
const wantsPlainOutput =
  argv[0] === 'guide' ||
  argv[0] === 'eval' ||
  argv[0] === 'skills' ||
  // analyze prints JSON once it is given something to analyze.
  (argv[0] === 'analyze' && argv.some(arg => /^(-c|-g|-k|--competitor|--gaps|--keywords)(=|$)/.test(arg))) ||
  // The worksheet is read and written by scripts and agents.
  argv.some(arg => arg === '--apply' || arg.startsWith('--apply=') || arg === '--worksheet' || arg.startsWith('--worksheet=')) ||
  argv.some((arg, i) => machineFormats.some(f => arg === `--format=${f}`) || (machineFormats.includes(arg) && ['--format', '-f'].includes(argv[i - 1])));
if (!wantsPlainOutput) {
  console.log(banner);
}

// For commands that take flags and no words. `generate robots` is a slip for
// `generate --robots`: without this check the word is dropped and the command
// runs as if nothing had been asked for.
function flagsOnly<T>(action: (options: T) => void | Promise<void>) {
  return (options: T, command: Command): void | Promise<void> => {
    if (command.args.length === 0) {
      return action(options);
    }
    const flags = command.options.map(option => option.long);
    for (const word of command.args) {
      const meant = flags.includes(`--${word}`) ? ` Did you mean --${word}?` : '';
      console.error(chalk.red(`❌ Unknown argument "${word}".${meant}`));
    }
    console.error(chalk.gray(`   ${command.name()} takes flags only. Run \`gtm-toolkit ${command.name()} --help\` to see them.`));
    process.exitCode = 1;
  };
}

program
  .command('init')
  .description('Initialize GTM Toolkit in your project')
  .option('-f, --framework <type>', 'framework (nextjs, nuxt, astro, custom); detected from the project when omitted')
  .option('--analytics <type>', 'analytics provider to preselect (ga4, posthog, both, none)', 'both')
  .option('--skip-install', 'skip npm package installation')
  .option('-y, --yes', 'no prompts: write gtm.config.js from flags and detection (for CI and coding agents)')
  .option('--site-url <url>', 'site URL, e.g. https://your-site.com (required with --yes unless it can be detected)')
  .option('--site-name <name>', 'site name')
  .option('--content-path <path>', 'where the markdown content lives (default: the framework\'s content folder)')
  .option('--ga4-id <id>', 'GA4 measurement ID, e.g. G-XXXXXXXXXX')
  .option('--posthog-key <key>', 'PostHog project API key')
  .option('--no-ai-bots', 'block AI crawlers in the generated robots.txt')
  .option('--force', 'replace a gtm.config.js that already exists')
  .action(flagsOnly(initCommand));

program
  .command('generate')
  .alias('gen')
  .description('Generate SEO and marketing files')
  .option('-r, --robots', 'generate robots.txt')
  .option('-s, --sitemap', 'generate sitemap.xml')
  .option('-m, --meta', 'generate meta tags template')
  .option('-l, --llms', 'generate llms.txt, the site index for AI assistants')
  .option('--all', 'generate all files')
  .option('--force', 'write the chosen files again when they exist (the default never overwrites)')
  .action(flagsOnly(generateCommand));

program
  .command('analyze')
  .description('Prepare prompts for an assistant you run yourself (--gaps, --competitor). Only --keywords can call a model: Gemini, when GEMINI_API_KEY is set')
  .option('-c, --competitor <url>', 'a prompt that benchmarks a competitor page against your site')
  .option('-g, --gaps', 'a prompt that looks for content gaps, from your post titles and reports/competitors.md')
  .option('-k, --keywords <topic>', 'Search Console queries for the site, and keyword ideas from Gemini when GEMINI_API_KEY is set')
  .option('-o, --output <file>', 'save the JSON to a file instead of printing it')
  .action(flagsOnly(analyzeCommand));

program
  .command('audit')
  .description('Audit SEO compliance and performance')
  .option('-c, --content', 'audit content SEO')
  .option('-t, --technical', 'audit technical SEO')
  .option('--all', 'run all audits (the default when no flag is given)')
  .action(flagsOnly(auditCommand));

program
  .command('guide')
  .description('Print a short working guide: the check and fix loop, and every rule')
  .option('--agents', 'print a block for the project\'s agent instructions (AGENTS.md, CLAUDE.md)')
  .action((options: { agents?: boolean }) => {
    console.log(options.agents ? buildAgentBlock() : buildGuide());
  });

program.addHelpText('after', '\nNew here, or a coding agent? Run `gtm-toolkit guide` for the whole workflow on one screen.');

program.addCommand(createLintCommand());
program.addCommand(createSlopCommand());
program.addCommand(createEvalCommand());
program.addCommand(createSkillsCommand());
program.addCommand(createSuggestionsCommand());
program.addCommand(createFixCommand());

program.parse();
