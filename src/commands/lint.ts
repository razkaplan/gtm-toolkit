import { Command } from 'commander';
import chalk from 'chalk';
import ora from 'ora';
import path from 'path';
import { globSync } from 'glob';
import { lintContent, lintOptionsFromConfig, summarizeLintResults } from '../core/seo-rules';
import { loadContentFiles } from '../utils/content-loader';
import { loadConfig } from '../core/config';

export function createLintCommand(): Command {
  const cmd = new Command('lint');

  cmd
    .description('Lint markdown content for GTM SEO guard rails')
    .argument('[paths...]', 'Files or directories to lint', ['content'])
    .option('-f, --format <type>', 'output format: console, compact (one line per problem), json', 'console')
    .option('--fail-on-error', 'Set non-zero exit code when errors are found')
    .action(async (paths: string[], options) => {
      // In JSON mode only the report goes to stdout; progress stays on stderr and silent.
      const quiet = options.format === 'json' || options.format === 'compact';
      const spinner = ora({ text: 'Loading content...', isSilent: quiet }).start();

      try {
        const targets = paths.length > 0 ? paths : ['content'];
        const files = [];

        for (const target of targets) {
          const expandedTargets = /[*?]/.test(target) ? globSync(target) : [target];

          for (const expandedTarget of expandedTargets) {
            try {
              const contentFiles = await loadContentFiles(expandedTarget, { recursive: true });
              files.push(...contentFiles);
            } catch (error) {
              spinner.warn(`Failed to load ${expandedTarget}: ${(error as Error).message}`);
            }
          }
        }

        if (files.length === 0) {
          spinner.fail('No content files found to lint');
          // The spinner is silent in the machine formats, and a silent failure
          // looks like a hang to a script.
          if (quiet) console.error(`No content files found in: ${targets.join(', ')}`);
          process.exitCode = 1;
          return;
        }

        spinner.succeed(`Linting ${files.length} content files...`);

        const config = loadConfig();

        const lintResults = files.map(file => {
          const results = lintContent(file.content, {
            filePath: file.path,
            frontmatter: file.frontmatter,
            ...lintOptionsFromConfig(config)
          });
          const { summary, score } = summarizeLintResults(results);
          return {
            file: file.path,
            results,
            summary,
            score
          };
        });

        if (options.format === 'compact') {
          // One line per problem, nothing for a clean file, one summary line.
          // Built for scripts and coding agents: no colour, no decoration.
          let errors = 0;
          let warnings = 0;
          let withProblems = 0;
          lintResults.forEach(entry => {
            const relativePath = path.relative(process.cwd(), entry.file) || entry.file;
            const problems = entry.results.filter(result => !result.passed && result.severity !== 'info');
            if (problems.length > 0) withProblems++;
            problems.forEach(result => {
              if (result.severity === 'error') errors++;
              else warnings++;
              console.log(`${relativePath}: ${result.rule} ${result.severity}: ${result.message}`);
            });
          });
          const n = lintResults.length;
          console.log(`${n} ${n === 1 ? 'file' : 'files'}, ${withProblems} with problems, ${errors} errors, ${warnings} warnings`);
        } else if (options.format === 'json') {
          const report = lintResults.map(entry => ({
            file: entry.file,
            summary: entry.summary,
            score: entry.score,
            findings: entry.results
          }));
          console.log(JSON.stringify(report, null, 2));
        } else {
          lintResults.forEach(entry => {
            const relativePath = path.relative(process.cwd(), entry.file) || entry.file;
            const heading = entry.summary.errors > 0
              ? chalk.red.bold('✖')
              : entry.summary.warnings > 0
                ? chalk.yellow.bold('⚠')
                : chalk.green.bold('✓');

            console.log(`\n${heading} ${chalk.bold(relativePath)} (${entry.score.toFixed(1)}%)`);
            // Every number, and what they are out of, so the line adds up.
            const total = entry.results.length;
            const funnelRules = entry.results.filter(result => result.rule.startsWith('GTM-')).length;
            const outOf = funnelRules > 0 ? ` (${total - funnelRules} SEO rules and the call-to-action rule)` : '';
            const info = entry.summary.info > 0 ? ` | info: ${entry.summary.info}` : '';
            console.log(
              chalk.gray(
                `   errors: ${entry.summary.errors} | warnings: ${entry.summary.warnings}${info} | passed: ${entry.summary.passed} of ${total}${outOf}`
              )
            );

            entry.results
              .filter(result => !result.passed)
              .forEach(result => {
                const label = result.severity === 'error'
                  ? chalk.red('error')
                  : result.severity === 'warning'
                    ? chalk.yellow('warning')
                    : chalk.blue('info');
                console.log(`   - [${label}] ${result.rule}: ${result.message}`);
                if (result.suggestion) {
                  console.log(chalk.gray(`     suggestion: ${result.suggestion}`));
                }
              });
          });
        }

        const totalErrors = lintResults.reduce((acc, entry) => acc + entry.summary.errors, 0);
        if (options.failOnError && totalErrors > 0) {
          process.exitCode = 1;
        }
      } catch (error) {
        spinner.fail('Failed to lint content');
        console.error(chalk.red((error as Error).message));
        process.exitCode = 1;
      }
    });

  return cmd;
}
