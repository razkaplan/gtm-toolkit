import { Command } from 'commander';
import path from 'path';
import os from 'os';
import fs from 'fs-extra';

// `gtm-toolkit skills`: the agent skills that ship with the toolkit.
//
// A skill is a folder with a SKILL.md that a coding agent loads when a task
// matches its description. The toolkit's skills use its commands, so the
// agent writes and the tool checks.

const skillsRoot = (): string => path.join(__dirname, '..', '..', 'skills');

function available(): { name: string; description: string }[] {
  const root = skillsRoot();
  if (!fs.existsSync(root)) return [];
  return fs
    .readdirSync(root)
    .filter(name => fs.existsSync(path.join(root, name, 'SKILL.md')))
    .map(name => {
      const text = fs.readFileSync(path.join(root, name, 'SKILL.md'), 'utf-8');
      const description = text.match(/^description:\s*(.+)$/m)?.[1]?.trim() ?? '';
      return { name, description };
    });
}

const sameContent = (a: string, b: string): boolean =>
  fs.readdirSync(a).every(file => fs.existsSync(path.join(b, file)) && fs.readFileSync(path.join(a, file), 'utf-8') === fs.readFileSync(path.join(b, file), 'utf-8'));

export function createSkillsCommand(): Command {
  const cmd = new Command('skills').description('List and install the agent skills that ship with the toolkit');

  cmd
    .command('list')
    .description('list the bundled skills')
    .action(() => {
      for (const skill of available()) console.log(`${skill.name}\n  ${skill.description}`);
      console.log('\nInstall one with: gtm-toolkit skills add <name>');
    });

  cmd
    .command('add <name>')
    .description('copy a bundled skill into .claude/skills in this project')
    .option('--global', 'install for every project, in ~/.claude/skills')
    .option('--force', 'replace a skill of the same name that is already there')
    .action((name: string, options: { global?: boolean; force?: boolean }) => {
      const skill = available().find(s => s.name === name);
      if (!skill) {
        console.error(`No bundled skill named ${name}. Bundled: ${available().map(s => s.name).join(', ') || 'none'}`);
        process.exitCode = 1;
        return;
      }
      const source = path.join(skillsRoot(), name);
      const base = options.global ? os.homedir() : process.cwd();
      const target = path.join(base, '.claude', 'skills', name);
      const shown = options.global ? path.join('~', '.claude', 'skills', name) : path.join('.claude', 'skills', name);

      if (fs.existsSync(target)) {
        if (sameContent(source, target)) {
          console.log(`${name} is already installed at ${shown}, and up to date.`);
          return;
        }
        if (!options.force) {
          // Someone may have edited their copy. It is theirs.
          console.error(`${shown} already exists and differs from the bundled skill. Nothing was changed. Use --force to replace it.`);
          process.exitCode = 1;
          return;
        }
      }
      fs.ensureDirSync(target);
      for (const file of fs.readdirSync(source)) fs.copyFileSync(path.join(source, file), path.join(target, file));
      console.log(`Installed ${name} at ${shown} (${fs.readdirSync(source).join(', ')}).`);
      console.log('Your agent loads it when a task matches its description.');
    });

  return cmd;
}
