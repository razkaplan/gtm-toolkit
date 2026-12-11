// Generate command implementation
import chalk from 'chalk';
import ora from 'ora';
import path from 'path';
import { RobotsGenerator } from '../generators/robots-generator';
import { SitemapGenerator } from '../generators/sitemap-generator';
import { GTMConfig } from '../types';
import { existsSync, readFileSync, mkdirSync, writeFileSync } from 'fs';
import { auditCommand } from './audit';
import { GoogleSearchConsoleClient } from '../integrations/google-search-console';
import { KeywordsResearchTool } from '../core/keywords-research';
import { buildLlmsTxt } from '../generators/llms-generator';

interface GenerateCommandOptions {
  robots?: boolean;
  sitemap?: boolean;
  meta?: boolean;
  llms?: boolean;
  all?: boolean;
}

export async function generateCommand(options: GenerateCommandOptions = {}) {
  console.log(chalk.cyan('🔧 GTM Toolkit Generator'));
  
  // Load config
  let config: GTMConfig;
  try {
    if (existsSync('gtm.config.js')) {
      config = require(process.cwd() + '/gtm.config.js');
    } else {
      // Default config
      config = {
        framework: 'nextjs',
        analytics: {},
        seo: {
          siteName: 'My Site',
          siteUrl: 'https://example.com',
          defaultTitle: 'My Site',
          defaultDescription: 'My site description'
        },
        content: {},
        robots: {
          allowAIBots: true,
          customRules: [],
          sitemapUrl: 'https://example.com/sitemap.xml'
        },
        geo: {
          enabled: true,
          optimizeForAI: true,
          structuredData: true
        }
      } as GTMConfig;
    }
  } catch (error) {
    console.error(chalk.red('❌ Failed to load config:'), error);
    return;
  }

  // Where the project keeps its posts and its served files. One answer for
  // every file this command writes.
  const outputDir = config.content?.outputPath || 'public';
  const contentDir = config.content?.contentPath || 'content';

  console.log(chalk.gray('\n🧪 Running audit before generation...'));
  try {
    await auditCommand({ all: true });
    console.log(chalk.gray('📝 Audit complete. Proceeding with generation tasks...\n'));
  } catch (error) {
    console.warn(chalk.yellow('⚠️ Audit encountered an issue, continuing with generation. Details below:'));
    console.warn(chalk.yellow((error as Error).message));
  }

  try {
    // Generate robots.txt
    if (options.robots || options.all) {
      const spinner = ora('Generating robots.txt...').start();
      try {
        const robotsPath = path.resolve(outputDir, 'robots.txt');
        if (existsSync(robotsPath)) {
          spinner.info(`robots.txt already exists at ${robotsPath}. Skipping to avoid overriding.`);
        } else {
          mkdirSync(outputDir, { recursive: true });
          const robotsGenerator = new RobotsGenerator(config);
          robotsGenerator.generate({
            outputPath: outputDir,
            includeAnalytics: true
          });
          spinner.succeed('robots.txt generated');
        }
      } catch (error) {
        spinner.fail('Failed to generate robots.txt');
        throw error;
      }
    }

    // Generate sitemap.xml
    if (options.sitemap || options.all) {
      const spinner = ora('Generating sitemap.xml...').start();
      try {
        const sitemapPath = path.resolve(outputDir, 'sitemap.xml');
        if (existsSync(sitemapPath)) {
          spinner.info(`sitemap.xml already exists at ${sitemapPath}. Skipping to avoid overriding.`);
        } else {
          mkdirSync(outputDir, { recursive: true });
          const sitemapGenerator = new SitemapGenerator(config);
          await sitemapGenerator.generate({
            contentPath: contentDir,
            outputPath: outputDir,
            staticPages: ['/', '/about', '/contact', '/blog', '/services']
          });
          spinner.succeed('sitemap.xml generated');
        }
      } catch (error) {
        spinner.fail('Failed to generate sitemap.xml');
        throw error;
      }
    }

    // Generate llms.txt: the site's index for AI assistants.
    if (options.llms || options.all) {
      const spinner = ora('Generating llms.txt...').start();
      try {
        const llmsPath = path.resolve(outputDir, 'llms.txt');
        if (existsSync(llmsPath)) {
          spinner.info(`llms.txt already exists at ${llmsPath}. Skipping to avoid overriding.`);
        } else {
          mkdirSync(outputDir, { recursive: true });
          writeFileSync(llmsPath, buildLlmsTxt(config, contentDir), 'utf8');
          spinner.succeed(`llms.txt written to ${path.join(outputDir, 'llms.txt')}`);
        }
      } catch (error) {
        spinner.fail('Failed to generate llms.txt');
        throw error;
      }
    }

    // Generate meta tags: site-wide defaults as data, for teams that build
    // their <head> in code. Filled in from the config, never overwritten.
    if (options.meta || options.all) {
      const spinner = ora('Generating meta tags template...').start();
      try {
        const metaRelative = path.join('seo', 'meta-tags.json');
        const metaPath = path.resolve(metaRelative);
        if (existsSync(metaPath)) {
          spinner.info(`Meta tags template already exists at ${metaRelative}. Skipping to avoid overriding.`);
        } else {
          mkdirSync(path.dirname(metaPath), { recursive: true });
          writeFileSync(metaPath, JSON.stringify(buildMetaTemplate(config), null, 2) + '\n', 'utf8');
          spinner.succeed(`Meta tags template written to ${metaRelative}`);
        }
      } catch (error) {
        spinner.fail('Failed to generate meta tags template');
        throw error;
      }
    }

    if (config.geo?.enabled && config.analytics?.gsc?.enabled && config.analytics?.gsc?.credentialsPath) {
      const spinner = ora('Building AI overview keyword report...').start();
      try {
        const credentialsPath = path.resolve(config.analytics.gsc.credentialsPath);
        const credentials = JSON.parse(readFileSync(credentialsPath, 'utf8'));
        const siteUrl = config.analytics.gsc.siteUrl || config.seo.siteUrl;
        const client = new GoogleSearchConsoleClient(credentials, siteUrl);
        const reportsDir = path.resolve('reports');
        if (!existsSync(reportsDir)) {
          mkdirSync(reportsDir, { recursive: true });
        }
        const outputPath = path.join(reportsDir, 'ai-overview-keywords.csv');
        await client.exportAiOverviewKeywords({ outputPath });
        spinner.succeed(`AI overview keyword report saved to ${path.relative(process.cwd(), outputPath)}`);
      } catch (error) {
        spinner.warn('Failed to build AI overview keyword report');
        console.warn(chalk.yellow((error as Error).message));
      }
    }

    console.log(chalk.green('✅ Generation complete!'));
  } catch (error) {
    console.error(chalk.red('❌ Generation failed:'), error);
  } finally {
    try {
      await ensureStrategyDocs(config);
    } catch (docError) {
      console.warn(chalk.yellow(`⚠️  Unable to update strategy docs: ${(docError as Error).message}`));
    }
  }
}

async function ensureStrategyDocs(config: GTMConfig): Promise<void> {
  const reportsDir = path.resolve('reports');
  if (!existsSync(reportsDir)) {
    mkdirSync(reportsDir, { recursive: true });
  }

  const competitorsPath = path.join(reportsDir, 'competitors.md');
  if (!existsSync(competitorsPath)) {
    const competitorsTemplate = `# Competitor Inventory

List your direct and indirect competitors below. Include full URLs so GTM Toolkit and your local AI assistants can benchmark positioning accurately.

- https://competitor-one.com
- https://competitor-two.com
- https://competitor-three.com

> Update this list regularly to keep audits aligned with your go-to-market reality.
`;
    writeFileSync(competitorsPath, competitorsTemplate, 'utf8');
    console.log(chalk.green(`📄 Created competitor tracker at ${competitorsPath}`));
  } else {
    console.log(chalk.gray(`ℹ️  Found existing competitors.md at ${competitorsPath}; leaving it unchanged.`));
  }

  const audiencePath = path.join(reportsDir, 'target-audience.md');
  if (!existsSync(audiencePath)) {
    const audienceTemplate = `# Target Audience Brief

- **Primary audience:** Add the main group you serve (e.g., Growth marketers, Founders)
- **Core personas:** Add bullet points describing roles and responsibilities
- **Jobs to be done:** Describe the problems you help them solve
- **Core messaging:** Capture the message you use in marketing and sales assets

Run \`gtm-toolkit init\` to populate this template with guided prompts and keep it aligned with your positioning.
`;
    writeFileSync(audiencePath, audienceTemplate, 'utf8');
    console.log(chalk.yellow(`⚠️  Created placeholder target-audience.md at ${audiencePath}. Run 'gtm-toolkit init' to populate it.`));
  } else {
    console.log(chalk.gray(`ℹ️  Found existing target-audience.md at ${audiencePath}; leaving it unchanged.`));
  }

  const keywordsPath = path.join(reportsDir, 'keywords.md');
  if (existsSync(keywordsPath)) {
    console.log(chalk.gray(`ℹ️  Found existing keywords.md at ${keywordsPath}; leaving it unchanged.`));
    return;
  }

  const gscConfig = config.analytics?.gsc;
  if (!gscConfig?.enabled || !gscConfig.credentialsPath) {
    const placeholder = `# Google Search Console Keyword Insights

GSC credentials are not connected yet.

1. Add your Search Console service account JSON to the project.
2. Update \`analytics.gsc\` inside \`gtm.config.js\` with the credentials path and site URL.
3. Re-run \`gtm-toolkit generate --all\` to pull live keyword data.

Until credentials are connected, this file is a placeholder to remind you to integrate Google Search Console.`;

    writeFileSync(keywordsPath, placeholder, 'utf8');
    console.log(chalk.yellow(`⚠️  Created placeholder keywords.md at ${keywordsPath}. Connect Google Search Console and re-run the generator for live data.`));
    return;
  }

  try {
    const credentialsPath = path.resolve(gscConfig.credentialsPath);
    const credentials = JSON.parse(readFileSync(credentialsPath, 'utf8'));
    const siteUrl = gscConfig.siteUrl || config.seo.siteUrl;
    const keywordsTool = new KeywordsResearchTool({
      siteUrl,
      gscCredentials: credentials
    });

    const endDate = new Date();
    const startDate = new Date(Date.now() - 28 * 24 * 60 * 60 * 1000);
    const performance = await keywordsTool.getCurrentKeywordPerformance({
      startDate: startDate.toISOString().split('T')[0],
      endDate: endDate.toISOString().split('T')[0],
      dimensions: ['query'],
      rowLimit: 50
    });

    const tableRows = performance.slice(0, 20).map(row => {
      const ctrPercent = `${(row.ctr * 100).toFixed(2)}%`;
      const avgPosition = row.position ? row.position.toFixed(1) : 'n/a';
      return `| ${row.query} | ${row.clicks} | ${row.impressions} | ${ctrPercent} | ${avgPosition} |`;
    });

    const keywordsTemplate = `# Google Search Console Keyword Insights

Site: ${siteUrl}
Report window: ${startDate.toISOString().split('T')[0]} → ${endDate.toISOString().split('T')[0]}

These queries were pulled automatically from Google Search Console. Prioritize the terms with high impressions and low average position to guide your next optimization cycle.

| Query | Clicks | Impressions | CTR | Avg. Position |
| --- | --- | --- | --- | --- |
${tableRows.length > 0 ? tableRows.join('\n') : '| No keyword data available | 0 | 0 | 0% | n/a |'}

## Next Steps

1. Review the keyword list with your content and growth teams.
2. Map each priority keyword to a landing page or content brief.
3. Run \`gtm-toolkit analyze --keywords "<topic>"\` for AI-assistant prompts once briefs are ready.
`;

    writeFileSync(keywordsPath, keywordsTemplate, 'utf8');
    console.log(chalk.green(`📄 Created keyword insight report at ${keywordsPath}`));
  } catch (error) {
    console.error(chalk.red('❌ Failed to generate keywords.md from Google Search Console data.'));
    console.error(chalk.red((error as Error).message));
  }
}

// Site-wide meta tag defaults, taken from gtm.config.js.
export function buildMetaTemplate(config: GTMConfig) {
  const siteUrl = config.seo.siteUrl.replace(/\/+$/, '');
  return {
    title: config.seo.defaultTitle,
    titleTemplate: `%s | ${config.seo.siteName}`,
    description: config.seo.defaultDescription,
    canonicalBase: siteUrl,
    openGraph: {
      siteName: config.seo.siteName,
      type: 'website',
      url: siteUrl,
      title: config.seo.defaultTitle,
      description: config.seo.defaultDescription
    },
    twitter: {
      card: 'summary_large_image',
      title: config.seo.defaultTitle,
      description: config.seo.defaultDescription
    },
    robots: 'index, follow'
  };
}
