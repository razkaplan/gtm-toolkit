// Configuration management
import { writeFileSync, existsSync } from 'fs';
import { resolve } from 'path';
import { GTMConfig } from '../types';

export function saveConfig(config: GTMConfig, path: string = 'gtm.config.js'): void {
  const configContent = `module.exports = ${JSON.stringify(config, null, 2)};`;
  writeFileSync(path, configContent, 'utf8');
}

export function loadConfig(path: string = 'gtm.config.js'): GTMConfig | null {
  // Resolve against the project directory. A bare 'gtm.config.js' handed to
  // require() is looked up as a package name and is never found.
  const fullPath = resolve(process.cwd(), path);
  if (!existsSync(fullPath)) {
    return null;
  }

  try {
    delete require.cache[require.resolve(fullPath)];
    return require(fullPath);
  } catch (error) {
    console.error(`Could not read ${path}: ${(error as Error).message}`);
    return null;
  }
}

export function getDefaultConfig(): GTMConfig {
  return {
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
  };
}
