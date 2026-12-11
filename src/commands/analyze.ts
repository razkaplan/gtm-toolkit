// Analyze command implementation
import chalk from 'chalk';
import ora from 'ora';
import {
  createCompetitorInstruction,
  createGapAnalysisInstruction,
  createKeywordResearchInstruction
} from '../ai/claude-integration';
import { KeywordsResearchTool } from '../core/keywords-research';
import { writeFileSync, readFileSync, existsSync } from 'fs';
import path from 'path';
import { loadConfig } from '../utils/config';
import { loadContentFiles } from '../utils/content-loader';
import { aiApiKey, aiModel } from '../utils/ai-key';

interface AnalyzeCommandOptions {
  competitor?: string;
  gaps?: boolean;
  keywords?: string;
  output?: string;
}

// The result is JSON, and JSON is the only thing this command writes to
// stdout, so it can be piped. Progress and notes go to stderr.
const note = (message: string) => console.error(message);

export async function analyzeCommand(options: AnalyzeCommandOptions = {}) {
  const hasAction = Boolean(options.competitor || options.gaps || options.keywords);
  if (!hasAction) {
    printEntryPoints();
    return;
  }

  // One entry per analysis that ran.
  const results: Record<string, unknown> = {};

  try {
    // Competitor analysis
    if (options.competitor) {
      const spinner = ora(`Preparing local-AI prompt for ${options.competitor}...`).start();
      const competitorConfig = await loadConfig();
      results.competitor = createCompetitorInstruction(options.competitor, competitorConfig.seo?.siteName);
      spinner.succeed('Competitor benchmarking instructions ready');
    }

    // Content gaps analysis
    if (options.gaps) {
      const spinner = ora('Preparing content gap prompt...').start();
      // What the site already covers: the titles of its own posts.
      const gapConfig = await loadConfig();
      let currentTopics: string[] = [];
      try {
        const files = await loadContentFiles(gapConfig.content?.contentPath || 'content', { recursive: true });
        currentTopics = files
          .map(file => String(file.frontmatter?.title || '').trim())
          .filter(Boolean)
          .slice(0, 100);
      } catch {
        currentTopics = [];
      }
      results.gaps = createGapAnalysisInstruction(currentTopics, [], listedCompetitors());
      spinner.succeed('Gap analysis instructions ready');
    }

    // Keywords research
    if (options.keywords) {
      const keywords = await researchKeywords(options.keywords);
      if (!keywords) {
        process.exitCode = 1;
        return;
      }
      results.keywords = keywords;
    }
  } catch (error) {
    console.error(chalk.red('❌ Analysis failed:'), error);
    process.exitCode = 1;
    return;
  }

  // One analysis: its result as it is. Several: one document, keyed by analysis.
  const names = Object.keys(results);
  const output = JSON.stringify(names.length === 1 ? results[names[0]] : results, null, 2);
  if (options.output) {
    writeFileSync(options.output, output + '\n');
    note(chalk.green(`Saved to ${options.output}`));
  } else {
    console.log(output);
  }
}

// The competitor URLs in reports/competitors.md, the list `generate` creates
// for the project to fill in. The three addresses in the untouched template
// are placeholders, not competitors.
export function listedCompetitors(file: string = path.join('reports', 'competitors.md')): string[] {
  if (!existsSync(file)) {
    return [];
  }
  const urls = readFileSync(file, 'utf8').match(/https?:\/\/[^\s)>\]"']+/g) ?? [];
  const placeholder = /^https?:\/\/(www\.)?competitor-(one|two|three)\.com\/?$/;
  return [...new Set(urls.map(url => url.replace(/[.,;]+$/, '')))].filter(url => !placeholder.test(url));
}

function printEntryPoints(): void {
  const entryPoints = [
    { flag: '--competitor <url>', description: 'A prompt that benchmarks a competitor page against yours.' },
    { flag: '--gaps', description: 'A prompt that looks for gaps, built from the titles of your posts and the competitors in reports/competitors.md.' },
    { flag: '--keywords <topic>', description: 'Search Console queries and keyword ideas. Needs analytics.gsc in gtm.config.js, or GEMINI_API_KEY in the environment.' }
  ];

  console.log(chalk.cyan('🔍 GTM Toolkit Analyzer'));
  console.log(chalk.gray('\nWhat it can prepare:'));
  entryPoints.forEach(point => {
    console.log(chalk.gray(`  • ${point.flag}: ${point.description}`));
  });
  console.log(chalk.gray('\nEach prints JSON on stdout. Add --output <file> to save it.'));
  console.log(chalk.yellow('\nTip: pass one of the flags above to run an analysis.'));
}

// Returns null when the research could not run; the reason has been printed.
async function researchKeywords(topic: string): Promise<Record<string, unknown> | null> {
  const spinner = ora('Researching keywords...').start();
  let config;
  try {
    config = await loadConfig();
  } catch (error) {
    spinner.fail('Failed to load GTM Toolkit configuration.');
    console.error(chalk.red((error as Error).message));
    return null;
  }

  const gscConfig = config.analytics?.gsc;
  let credentials;
  let siteUrl = config.seo.siteUrl;

  if (gscConfig?.enabled && gscConfig.credentialsPath) {
    try {
      credentials = JSON.parse(readFileSync(path.resolve(gscConfig.credentialsPath), 'utf8'));
      if (gscConfig.siteUrl) siteUrl = gscConfig.siteUrl;
    } catch (error) {
      console.warn(chalk.yellow(`Warning: Failed to load GSC credentials: ${(error as Error).message}. Continuing without GSC data.`));
    }
  }

  const aiKey = aiApiKey(config);
  if (!credentials && !aiKey) {
    spinner.fail('Keyword research needs Search Console credentials or a Gemini API key.');
    note(chalk.yellow('Configure analytics.gsc in gtm.config.js, or set GEMINI_API_KEY in your environment.'));
    return null;
  }

  const keywordsTool = new KeywordsResearchTool({
    siteUrl,
    gscCredentials: credentials,
    aiAssistantKey: aiKey,
    aiModel: aiModel(config)
  });

  try {
    let gscKeywords: any[] = [];
    const endDate = new Date();
    const startDate = new Date(Date.now() - 28 * 24 * 60 * 60 * 1000);

    if (credentials) {
      try {
        gscKeywords = await keywordsTool.getCurrentKeywordPerformance({
          startDate: startDate.toISOString().split('T')[0],
          endDate: endDate.toISOString().split('T')[0],
          dimensions: ['query'],
          rowLimit: 50
        });
      } catch (e) {
        console.warn('GSC fetch failed, continuing with AI only.');
      }
    }
    const aiKeywords = await keywordsTool.researchKeywordsWithAI(topic, 'developers and marketers');

    spinner.succeed('Keywords research complete');
    return {
      siteUrl,
      window: {
        start: startDate.toISOString().split('T')[0],
        end: new Date().toISOString().split('T')[0]
      },
      gscTopQueries: gscKeywords ? gscKeywords.slice(0, 20) : [],
      aiSuggestions: aiKeywords,
      // A prompt for a local assistant, to take the research further.
      prompt: createKeywordResearchInstruction(topic, 'developers and marketers')
    };
  } catch (error) {
    spinner.fail('Keyword research failed.');
    console.error(chalk.red((error as Error).message));
    return null;
  }
}
