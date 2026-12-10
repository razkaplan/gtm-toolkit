// llms.txt: a plain index of the site for AI assistants, which read a page
// like this before deciding what to cite. One line per piece of content, with
// its address and summary, and the call to action if the project has one.
import { existsSync, readdirSync, readFileSync } from 'fs';
import { join } from 'path';
import matter from 'gray-matter';
import { GTMConfig } from '../types';
import { CONTENT_SECTIONS, contentAddress } from '../utils/address';

const oneLine = (value: unknown): string => String(value ?? '').replace(/\s+/g, ' ').trim();

const isoDate = (value: unknown): string =>
  value instanceof Date && !Number.isNaN(value.getTime()) ? value.toISOString().slice(0, 10) : oneLine(value);

export function buildLlmsTxt(config: GTMConfig, contentPath: string = 'content'): string {
  const siteUrl = config.seo.siteUrl.replace(/\/+$/, '');
  const lines: string[] = [`# ${config.seo.siteName}`, '', `> ${oneLine(config.seo.defaultDescription)}`, ''];

  for (const section of CONTENT_SECTIONS) {
    const dir = join(contentPath, section.folder);
    if (!existsSync(dir)) continue;
    const items = readdirSync(dir)
      .filter(file => file.endsWith('.md') || file.endsWith('.mdx'))
      .map(file => {
        const { data } = matter(readFileSync(join(dir, file), 'utf8'));
        return {
          title: oneLine(data.title) || file,
          url: `${siteUrl}${section.prefix}${contentAddress(file, data)}`,
          summary: oneLine(data.summary ?? data.description),
          date: isoDate(data.date)
        };
      })
      // Newest first; undated items keep their file order at the end.
      .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
    if (items.length === 0) continue;
    lines.push(`## ${section.heading}`, '');
    for (const item of items) {
      const note = [item.date, item.summary].filter(Boolean).join('. ');
      lines.push(`- [${item.title}](${item.url})${note ? `: ${note}` : ''}`);
    }
    lines.push('');
  }

  if (config.funnel?.ctaUrl) {
    lines.push('## Next step', '', `- [${oneLine(config.funnel.ctaText) || 'Get in touch'}](${config.funnel.ctaUrl})`, '');
  }
  return lines.join('\n');
}
