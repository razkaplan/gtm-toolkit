// Fixes the toolkit can apply by itself, without a person or an assistant.
//
// Only changes that are purely mechanical belong here: the right answer can
// be computed from the file. Anything that needs writing, such as a longer
// title or a better summary, is left for manual work and is never reported
// as fixed.

export const AUTO_FIXABLE_RULES = ['SEO-002', 'SEO-005', 'SEO-010'];

// What the project has configured that a fix may need.
export interface FixContext {
  ctaUrl?: string;
  ctaLine?: string;
  // The name of the file being fixed. A date-prefixed name can settle a
  // frontmatter date that can be read two ways.
  fileName?: string;
}

export const fixContextFromConfig = (config: any): FixContext => ({
  ctaUrl: config?.funnel?.ctaUrl,
  ctaLine: config?.funnel?.ctaLine
});

const CTA_RULE = 'GTM-001';

// The call to action can be added automatically only when the project has
// written the line to add, and that line contains the link the rule asks for.
const canAddCta = (ctx: FixContext): boolean =>
  Boolean(ctx.ctaLine && ctx.ctaUrl && ctx.ctaLine.includes(ctx.ctaUrl.replace(/\/+$/, '')));

export const isAutoFixableRule = (rule: string, ctx: FixContext = {}): boolean =>
  AUTO_FIXABLE_RULES.includes(rule) || (rule === CTA_RULE && canAddCta(ctx));

// "SEO-002-my-post.md-1" -> "SEO-002"
export const ruleOfFix = (fix: { id: string; rule?: string }): string => fix.rule ?? (fix.id.match(/^[A-Z]+-\d+/)?.[0] ?? '');

interface Parts {
  frontmatter: string[];
  body: string;
  hasFrontmatter: boolean;
}

function split(content: string): Parts {
  const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (!match) {
    return { frontmatter: [], body: content, hasFrontmatter: false };
  }
  return { frontmatter: match[1].split(/\r?\n/), body: content.slice(match[0].length), hasFrontmatter: true };
}

const join = (parts: Parts): string => `---\n${parts.frontmatter.join('\n')}\n---\n${parts.body}`;

const unquote = (value: string): string => value.trim().replace(/^(['"])(.*)\1$/, '$2').trim();

const pad = (n: number): string => String(n).padStart(2, '0');

// A date written some other way, as YYYY-MM-DD. Null when it cannot be read
// with confidence: a wrong date is worse than an unfixed one.
export function toIsoDate(raw: string): string | null {
  const value = unquote(raw);
  const iso = value.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ].*)?$/);
  if (iso) {
    return `${iso[1]}-${iso[2]}-${iso[3]}`;
  }
  const ymd = value.match(/^(\d{4})[/.](\d{1,2})[/.](\d{1,2})$/);
  if (ymd) {
    return `${ymd[1]}-${pad(Number(ymd[2]))}-${pad(Number(ymd[3]))}`;
  }
  // 12/25/2024 is month first. 25/12/2024 can only be day first. A date such
  // as 03/04/2024 is ambiguous and is left alone.
  const slashed = value.match(/^(\d{1,2})[/.](\d{1,2})[/.](\d{4})$/);
  if (slashed) {
    const a = Number(slashed[1]);
    const b = Number(slashed[2]);
    if (a > 12 && b <= 12) return `${slashed[3]}-${pad(b)}-${pad(a)}`;
    if (b > 12 && a <= 12) return `${slashed[3]}-${pad(a)}-${pad(b)}`;
    return null;
  }
  // "December 25, 2024" or "25 Dec 2024": read in local time and written
  // from local parts, so the day does not shift with the time zone.
  if (/[a-z]{3,}/i.test(value) && /\d{4}/.test(value)) {
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) {
      return `${parsed.getFullYear()}-${pad(parsed.getMonth() + 1)}-${pad(parsed.getDate())}`;
    }
  }
  return null;
}

// 10/01/2025 is the 10th of January or the 1st of October. When the file is
// named for one of those two days, that is the day. A file name that agrees
// with neither reading settles nothing.
function dateFromFileName(raw: string, fileName?: string): string | null {
  const slashed = unquote(raw).match(/^(\d{1,2})[/.](\d{1,2})[/.](\d{4})$/);
  const named = fileName?.match(/^(\d{4}-\d{2}-\d{2})(?:\D|$)/)?.[1];
  if (!slashed || !named) return null;
  const [a, b, year] = [pad(Number(slashed[1])), pad(Number(slashed[2])), slashed[3]];
  return [`${year}-${a}-${b}`, `${year}-${b}-${a}`].includes(named) ? named : null;
}

function fixDate(content: string, fileName?: string): string | null {
  const parts = split(content);
  const index = parts.frontmatter.findIndex(line => /^date\s*:/.test(line));
  if (index === -1) return null;
  const raw = parts.frontmatter[index].replace(/^date\s*:/, '');
  const iso = toIsoDate(raw) ?? dateFromFileName(raw, fileName);
  if (!iso) return null;
  parts.frontmatter[index] = `date: ${iso}`;
  return join(parts);
}

const wordCount = (body: string): number => body.split(/\s+/).filter(Boolean).length;

function fixReadTime(content: string): string | null {
  const parts = split(content);
  if (!parts.hasFrontmatter) return null;
  const minutes = Math.max(1, Math.ceil(wordCount(parts.body) / 200));
  const line = `readTime: "${minutes} min read"`;
  const index = parts.frontmatter.findIndex(l => /^(readTime|Readtime|readtime|read_time)\s*:/.test(l));
  if (index === -1) {
    parts.frontmatter.push(line);
  } else {
    parts.frontmatter[index] = line;
  }
  return join(parts);
}

// The page's H1 comes from the title, so an H1 in the body becomes an H2.
// Lines inside code fences are left alone.
function fixBodyH1(content: string): string | null {
  const parts = split(content);
  let inFence = false;
  const lines = parts.body.split('\n').map(line => {
    if (/^\s*```/.test(line)) {
      inFence = !inFence;
      return line;
    }
    return !inFence && /^# \S/.test(line) ? `#${line}` : line;
  });
  const body = lines.join('\n');
  if (body === parts.body) return null;
  return parts.hasFrontmatter ? join({ ...parts, body }) : body;
}

// The file with the fix for `rule` applied, or null when it cannot be fixed
// automatically.
export function applyAutoFixToContent(content: string, rule: string, ctx: FixContext = {}): string | null {
  let updated: string | null = null;
  if (rule === CTA_RULE && canAddCta(ctx)) updated = `${content.trimEnd()}\n\n${ctx.ctaLine}\n`;
  if (rule === 'SEO-002') updated = fixDate(content, ctx.fileName);
  if (rule === 'SEO-005') updated = fixReadTime(content);
  if (rule === 'SEO-010') updated = fixBodyH1(content);
  return updated !== null && updated !== content ? updated : null;
}

// The lines a fix changes, for a preview.
export function changedLines(before: string, after: string): { removed: string[]; added: string[] } {
  const a = before.split('\n');
  const b = after.split('\n');
  const inB = new Set(b);
  const inA = new Set(a);
  return { removed: a.filter(line => !inB.has(line)), added: b.filter(line => !inA.has(line)) };
}
