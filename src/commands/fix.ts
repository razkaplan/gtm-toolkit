import { Command } from 'commander';
import { FixSuggestionsGenerator, ExecutionPlan, FixSuggestion } from '../ai/fix-suggestions';
import { loadContentFiles } from '../utils/content-loader';
import { loadConfig } from '../utils/config';
import inquirer from 'inquirer';
import path from 'path';
import fs from 'fs-extra';
import chalk from 'chalk';
import ora from 'ora';
import { lintContent, lintOptionsFromConfig } from '../core/seo-rules';
import { applyAutoFixToContent, changedLines, fixContextFromConfig, ruleOfFix, type FixContext } from '../core/auto-fix';
import type { ProjectLintOptions } from '../core/seo-rules';
import { WORKSHEET_FILE, applyEntry, serializeWorksheet, worksheetEntries, worksheetHow, type Worksheet, type WorksheetEntry } from '../core/worksheet';

interface FixExecutionResult {
  applied: FixSuggestion[];
  failed: FixSuggestion[];
  skipped: FixSuggestion[];
}

interface FixCommandOptions {
  plan: string;
  auto?: boolean;
  confidence: string;
  priority: string;
  dryRun?: boolean;
  backup?: boolean;
  interactive?: boolean;
  worksheet?: boolean | string;
  apply?: string;
}

export function createFixCommand(): Command {
  const cmd = new Command('fix');

  cmd
    .description('Apply the fixes that can be made automatically, and list the ones that need you')
    .argument('[path]', 'Content directory to fix', 'content/')
    .option('--plan <file>', 'Use existing execution plan file', 'fix-execution-plan.md')
    .option('--auto', 'Apply fixes automatically without confirmation')
    .option('--confidence <level>', 'Minimum confidence level: low, medium, high', 'medium')
    .option('--priority <level>', 'Minimum priority level: low, medium, high, critical', 'medium')
    .option('--dry-run', 'Show what would be changed without applying fixes')
    .option('--backup', 'Create backup of files before applying fixes')
    .option('--interactive', 'Review each fix individually')
    .option('--worksheet [file]', `After fixing, list the problems that need words in a worksheet (default: ${WORKSHEET_FILE})`)
    .option('--apply <file>', 'Write the answers from a filled-in worksheet into the posts')
    .action(async (contentPath: string, options: FixCommandOptions) => {
      try {
        const projectConfig = await loadConfig();
        const lintOptions = lintOptionsFromConfig(projectConfig);

        if (options.apply) {
          process.exitCode = await applyWorksheet(options.apply, lintOptions);
          return;
        }

        await runFixes(contentPath, options, fixContextFromConfig(projectConfig), lintOptions);

        if (options.worksheet && !options.dryRun) {
          const file = typeof options.worksheet === 'string' ? options.worksheet : WORKSHEET_FILE;
          await writeWorksheet(contentPath, file, projectConfig, lintOptions);
        }
      } catch (error) {
        console.error(chalk.red('❌ Fix execution failed:'), error);
        process.exit(1);
      }
    });

  return cmd;
}

// The plan-based fixes: the ones the toolkit can make by itself.
async function runFixes(contentPath: string, options: FixCommandOptions, fixContext: FixContext, lintOptions: ProjectLintOptions): Promise<void> {
    let executionPlan: ExecutionPlan;

    // Check if execution plan exists
    const planPath = path.resolve(options.plan);
    if (await fs.pathExists(planPath)) {
      console.log(chalk.blue('📋 Loading existing execution plan...'));
      executionPlan = (await loadExecutionPlan(planPath)) ?? (await generateNewExecutionPlan(contentPath));
    } else {
      console.log(chalk.yellow('📝 No execution plan found. Generating new suggestions...'));
      executionPlan = await generateNewExecutionPlan(contentPath);
    }

    if (executionPlan.fixes.length === 0) {
      console.log(chalk.green('✅ Nothing to fix: no file has a problem.'));
      return;
    }

    // Display execution plan summary
    displayExecutionSummary(executionPlan);

    // Filter fixes based on options
    const eligibleFixes = filterFixes(executionPlan.fixes, {
      confidence: options.confidence,
      priority: options.priority,
      autoFixableOnly: options.auto
    });

    if (eligibleFixes.length === 0) {
      console.log(chalk.yellow('⚠️  No fixes match the specified criteria.'));
      return;
    }

    console.log(chalk.green(`\n✅ Found ${eligibleFixes.length} eligible fixes`));

    // Show what will be changed
    if (options.dryRun) {
      await showDryRunPreview(eligibleFixes, fixContext);
      return;
    }

    // Get user confirmation
    if (!options.auto) {
      const shouldProceed = await confirmExecution(eligibleFixes, Boolean(options.interactive));
      if (!shouldProceed) {
        console.log(chalk.yellow('❌ Execution cancelled by user'));
        return;
      }
    }

    // Create backups if requested
    if (options.backup) {
      await createBackups(eligibleFixes);
    }

    // Execute fixes
    const results = await executeFixes(eligibleFixes, fixContext, lintOptions);

    // Display results
    displayExecutionResults(results);

    // Generate post-execution report
    await generatePostExecutionReport(results, executionPlan);

    // A fix that was promised and could not be applied is a failure.
    if (results.failed.length > 0) {
      process.exitCode = 1;
    }
}

// The problems that need words, written to a worksheet and printed, so a
// writer (or a coding agent) can answer without opening the posts.
async function writeWorksheet(contentPath: string, file: string, config: any, lintOptions: ProjectLintOptions): Promise<void> {
  const contentFiles = await loadContentFiles(contentPath, { extensions: config.content?.extensions || ['.md', '.mdx'] });
  const fixes: WorksheetEntry[] = [];
  for (const contentFile of contentFiles) {
    const relative = path.relative(process.cwd(), contentFile.path) || contentFile.path;
    fixes.push(...worksheetEntries(await fs.readFile(contentFile.path, 'utf-8'), relative, lintOptions));
  }
  const text = serializeWorksheet({ how: worksheetHow(file), fixes });
  await fs.writeFile(path.resolve(file), text, 'utf-8');
  console.log(`\n${fixes.length} ${fixes.length === 1 ? 'problem needs' : 'problems need'} words. Worksheet: ${file}`);
  if (fixes.length > 0) console.log(text.trimEnd());
}

// Writes the answers into the posts. An answer that still breaks its rule is
// not written; it goes back into the worksheet with the reason. Returns the
// exit code: 1 when an answer was refused.
async function applyWorksheet(file: string, lintOptions: ProjectLintOptions): Promise<number> {
  const sheetPath = path.resolve(file);
  if (!(await fs.pathExists(sheetPath))) {
    console.error(`No worksheet at ${file}. Create one with: gtm-toolkit fix <path> --auto --worksheet`);
    return 1;
  }
  const sheet: Worksheet = JSON.parse(await fs.readFile(sheetPath, 'utf-8'));
  const contents = new Map<string, string>();
  const left: WorksheetEntry[] = [];
  let applied = 0;
  let refused = 0;

  for (const entry of sheet.fixes ?? []) {
    const { refused: _previous, ...clean } = entry;
    if (entry.replacement === null || entry.replacement === undefined) {
      left.push(clean);
      continue;
    }
    const filePath = path.resolve(entry.file);
    if (!contents.has(filePath)) {
      contents.set(filePath, (await fs.pathExists(filePath)) ? await fs.readFile(filePath, 'utf-8') : '');
    }
    const result = (await fs.pathExists(filePath)) ? applyEntry(contents.get(filePath) as string, entry, lintOptions) : { refused: 'the file does not exist' };
    if ('refused' in result) {
      refused++;
      left.push({ ...clean, replacement: null, refused: result.refused });
      console.log(`${entry.file}: ${entry.rule} not written: ${result.refused}`);
    } else {
      applied++;
      contents.set(filePath, result.content);
    }
  }

  for (const [filePath, content] of contents) {
    if (content) await fs.writeFile(filePath, content, 'utf-8');
  }
  await fs.writeFile(sheetPath, serializeWorksheet({ how: worksheetHow(file), fixes: left }), 'utf-8');

  const unanswered = left.length - refused;
  console.log(`${applied} written, ${refused} not written, ${unanswered} unanswered${left.length > 0 ? `. Left in ${file}` : ''}`);
  return refused > 0 ? 1 : 0;
}

// The plan as data. A markdown plan is read from the JSON file that
// `suggestions` writes next to it. Null when there is none, in which case the
// plan is rebuilt from the content.
async function loadExecutionPlan(planPath: string): Promise<ExecutionPlan | null> {
  const jsonPath = planPath.endsWith('.json') ? planPath : planPath.replace(/\.md$/, '') + '.json';
  if (!(await fs.pathExists(jsonPath))) {
    return null;
  }
  return JSON.parse(await fs.readFile(jsonPath, 'utf-8'));
}

async function generateNewExecutionPlan(contentPath: string): Promise<ExecutionPlan> {
  const config = await loadConfig();
  const contentFiles = await loadContentFiles(contentPath, {
    extensions: config.content?.extensions || ['.md', '.mdx']
  });

  const generator = new FixSuggestionsGenerator();

  return await generator.generateFixSuggestions(contentFiles, { lintOptions: lintOptionsFromConfig(config), fixContext: fixContextFromConfig(config) });
}

function displayExecutionSummary(plan: ExecutionPlan): void {
  console.log('\n' + chalk.bold.blue('📋 Execution Plan Summary'));
  console.log('─'.repeat(50));
  console.log(chalk.green(`✅ Auto-fixable: ${plan.summary.autoFixableIssues}`));
  console.log(chalk.yellow(`👨‍💻 Manual review: ${plan.summary.manualReviewIssues}`));
  if (plan.fixes.some(fix => fix.id.startsWith('ai-guidance-'))) {
    console.log(chalk.gray('\n🧠 The manual items include one prompt per file for a local assistant (Copilot, Cursor, Claude Desktop).'));
  }
}

function filterFixes(fixes: FixSuggestion[], criteria: {
  confidence: string;
  priority: string;
  autoFixableOnly?: boolean;
}): FixSuggestion[] {
  const confidenceOrder = { low: 0, medium: 1, high: 2 };
  const priorityOrder = { low: 0, medium: 1, high: 2, critical: 3 };

  return fixes.filter(fix => {
    if (criteria.autoFixableOnly && !fix.autoFixable) return false;
    if (confidenceOrder[fix.confidence] < confidenceOrder[criteria.confidence as keyof typeof confidenceOrder]) return false;
    if (priorityOrder[fix.priority] < priorityOrder[criteria.priority as keyof typeof priorityOrder]) return false;
    return true;
  });
}

async function showDryRunPreview(fixes: FixSuggestion[], ctx: FixContext = {}): Promise<void> {
  console.log('\n' + chalk.bold.cyan('🔍 Dry Run Preview - Changes That Would Be Made:'));
  console.log('─'.repeat(60));

  // Fixes to the same file build on each other, as they will when applied.
  const working = new Map<string, string>();

  for (const [index, fix] of fixes.entries()) {
    console.log(`\n${index + 1}. ${chalk.bold(fix.issue)}`);
    console.log(`   File: ${chalk.gray(fix.file)}`);
    console.log(`   Priority: ${getPriorityColor(fix.priority)(fix.priority.toUpperCase())}`);

    if (!fix.autoFixable) {
      console.log(`   ${chalk.yellow('Manual:')} ${fix.suggestion}`);
      continue;
    }
    const before = working.get(fix.file) ?? (await fs.readFile(fix.file, 'utf-8'));
    const after = applyAutoFixToContent(before, ruleOfFix(fix), { ...ctx, fileName: path.basename(fix.file) });
    if (after === null) {
      console.log(`   ${chalk.red('Cannot be applied automatically:')} ${fix.suggestion}`);
      continue;
    }
    working.set(fix.file, after);
    const { removed, added } = changedLines(before, after);
    removed.forEach(line => console.log(`   ${chalk.red('-')} ${line}`));
    added.forEach(line => console.log(`   ${chalk.green('+')} ${line}`));
  }

  console.log('\n' + chalk.yellow('💡 Run without --dry-run to apply these changes'));
}

async function confirmExecution(fixes: FixSuggestion[], interactive: boolean): Promise<boolean> {
  if (interactive) {
    return await confirmInteractively(fixes);
  } else {
    return await confirmBulk(fixes);
  }
}

async function confirmBulk(fixes: FixSuggestion[]): Promise<boolean> {
  console.log('\n' + chalk.bold.yellow('⚠️  Ready to Apply Fixes'));
  console.log('─'.repeat(40));

  const autoFixable = fixes.filter(f => f.autoFixable).length;
  const manual = fixes.length - autoFixable;

  console.log(`📝 ${fixes.length} total fixes will be applied:`);
  console.log(`   ${chalk.green(`• ${autoFixable} automatic fixes`)}`);
  console.log(`   ${chalk.yellow(`• ${manual} requiring review`)}`);

  const { proceed } = await inquirer.prompt([{
    type: 'confirm',
    name: 'proceed',
    message: 'Do you want to proceed with applying these fixes?',
    default: false
  }]);

  return proceed;
}

async function confirmInteractively(fixes: FixSuggestion[]): Promise<boolean> {
  console.log('\n' + chalk.bold.cyan('🔍 Interactive Fix Review'));
  console.log('Review each fix individually...\n');

  const selectedFixes: string[] = [];

  for (const fix of fixes) {
    console.log(`\n${chalk.bold(fix.issue)}`);
    console.log(`File: ${chalk.gray(fix.file)}`);
    console.log(`Priority: ${getPriorityColor(fix.priority)(fix.priority)}`);
    console.log(`Suggestion: ${fix.suggestion}`);

    if (fix.beforeExample && fix.afterExample) {
      console.log(`${chalk.red('Before:')} ${fix.beforeExample}`);
      console.log(`${chalk.green('After:')}  ${fix.afterExample}`);
    }

    const { apply } = await inquirer.prompt([{
      type: 'confirm',
      name: 'apply',
      message: 'Apply this fix?',
      default: fix.autoFixable && fix.confidence === 'high'
    }]);

    if (apply) {
      selectedFixes.push(fix.id);
    }
  }

  if (selectedFixes.length === 0) {
    console.log(chalk.yellow('\n⚠️  No fixes selected'));
    return false;
  }

  console.log(chalk.green(`\n✅ Selected ${selectedFixes.length} fixes to apply`));

  const { finalConfirm } = await inquirer.prompt([{
    type: 'confirm',
    name: 'finalConfirm',
    message: 'Proceed with applying the selected fixes?',
    default: true
  }]);

  return finalConfirm;
}

async function createBackups(fixes: FixSuggestion[]): Promise<void> {
  const spinner = ora('Creating backups...').start();

  const uniqueFiles = [...new Set(fixes.map(f => f.file))];
  const backupDir = path.join(process.cwd(), '.gtm-backups', new Date().toISOString().split('T')[0]);

  await fs.ensureDir(backupDir);

  for (const filePath of uniqueFiles) {
    const fileName = path.basename(filePath);
    const backupPath = path.join(backupDir, fileName);
    await fs.copy(filePath, backupPath);
  }

  spinner.succeed(`Backups created in ${backupDir}`);
}

async function executeFixes(fixes: FixSuggestion[], ctx: FixContext = {}, lintOptions: ProjectLintOptions = {}): Promise<FixExecutionResult> {
  const spinner = ora('Applying fixes...').start();

  const results: FixExecutionResult = {
    applied: [],
    failed: [],
    skipped: []
  };

  let alreadyFixed = 0;
  for (const fix of fixes) {
    // A fix that needs a person is never counted as applied.
    if (!fix.autoFixable) {
      results.skipped.push(fix);
      continue;
    }
    try {
      const content = await fs.readFile(fix.file, 'utf-8');
      // A plan can be older than the files. A fix whose rule no longer fails
      // has already been made, by an earlier run or by hand.
      const rule = ruleOfFix(fix);
      const stillFails = lintContent(content, { filePath: fix.file, ...lintOptions }).some(result => result.rule === rule && !result.passed);
      if (!stillFails) {
        alreadyFixed++;
        continue;
      }
      const updated = applyAutoFixToContent(content, rule, { ...ctx, fileName: path.basename(fix.file) });
      if (updated === null) {
        results.failed.push(fix);
        continue;
      }
      await fs.writeFile(fix.file, updated, 'utf-8');
      results.applied.push(fix);
      spinner.text = `Applied: ${fix.issue}`;
    } catch (error) {
      console.warn(`Failed to apply fix ${fix.id}: ${(error as Error).message}`);
      results.failed.push(fix);
    }
  }

  const already = alreadyFixed > 0 ? `, ${alreadyFixed} already fixed` : '';
  if (results.failed.length > 0) {
    spinner.warn(`Applied ${results.applied.length} fixes, ${results.failed.length} could not be applied${already}`);
  } else {
    spinner.succeed(`Applied ${results.applied.length} fixes${already}`);
  }
  return results;
}

function displayExecutionResults(results: FixExecutionResult): void {
  console.log('\n' + chalk.bold.green('📊 Execution Results'));
  console.log('─'.repeat(40));

  console.log(chalk.green(`✅ Applied: ${results.applied.length} fixes`));
  if (results.failed.length > 0) {
    console.log(chalk.red(`❌ Failed: ${results.failed.length} fixes`));
  }
  if (results.skipped.length > 0) {
    console.log(chalk.yellow(`✍️  Left for manual work: ${results.skipped.length} fixes`));
  }

  if (results.failed.length > 0) {
    console.log('\n' + chalk.bold.red('Failed Fixes:'));
    results.failed.forEach(fix => {
      console.log(chalk.red(`  • ${fix.file}: ${fix.issue}`));
    });
  }
}

async function generatePostExecutionReport(results: FixExecutionResult, originalPlan: ExecutionPlan): Promise<void> {
  const totalAttempted = results.applied.length + results.failed.length;
  const successRate = totalAttempted > 0
    ? Math.round((results.applied.length / totalAttempted) * 100)
    : 0;

  const recommendationsSection = originalPlan.recommendations.length > 0
    ? originalPlan.recommendations.map(rec => `- ${rec}`).join('\n')
    : '- No additional recommendations recorded.';

  const nextStepsSection = originalPlan.nextSteps.length > 0
    ? originalPlan.nextSteps.map(step => `- ${step}`).join('\n')
    : '- No next steps recorded.';

  const reportContent = `# GTM Toolkit - Fix Execution Report

*Generated on ${new Date().toLocaleString()}*

## Execution Summary

- **Total Fixes Attempted:** ${totalAttempted}
- **Successfully Applied:** ${results.applied.length}
- **Failed:** ${results.failed.length}
- **Success Rate:** ${successRate}%

## Plan Overview

- **Auto-fixable Issues in Plan:** ${originalPlan.summary.autoFixableIssues}
- **Manual Review Issues in Plan:** ${originalPlan.summary.manualReviewIssues}

## Applied Fixes

${results.applied.map(fix => `
### ${fix.issue}
- **File:** \`${fix.file}\`
- **Priority:** ${fix.priority}
- **Category:** ${fix.category}
- **Fix Applied:** ${fix.suggestion}
`).join('\n')}

${results.failed.length > 0 ? `
## Failed Fixes

${results.failed.map(fix => `
### ${fix.issue}
- **File:** \`${fix.file}\`
- **Reason:** Auto-fix failed - requires manual intervention
- **Suggested Action:** ${fix.suggestion}
`).join('\n')}
` : ''}

## Recommendations

${recommendationsSection}

## Next Steps

${nextStepsSection}

${results.failed.length > 0 ? `
## Manual Follow-up Required

- Review failed fixes and apply changes manually.
- Consider generating a new execution plan after manual updates.
` : ''}

---

*Report generated by GTM Toolkit*
`;

  const reportPath = path.join(process.cwd(), 'fix-execution-report.md');
  await fs.writeFile(reportPath, reportContent, 'utf-8');

  console.log(chalk.blue(`\n📄 Detailed report saved to: ${reportPath}`));
}

function getPriorityColor(priority: string): (text: string) => string {
  switch (priority) {
    case 'critical': return chalk.red.bold;
    case 'high': return chalk.red;
    case 'medium': return chalk.yellow;
    default: return chalk.gray;
  }
}
