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
  force?: boolean;
}

// Shown when a file is left alone because it exists.
const SKIPPED = 'Left as it is. Pass --force to write it again.';

// keywords.md as the toolkit writes it when it has nothing to report: the note
// that Search Console is not connected, or a table with no rows. Neither is a
// report worth keeping, so neither stops a later run from writing a real one.
function isEmptyKeywordsReport(text: string): boolean {
  return text.includes('GSC credentials are not connected yet.') || text.includes('| No keyword data available |');
}

export async function generateCommand(options: GenerateCommandOptions = {}) {
  console.log(chalk.cyan('🔧 GTM Toolkit Generator'));
  
  // The files this command writes carry the site's address. Without a config
  // there is no address, and files for a placeholder domain do harm: a
  // robots.txt that points at someone else's sitemap, a sitemap of pages on
  // example.com.
  if (!existsSync('gtm.config.js')) {
    console.error(chalk.red('❌ No gtm.config.js in this folder, so there is no site to generate files for.'));
    console.error(chalk.gray('   Create one with: gtm-toolkit init --yes --site-url https://your-site.com'));
    process.exitCode = 1;
    return;
  }

  let config: GTMConfig;
  try {
    config = require(process.cwd() + '/gtm.config.js');
  } catch (error) {
    console.error(chalk.red(`❌ Could not read gtm.config.js: ${(error as Error).message}`));
    process.exitCode = 1;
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
        if (existsSync(robotsPath) && !options.force) {
          spinner.info(`robots.txt already exists at ${robotsPath}. ${SKIPPED}`);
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
        if (existsSync(sitemapPath) && !options.force) {
          spinner.info(`sitemap.xml already exists at ${sitemapPath}. ${SKIPPED}`);
        } else {
          mkdirSync(outputDir, { recursive: true });
          const sitemapGenerator = new SitemapGenerator(config);
          await sitemapGenerator.generate({
            contentPath: contentDir,
            outputPath: outputDir,
            staticPages: sitemapPages(config)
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
        if (existsSync(llmsPath) && !options.force) {
          spinner.info(`llms.txt already exists at ${llmsPath}. ${SKIPPED}`);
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
    // their <head> in code. Filled in from the config.
    if (options.meta || options.all) {
      const spinner = ora('Generating meta tags template...').start();
      try {
        const metaRelative = path.join('seo', 'meta-tags.json');
        const metaPath = path.resolve(metaRelative);
        if (existsSync(metaPath) && !options.force) {
          spinner.info(`Meta tags template already exists at ${metaRelative}. ${SKIPPED}`);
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
    console.error(chalk.red(`❌ Generation failed: ${(error as Error).message}`));
    process.exitCode = 1;
  } finally {
    try {
      await ensureStrategyDocs(config, Boolean(options.force));
    } catch (docError) {
      console.warn(chalk.yellow(`⚠️  Unable to update strategy docs: ${(docError as Error).message}`));
    }
  }
}

// competitors.md and target-audience.md are notes a person writes, so they are
// never written twice. keywords.md is a report: --force refreshes it.
async function ensureStrategyDocs(config: GTMConfig, force: boolean = false): Promise<void> {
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
  const gscConfig = config.analytics?.gsc;
  const gscConnected = Boolean(gscConfig?.enabled && gscConfig.credentialsPath);
  if (existsSync(keywordsPath)) {
    const replaceable = force || isEmptyKeywordsReport(readFileSync(keywordsPath, 'utf8'));
    // Nothing new to put in its place without Search Console.
    if (!replaceable || !gscConnected) {
      if (!replaceable) {
        console.log(chalk.gray(`ℹ️  Found existing keywords.md at ${keywordsPath}; leaving it unchanged. Pass --force to refresh it.`));
      }
      return;
    }
  }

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

    // No rows means the fetch failed or the property has no data yet. A table
    // with nothing in it would only stand in the way of the next run.
    if (performance.length === 0) {
      console.warn(chalk.yellow(`⚠️  Search Console returned no keyword data for ${siteUrl}, so reports/keywords.md was not written. Check the credentials file and that the service account can read this property, then run generate again.`));
      return;
    }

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
${tableRows.join('\n')}

## Next Steps

1. Review the keyword list with your content and growth teams.
2. Map each priority keyword to a landing page or content brief.
3. Run \`gtm-toolkit analyze --keywords "<topic>"\` for AI-assistant prompts once briefs are ready.
`;

    writeFileSync(keywordsPath, keywordsTemplate, 'utf8');
    console.log(chalk.green(`📄 Wrote keyword insight report to ${keywordsPath}`));
  } catch (error) {
    console.error(chalk.red('❌ Failed to generate keywords.md from Google Search Console data.'));
    console.error(chalk.red((error as Error).message));
  }
}

// The pages the sitemap lists besides the posts: the home page, and the ones
// the project names in sitemap.pages. Nothing is guessed: an address that does
// not exist does harm in a sitemap.
export function sitemapPages(config: GTMConfig): string[] {
  const named = Array.isArray(config.sitemap?.pages) ? config.sitemap!.pages! : [];
  const pages = named
    .filter(page => typeof page === 'string' && page.trim())
    .map(page => '/' + page.trim().replace(/^\/+|\/+$/g, ''));
  return [...new Set(['/', ...pages])];
}

// Site-wide meta tag defaults, taken from gtm.config.js.
export function buildMetaTemplate(config: GTMConfig) {
  const siteUrl = config.seo.siteUrl.replace(/\/+$/, '');
  const handle = String(config.seo.twitterHandle ?? '').trim().replace(/^@+/, '');
  const facebookAppId = String(config.seo.facebookAppId ?? '').trim();

  // The analytics ids the project configured, for the code that builds the
  // page head. A provider that is switched off is left out.
  const analytics: Record<string, unknown> = {};
  const ga4 = config.analytics?.ga4;
  if (ga4?.measurementId && ga4.enabled !== false) {
    analytics.ga4 = { measurementId: ga4.measurementId };
  }
  const posthog = config.analytics?.posthog;
  if (posthog?.apiKey && posthog.enabled !== false) {
    analytics.posthog = { apiKey: posthog.apiKey, host: posthog.host };
  }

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
      ...(handle ? { site: `@${handle}` } : {}),
      title: config.seo.defaultTitle,
      description: config.seo.defaultDescription
    },
    ...(facebookAppId ? { facebook: { appId: facebookAppId } } : {}),
    ...(Object.keys(analytics).length > 0 ? { analytics } : {}),
    robots: 'index, follow'
  };
}
