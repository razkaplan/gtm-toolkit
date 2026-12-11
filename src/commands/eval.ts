import { Command } from 'commander';
import { spawnSync } from 'child_process';
import path from 'path';
import fs from 'fs';

// `gtm-toolkit eval`: the evals that ship with the toolkit.
//
// The promise eval is built in. It runs every promise the README makes
// against the copy that is installed, in throwaway projects, and prints the
// score. It answers "does this install do what it says" on the machine that
// asked, without sending anything anywhere and without a model.
//
// The other two evals need a coding agent and cost money, so they live in
// the repository and are listed here with where to find them.

const EVALS = [
  ['promises', 'built in', 'Does this install keep every promise in its README? No model, no network, under a minute.'],
  ['agent', 'in the repository', 'Is an agent cheaper with the toolkit than with a marketing skill, or with nothing? evals/agent/'],
  ['skill', 'in the repository', 'Does the bundled no-ai-slop skill remove slop and keep the facts? evals/skill/']
];

interface EvalOptions {
  only?: string;
  list?: boolean;
  verbose?: boolean;
}

export function createEvalCommand(): Command {
  const cmd = new Command('eval');

  cmd
    .description('Check this install against the promises in its README, and list the other evals')
    .option('--only <id>', 'check one promise')
    .option('--list', 'list the evals and where they run')
    .option('--verbose', 'print the kept promises too')
    .action((options: EvalOptions) => {
      if (options.list) {
        for (const [name, where, what] of EVALS) console.log(`${name.padEnd(9)} ${where.padEnd(18)} ${what}`);
        console.log('Run the built-in one with: gtm-toolkit eval');
        return;
      }
      const root = path.join(__dirname, '..', '..');
      const runner = path.join(root, 'evals', 'promise', 'run.mjs');
      if (!fs.existsSync(runner)) {
        console.error(`The promise eval is missing from this install (${runner}).`);
        process.exitCode = 1;
        return;
      }
      const args = [runner, '--package', root, '--no-save', '--require-all'];
      if (options.only) args.push('--only', options.only);
      if (!options.verbose) args.push('--quiet');
      const result = spawnSync(process.execPath, args, { stdio: 'inherit' });
      process.exitCode = result.status ?? 1;
    });

  return cmd;
}
