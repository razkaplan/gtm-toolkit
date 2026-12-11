import { Command } from 'commander';
import { FixSuggestionsGenerator, ExecutionPlan } from '../ai/fix-suggestions';
import { loadContentFiles } from '../utils/content-loader';
import { loadConfig } from '../utils/config';
import path from 'path';
import fs from 'fs-extra';
import chalk from 'chalk';
import ora from 'ora';
import { lintOptionsFromConfig } from '../core/seo-rules';
import { fixContextFromConfig } from '../core/auto-fix';

interface SuggestionsCommandOptions {
  output: string;
  ai?: boolean;
  maxPerFile: string;
  focus: string;
  format: string;
  preview?: boolean;
}

export function createSuggestionsCommand(): Command {
  const cmd = new Command('suggestions');

  cmd
    .description('Write the plan fix works from: every lint finding, ranked, and one prompt per file for an assistant you run yourself. Calls no model')
    .argument('[path]', 'Content directory to analyze', 'content/')
    .option('-o, --output <file>', 'Output file for execution plan', 'fix-execution-plan.md')
    .option('--no-ai', 'Leave the assistant prompts out: lint findings only')
    .option('--max-per-file <number>', 'Maximum suggestions per file, most important first', '10')
    .option('--focus <areas>', 'Focus areas named in the assistant prompts (comma-separated): seo,content,structure,technical', 'seo,content,structure')
    .option('--format <type>', 'Output format: markdown, json', 'markdown')
    .option('--preview', 'Preview suggestions without saving to file')
    .action(async (contentPath: string, options: SuggestionsCommandOptions) => {
      const config = await loadConfig();
      const spinner = ora('Analyzing content and generating fix suggestions...').start();

      try {
        // Load content files
        const resolvedPath = path.resolve(contentPath);
        if (!await fs.pathExists(resolvedPath)) {
          spinner.fail(`Content path does not exist: ${resolvedPath}`);
          process.exit(1);
        }

        const contentFiles = await loadContentFiles(resolvedPath, {
          extensions: config.content?.extensions || ['.md', '.mdx']
        });

        if (contentFiles.length === 0) {
          spinner.fail('No content files found');
          process.exit(1);
        }

        spinner.text = `Found ${contentFiles.length} content files. Generating suggestions...`;

        // Initialize fix suggestions generator
        const suggestionsGenerator = new FixSuggestionsGenerator();

        // Generate fix suggestions
        const focusAreas = options.focus
          ? options.focus.split(',').map(area => area.trim())
          : ['seo', 'content', 'structure'];
        const maxSuggestions = Number.parseInt(options.maxPerFile, 10);
        const executionPlan = await suggestionsGenerator.generateFixSuggestions(contentFiles, {
          includeAISuggestions: options.ai !== false,
          maxSuggestionsPerFile: Number.isNaN(maxSuggestions) ? 10 : maxSuggestions,
          focusAreas,
          lintOptions: lintOptionsFromConfig(config),
          fixContext: fixContextFromConfig(config)
        });

        spinner.succeed(executionPlan.summary.totalIssues === 0
          ? `No problems found in ${contentFiles.length} ${contentFiles.length === 1 ? 'file' : 'files'}`
          : `Plan ready: ${executionPlan.summary.totalIssues} ${executionPlan.summary.totalIssues === 1 ? 'item' : 'items'} in ${contentFiles.length} ${contentFiles.length === 1 ? 'file' : 'files'}`);

        // Display summary
        if (executionPlan.summary.totalIssues > 0) {
          displayExecutionSummary(executionPlan);
        }

        // Save or preview results
        if (options.preview) {
          console.log('\n' + chalk.yellow('📋 Preview Mode - No files saved'));
          if (options.format === 'json') {
            console.log(JSON.stringify(executionPlan, null, 2));
          } else {
            const markdown = suggestionsGenerator.formatExecutionPlanAsMarkdown(executionPlan);
            console.log(markdown);
          }
        } else {
          const outputPath = path.resolve(options.output);

          if (options.format === 'json') {
            await fs.writeJSON(outputPath.replace('.md', '.json'), executionPlan, { spaces: 2 });
            console.log(chalk.green(`\n✅ Execution plan saved to: ${outputPath.replace('.md', '.json')}`));
          } else {
            await suggestionsGenerator.generateMarkdownReport(executionPlan, outputPath);
            // The markdown is for people. `gtm-toolkit fix` reads the same plan
            // from a JSON file written next to it.
            await fs.writeJSON(outputPath.replace(/\.md$/, '') + '.json', executionPlan, { spaces: 2 });
            console.log(chalk.green(`\n✅ Execution plan saved to: ${outputPath}`));
          }

          // Show next steps
          displayNextSteps(executionPlan);
        }

      } catch (error) {
        spinner.fail('Failed to generate fix suggestions');
        console.error(chalk.red('Error:'), error);
        process.exit(1);
      }
    });

  return cmd;
}

function displayExecutionSummary(plan: ExecutionPlan): void {
  const { summary } = plan;

  console.log('\n' + chalk.bold.blue('📊 Execution Plan Summary'));
  console.log('─'.repeat(50));

  console.log(chalk.green(`✅ Auto-fixable issues: ${summary.autoFixableIssues}`));
  console.log(chalk.yellow(`👨‍💻 Manual review required: ${summary.manualReviewIssues}`));

  if (plan.fixes.some(fix => fix.id.startsWith('ai-guidance-'))) {
    console.log('\n' + chalk.gray('🧠 The plan holds one prompt per file with problems, for a local assistant (Copilot, Cursor, Claude Desktop). The toolkit calls no model itself.'));
  }

  console.log('\n' + chalk.bold('Priority Breakdown:'));
  Object.entries(summary.priorityBreakdown).forEach(([priority, count]) => {
    const color = priority === 'critical' ? 'red' : priority === 'high' ? 'yellow' : 'gray';
    console.log(chalk[color](`  ${priority}: ${count} issues`));
  });

  // Show top 3 most common issues
  const issueTypes = plan.fixes.reduce((acc, fix) => {
    acc[fix.category] = (acc[fix.category] || 0) + 1;
    return acc;
  }, {} as Record<string, number>);

  const topIssues = Object.entries(issueTypes)
    .sort(([,a], [,b]) => b - a)
    .slice(0, 3);

  if (topIssues.length > 0) {
    console.log('\n' + chalk.bold('Top Issue Categories:'));
    topIssues.forEach(([category, count]) => {
      console.log(chalk.gray(`  ${category}: ${count} issues`));
    });
  }
}

function displayNextSteps(plan: ExecutionPlan): void {
  if (plan.nextSteps.length === 0 && plan.recommendations.length === 0) {
    return;
  }
  console.log('\n' + chalk.bold.cyan('🚀 Recommended Next Steps:'));
  console.log('─'.repeat(50));

  plan.nextSteps.forEach((step, i) => {
    console.log(chalk.cyan(`${i + 1}. ${step}`));
  });

  console.log('\n' + chalk.bold.yellow('💡 Notes:'));
  plan.recommendations.forEach(rec => {
    console.log(chalk.yellow(`  • ${rec}`));
  });
}
