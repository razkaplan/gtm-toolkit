// Intelligent robots.txt Generator with AI Bot Controls

import { writeFileSync } from 'fs';
import { join } from 'path';
import { GTMConfig } from '../types';

// The crawlers AI companies document for training, search and user-requested
// fetches. Each gets its own group so a site can open or close them together.
export const AI_CRAWLERS = [
  'GPTBot',
  'OAI-SearchBot',
  'ChatGPT-User',
  'ClaudeBot',
  'Claude-SearchBot',
  'Claude-User',
  'anthropic-ai',
  'Google-Extended',
  'PerplexityBot',
  'Perplexity-User',
  'CCBot',
  'Applebot-Extended'
];

const PRIVATE_PATHS = ['/admin/', '/api/', '/private/'];

export interface RobotRule {
  userAgent: string;
  allow?: string[];
  disallow?: string[];
  crawlDelay?: number;
  // Lines written as they are, after the ones above.
  lines?: string[];
}

// robots.customRules in gtm.config.js is a list of robots.txt lines. Lines
// before the first User-agent line belong to the group for every crawler; a
// User-agent line starts a group of its own.
export function parseCustomRules(customRules: unknown): { forAll: string[]; groups: RobotRule[] } {
  const forAll: string[] = [];
  const groups: RobotRule[] = [];
  if (!Array.isArray(customRules)) return { forAll, groups };
  let current: RobotRule | null = null;
  for (const item of customRules) {
    // A rule object, as the generator's own API takes them.
    if (item && typeof item === 'object' && typeof (item as RobotRule).userAgent === 'string') {
      groups.push(item as RobotRule);
      current = null;
      continue;
    }
    if (typeof item !== 'string') continue;
    for (const raw of item.split(/\r?\n/)) {
      const line = raw.trim();
      if (!line) continue;
      const agent = line.match(/^user-agent\s*:\s*(.+)$/i);
      if (agent) {
        current = { userAgent: agent[1].trim(), lines: [] };
        groups.push(current);
      } else if (current) {
        current.lines!.push(line);
      } else {
        forAll.push(line);
      }
    }
  }
  return { forAll, groups };
}

export interface AIBotConfig {
  allowAIBots: boolean;
  specificBots: {
    googleBot: boolean;
    bingBot: boolean;
    gptBot: boolean;
    claudeBot: boolean;
    baiduBot: boolean;
    yandexBot: boolean;
    facebookBot: boolean;
    twitterBot: boolean;
  };
  customRules: string[];
}

export class RobotsGenerator {
  private config: GTMConfig;
  
  constructor(config: GTMConfig) {
    this.config = config;
  }

  // Generate robots.txt based on configuration
  generate(options: {
    outputPath?: string;
    aiBotsConfig?: AIBotConfig;
    customRules?: RobotRule[];
    // Kept so existing callers compile. It used to add groups for user agents
    // that are not crawlers, and now does nothing.
    includeAnalytics?: boolean;
  } = {}): string {
    const rules: RobotRule[] = [];
    
    // Default rules for all bots
    const defaultRule: RobotRule = {
      userAgent: '*',
      allow: ['/'],
      disallow: [
        '/admin/',
        '/api/',
        '/private/',
        '/_next/',
        '/node_modules/',
        '/*.json$',
        '/temp/',
        '/tmp/'
      ],
      crawlDelay: 1
    };
    
    // AI Bot specific rules based on your website's approach
    const aiBotsConfig = options.aiBotsConfig || {
      allowAIBots: this.config.robots?.allowAIBots ?? true,
      specificBots: {
        googleBot: true,
        bingBot: true,
        gptBot: true,
        claudeBot: true,
        baiduBot: false,
        yandexBot: false,
        facebookBot: true,
        twitterBot: true
      },
      customRules: this.config.robots?.customRules || []
    };

    // One group per AI crawler, open or closed as the config says. Private
    // paths stay closed either way.
    for (const userAgent of AI_CRAWLERS) {
      rules.push(
        aiBotsConfig.allowAIBots
          ? { userAgent, allow: ['/'], disallow: PRIVATE_PATHS }
          : { userAgent, disallow: ['/'] }
      );
    }
    // Search and social crawlers. They are not AI crawlers, so allowAIBots
    // does not decide whether they get a group.
    rules.push(...this.generateSearchBotRules(aiBotsConfig));

    // Add default rule for remaining bots
    rules.push(defaultRule);

    // robots.customRules from the config. A custom group for a crawler that
    // already has a group replaces it, so no crawler is listed twice.
    const custom = parseCustomRules(this.config.robots?.customRules);
    if (custom.forAll.length > 0) {
      const everyCrawler = custom.groups.find(group => group.userAgent === '*') ?? defaultRule;
      everyCrawler.lines = [...custom.forAll, ...(everyCrawler.lines ?? [])];
    }
    if (custom.groups.length > 0) {
      const named = new Set(custom.groups.map(group => group.userAgent.toLowerCase()));
      const kept = rules.filter(rule => !named.has(rule.userAgent.toLowerCase()));
      rules.length = 0;
      rules.push(...kept, ...custom.groups);
    }
    
    // Add custom rules
    if (options.customRules) {
      rules.push(...options.customRules);
    }

    // Generate the robots.txt content
    let robotsContent = this.generateRobotsContent(rules);
    
    // Add sitemap reference
    if (this.config.robots?.sitemapUrl) {
      robotsContent += `\n\nSitemap: ${this.config.robots.sitemapUrl}`;
    } else {
      robotsContent += `\n\nSitemap: ${this.config.seo.siteUrl}/sitemap.xml`;
    }
    
    
    // Write to file if path provided
    if (options.outputPath) {
      const filePath = join(options.outputPath, 'robots.txt');
      writeFileSync(filePath, robotsContent, 'utf8');
      console.log(`robots.txt generated at: ${filePath}`);
    }
    
    return robotsContent;
  }

  // Groups for the search engines and the social link previewers
  private generateSearchBotRules(config: AIBotConfig): RobotRule[] {
    const rules: RobotRule[] = [];
    
    // Google bots (always important for SEO)
    if (config.specificBots.googleBot) {
      rules.push({
        userAgent: 'Googlebot',
        allow: ['/'],
        disallow: ['/admin/', '/api/', '/private/', '/_next/'],
        crawlDelay: 1
      });
      rules.push({
        userAgent: 'Googlebot-Image',
        allow: ['/images/', '/uploads/', '/assets/'],
        crawlDelay: 1
      });
    }
    
    // Bing bot
    if (config.specificBots.bingBot) {
      rules.push({
        userAgent: 'bingbot',
        allow: ['/'],
        disallow: ['/admin/', '/api/', '/private/'],
        crawlDelay: 2
      });
    }
    
    // Social media bots
    if (config.specificBots.facebookBot) {
      rules.push({
        userAgent: 'facebookexternalhit',
        allow: ['/'],
        crawlDelay: 1
      });
    }
    
    if (config.specificBots.twitterBot) {
      rules.push({
        userAgent: 'Twitterbot',
        allow: ['/'],
        crawlDelay: 1
      });
    }
    
    return rules;
  }

  // Generate robots.txt content from rules
  private generateRobotsContent(rules: RobotRule[]): string {
    let content = '# robots.txt generated by GTM Toolkit\n';
    content += `# Generated on: ${new Date().toISOString()}\n`;
    content += `# Site: ${this.config.seo.siteUrl}\n\n`;
    
    rules.forEach(rule => {
      content += `User-agent: ${rule.userAgent}\n`;
      
      if (rule.allow) {
        rule.allow.forEach(path => {
          content += `Allow: ${path}\n`;
        });
      }
      
      if (rule.disallow) {
        rule.disallow.forEach(path => {
          content += `Disallow: ${path}\n`;
        });
      }
      
      if (rule.crawlDelay) {
        content += `Crawl-delay: ${rule.crawlDelay}\n`;
      }

      if (rule.lines) {
        rule.lines.forEach(line => {
          content += `${line}\n`;
        });
      }
      
      content += '\n';
    });
    
    return content;
  }


  // Validate robots.txt syntax
  validateRobotsTxt(content: string): { isValid: boolean; errors: string[]; warnings: string[]; } {
    const errors: string[] = [];
    const warnings: string[] = [];
    const lines = content.split('\n');
    
    let hasUserAgent = false;
    let hasSitemap = false;
    
    lines.forEach((line, index) => {
      const trimmedLine = line.trim();
      
      // Skip comments and empty lines
      if (trimmedLine.startsWith('#') || trimmedLine === '') {
        return;
      }
      
      // Check for valid directives
      const directive = trimmedLine.split(':')[0].toLowerCase();
      const value = trimmedLine.split(':').slice(1).join(':').trim();
      
      switch (directive) {
        case 'user-agent':
          if (!value) {
            errors.push(`Line ${index + 1}: User-agent missing value`);
          }
          hasUserAgent = true;
          break;
          
        case 'disallow':
        case 'allow':
          if (!hasUserAgent) {
            errors.push(`Line ${index + 1}: ${directive} directive without preceding User-agent`);
          }
          if (!value.startsWith('/') && value !== '') {
            warnings.push(`Line ${index + 1}: ${directive} path should start with /`);
          }
          break;
          
        case 'crawl-delay':
          if (!hasUserAgent) {
            errors.push(`Line ${index + 1}: Crawl-delay without preceding User-agent`);
          }
          if (isNaN(Number(value)) || Number(value) < 0) {
            errors.push(`Line ${index + 1}: Invalid crawl-delay value: ${value}`);
          }
          break;
          
        case 'sitemap':
          if (!value.startsWith('http')) {
            errors.push(`Line ${index + 1}: Sitemap URL must be absolute`);
          }
          hasSitemap = true;
          break;
          
        default:
          warnings.push(`Line ${index + 1}: Unknown directive: ${directive}`);
      }
    });
    
    if (!hasUserAgent) {
      errors.push('No User-agent directive found');
    }
    
    if (!hasSitemap) {
      warnings.push('No Sitemap directive found');
    }
    
    return {
      isValid: errors.length === 0,
      errors,
      warnings
    };
  }

  // Generate framework-specific robots.txt
  generateForFramework(framework: string): string {
    const frameworkRules: Record<string, RobotRule[]> = {
      nextjs: [
        {
          userAgent: '*',
          disallow: ['/_next/', '/api/', '*.json'],
          allow: ['/api/og/*'] // Allow OG image generation
        }
      ],
      nuxt: [
        {
          userAgent: '*',
          disallow: ['/_nuxt/', '/api/', '.nuxt/'],
          allow: ['/']
        }
      ],
      astro: [
        {
          userAgent: '*',
          disallow: ['/dist/', '/node_modules/'],
          allow: ['/']
        }
      ]
    };
    
    const customRules = frameworkRules[framework] || [];
    return this.generate({ customRules });
  }

  // Test robots.txt against user agent
  testRobotsTxt(robotsContent: string, userAgent: string, path: string): {
    allowed: boolean;
    matchingRule?: string;
    crawlDelay?: number;
  } {
    const lines = robotsContent.split('\n');
    let isMatchingAgent = false;
    let crawlDelay: number | undefined;
    
    for (const line of lines) {
      const trimmedLine = line.trim();
      if (trimmedLine.startsWith('#') || trimmedLine === '') continue;
      
      const [directive, ...valueParts] = trimmedLine.split(':');
      const value = valueParts.join(':').trim();
      
      switch (directive.toLowerCase()) {
        case 'user-agent':
          isMatchingAgent = value === '*' || value === userAgent;
          break;
          
        case 'disallow':
          if (isMatchingAgent && path.startsWith(value)) {
            return {
              allowed: false,
              matchingRule: `Disallow: ${value}`,
              crawlDelay
            };
          }
          break;
          
        case 'allow':
          if (isMatchingAgent && path.startsWith(value)) {
            return {
              allowed: true,
              matchingRule: `Allow: ${value}`,
              crawlDelay
            };
          }
          break;
          
        case 'crawl-delay':
          if (isMatchingAgent) {
            crawlDelay = Number(value);
          }
          break;
      }
    }
    
    // Default to allowed if no matching disallow rule
    return {
      allowed: true,
      crawlDelay
    };
  }
}

// Utility functions for robots.txt
export const robotsUtils = {
  // Common AI bots list
  AI_BOTS: [
    'GPTBot',
    'ChatGPT-User', 
    'CCBot',
    'anthropic-ai',
    'Claude-Web',
    'Google-Extended',
    'PerplexityBot',
    'YouBot',
    'Applebot-Extended'
  ],
  
  // Generate AI-friendly rules
  generateAIFriendlyRules(): RobotRule[] {
    return robotsUtils.AI_BOTS.map(bot => ({
      userAgent: bot,
      allow: ['/blog/', '/docs/', '/content/'],
      disallow: ['/admin/', '/api/', '/private/'],
      crawlDelay: 10
    }));
  },
  
  // Block all AI bots
  blockAllAIBots(): RobotRule[] {
    return robotsUtils.AI_BOTS.map(bot => ({
      userAgent: bot,
      disallow: ['/']
    }));
  },
  
  // SEO-friendly default rules
  seoFriendlyRules(): RobotRule[] {
    return [
      {
        userAgent: 'Googlebot',
        allow: ['/'],
        disallow: ['/admin/', '/private/'],
        crawlDelay: 1
      },
      {
        userAgent: 'bingbot',
        allow: ['/'],
        disallow: ['/admin/', '/private/'],
        crawlDelay: 2
      }
    ];
  }
};

export type RobotsConfig = Parameters<RobotsGenerator['generate']>[0];

export const generateRobots = (config: GTMConfig, options: RobotsConfig = {}): string => {
  const generator = new RobotsGenerator(config);
  return generator.generate(options);
};
