// Audit command implementation
import chalk from 'chalk';
import ora from 'ora';
import { lintContent, lintOptionsFromConfig } from '../core/seo-rules';
import { loadConfig } from '../core/config';
import { readdirSync, readFileSync, existsSync } from 'fs';
import { join } from 'path';

interface AuditOptions {
  content?: boolean;
  technical?: boolean;
  all?: boolean;
}

export async function auditCommand(options: AuditOptions = {}) {
  console.log(chalk.cyan('🕵️ GTM Toolkit Auditor'));

  // The same folders `lint` and `generate` use.
  const config = loadConfig();
  const contentPath = config?.content?.contentPath || 'content';
  const outputPath = config?.content?.outputPath || 'public';

  // With no flag there is one sensible reading: audit everything.
  const everything = options.all || (!options.content && !options.technical);

  try {
    // Content SEO audit
    if (options.content || everything) {
      const spinner = ora('Auditing content SEO...').start();
      
      let totalFiles = 0;
      let totalIssues = 0;
      let totalScore = 0;

      if (existsSync(contentPath)) {
        const auditResults = await auditContentDirectory(contentPath);
        totalFiles = auditResults.fileCount;
        totalIssues = auditResults.issueCount;
        totalScore = auditResults.averageScore;
      }

      spinner.succeed(`Content audit complete: ${totalFiles} files, ${totalIssues} issues, ${totalScore.toFixed(1)}% average score`);
    }

    // Technical SEO audit
    if (options.technical || everything) {
      const spinner = ora('Auditing technical SEO...').start();
      
      const technicalIssues: string[] = [];
      
      // Check for robots.txt
      if (!existsSync(join(outputPath, 'robots.txt'))) {
        technicalIssues.push('Missing robots.txt file');
      }
      
      // Check for sitemap.xml
      if (!existsSync(join(outputPath, 'sitemap.xml'))) {
        technicalIssues.push('Missing sitemap.xml file');
      }
      
      if (technicalIssues.length === 0) {
        spinner.succeed('Technical SEO audit complete: No issues found');
      } else {
        spinner.warn(`Technical SEO audit complete: ${technicalIssues.length} issues found`);
        technicalIssues.forEach(issue => {
          console.log(chalk.yellow(`  ⚠️  ${issue}`));
        });
      }
    }

  } catch (error) {
    console.error(chalk.red('❌ Audit failed:'), error);
    process.exitCode = 1;
  }
}

async function auditContentDirectory(dirPath: string): Promise<{
  fileCount: number;
  issueCount: number;
  averageScore: number;
}> {
  let fileCount = 0;
  let totalIssues = 0;
  let totalScore = 0;

  function processDirectory(path: string) {
    const items = readdirSync(path, { withFileTypes: true });
    
    for (const item of items) {
      const itemPath = join(path, item.name);
      
      if (item.isDirectory()) {
        processDirectory(itemPath);
      } else if (item.name.endsWith('.md') || item.name.endsWith('.mdx')) {
        fileCount++;
        const result = auditFile(itemPath);
        totalIssues += result.issues;
        totalScore += result.score;
      }
    }
  }

  processDirectory(dirPath);

  return {
    fileCount,
    issueCount: totalIssues,
    averageScore: fileCount > 0 ? totalScore / fileCount : 0
  };
}

function auditFile(filePath: string): { issues: number; score: number } {
  try {
    const content = readFileSync(filePath, 'utf8');
    // The same linter and the same project settings as `gtm-toolkit lint`,
    // so the two commands never disagree about a file.
    const results = lintContent(content, { filePath, ...lintOptionsFromConfig(loadConfig()) });
    const issues = results.filter(result => !result.passed).length;
    const score = results.length > 0 ? ((results.length - issues) / results.length) * 100 : 0;
    return { issues, score };
  } catch (error) {
    return { issues: 1, score: 0 };
  }
}
