import { Command } from 'commander';
import chalk from 'chalk';
import path from 'path';
import fs from 'fs-extra';
import { loadConfig } from '../utils/config';
import { loadContentFiles } from '../utils/content-loader';
import { findSlop, type SlopFinding } from '../core/slop';

interface SlopCommandOptions {
  format: string;
  hardOnly?: boolean;
  failOnHard?: boolean;
  emDashes?: string;
}

export function createSlopCommand(): Command {
  const cmd = new Command('slop');

  cmd
    .description('Name the AI-writing patterns in your content, with the line and a fix')
    .argument('[paths...]', 'files or folders to check', ['content/'])
    .option('-f, --format <type>', 'output format: console, compact (one line per finding), json', 'console')
    .option('--hard-only', 'leave out the findings that need judgment')
    .option('--fail-on-hard', 'exit with code 1 when a hard finding remains')
    .option('--em-dashes <policy>', 'none: every em dash is a hard finding. sparing: one or two in a long piece are left for review')
    .action(async (paths: string[], options: SlopCommandOptions) => {
      try {
        const config = await loadConfig().catch(() => ({} as any));
        const emDashes = (options.emDashes ?? config?.writing?.emDashes ?? 'sparing') === 'none' ? 'none' : 'sparing';
        const extensions = config?.content?.extensions || ['.md', '.mdx'];

        const files: string[] = [];
        for (const target of paths) {
          if (!(await fs.pathExists(target))) {
            console.error(`No file or folder at: ${target}`);
            process.exitCode = 1;
            return;
          }
          const loaded = await loadContentFiles(target, { extensions, includeDrafts: true });
          files.push(...loaded.map(file => file.path));
        }
        if (files.length === 0) {
          console.error(`No content files found in: ${paths.join(', ')}`);
          process.exitCode = 1;
          return;
        }

        const report: { file: string; findings: SlopFinding[] }[] = [];
        for (const file of files) {
          const all = findSlop(await fs.readFile(file, 'utf-8'), { emDashes });
          report.push({
            file: path.relative(process.cwd(), file) || file,
            findings: options.hardOnly ? all.filter(f => f.severity === 'hard') : all
          });
        }

        const count = (severity: string) => report.reduce((n, entry) => n + entry.findings.filter(f => f.severity === severity).length, 0);
        const hard = count('hard');
        const review = count('review');
        const withFindings = report.filter(entry => entry.findings.length > 0).length;
        const summary = `${report.length} ${report.length === 1 ? 'file' : 'files'}, ${withFindings} with findings, ${hard} hard, ${review} review`;

        if (options.format === 'json') {
          console.log(JSON.stringify(report, null, 2));
        } else if (options.format === 'compact') {
          for (const entry of report) {
            for (const f of entry.findings) console.log(`${entry.file}:${f.line}: ${f.pattern} (${f.severity}): "${f.match}" -> ${f.fix}`);
          }
          console.log(summary);
        } else {
          for (const entry of report) {
            if (entry.findings.length === 0) continue;
            console.log(`\n${chalk.bold(entry.file)}`);
            for (const f of entry.findings) {
              const tag = f.severity === 'hard' ? chalk.red('hard  ') : chalk.yellow('review');
              console.log(`  ${tag} line ${f.line}  ${f.pattern}: "${f.match}"`);
              console.log(chalk.gray(`         ${f.fix}`));
            }
          }
          console.log(`\n${summary}`);
          if (hard === 0) console.log(chalk.green('No hard findings.'));
        }

        if (options.failOnHard && hard > 0) process.exitCode = 1;
      } catch (error) {
        console.error(chalk.red('Slop check failed:'), error);
        process.exit(1);
      }
    });

  return cmd;
}
