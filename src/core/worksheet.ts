// The worksheet: the fixes that need words.
//
// Some problems cannot be fixed by a tool: a title that is too short needs a
// better title. The worksheet lists each of those with the text as it is now
// and an empty answer. A person or a coding agent writes the answers, and
// `fix --apply` puts them into the posts. The writer writes only the words;
// the tool finds the place, makes the edit, and checks the answer against the
// same rule that raised the problem.
import matter from 'gray-matter';
import { lintContent, type ProjectLintOptions } from './seo-rules';

export const WORKSHEET_FILE = 'gtm-fixes.json';

export interface WorksheetEntry {
  file: string;
  rule: string;
  // What to write.
  needs: string;
  // The text the answer replaces. Empty when the answer is added to the post.
  current: string;
  // The answer. null until it is written.
  replacement: string | null;
  // Why the last answer was not written.
  refused?: string;
}

export interface Worksheet {
  how: string;
  fixes: WorksheetEntry[];
}

// Frontmatter fields a rule is about.
const FIELD_OF: Record<string, string> = {
  'SEO-001': 'title',
  'SEO-002': 'date',
  'SEO-003': 'category',
  'SEO-004': 'summary'
};

const NEEDS: Record<string, string> = {
  'SEO-013': 'a sentence with a link to another page of this site, such as [the pricing page](/pricing); it is added as the last paragraph',
  'SEO-020': 'alt text for this image: the words only',
  'SEO-031': 'real text for this sentence, or "" to remove it'
};

const PLACEHOLDER = /\[[^\]]+\]\(#\)|\[[^\]]+\]\(\/todo\)|example\.com|lorem\s+ipsum|\btbd\b|\bfixme\b|\btodo\b(?!:)/i;
const FRONTMATTER = /^---\r?\n[\s\S]*?\r?\n---\r?\n?/;

const bodyOf = (content: string): string => content.replace(FRONTMATTER, '');

const sentences = (text: string): string[] =>
  text
    .split('\n')
    .flatMap(line => line.split(/(?<=[.!?])\s+/))
    .map(s => s.trim())
    .filter(Boolean);

// The entries for one file: one for each failing rule that needs words.
export function worksheetEntries(content: string, file: string, lintOptions: ProjectLintOptions = {}): WorksheetEntry[] {
  const failing = lintContent(content, { filePath: file, ...lintOptions }).filter(result => !result.passed);
  const { data } = matter(content);
  const body = bodyOf(content);
  const entries: WorksheetEntry[] = [];
  const add = (rule: string, needs: string, current: string) => entries.push({ file, rule, needs, current, replacement: null });

  for (const result of failing) {
    const field = FIELD_OF[result.rule];
    if (field) {
      const value = data[field];
      const current = value instanceof Date ? value.toISOString().slice(0, 10) : String(value ?? '');
      add(result.rule, `${field}. ${result.message}`, current);
    } else if (result.rule === 'SEO-020') {
      for (const image of body.match(/!\[\s*\]\([^)]+\)/g) || []) add(result.rule, NEEDS[result.rule], image);
    } else if (result.rule === 'SEO-031') {
      for (const sentence of new Set(sentences(body).filter(s => PLACEHOLDER.test(s)))) add(result.rule, NEEDS[result.rule], sentence);
    } else if (result.rule === 'SEO-013') {
      add(result.rule, NEEDS[result.rule], '');
    } else if (result.rule === 'GTM-001' && lintOptions.ctaUrl) {
      add(result.rule, `a sentence that links to ${lintOptions.ctaUrl}; it is added as the last paragraph`, '');
    }
  }
  return entries;
}

function setField(content: string, field: string, value: string): string | null {
  const match = content.match(FRONTMATTER);
  if (!match) return null;
  const lines = match[0].replace(/\r?\n---\r?\n?$/, '').split(/\r?\n/).slice(1);
  // A date stays bare so it is read as a date; text is quoted.
  const line = field === 'date' ? `date: ${value}` : `${field}: ${JSON.stringify(value)}`;
  const index = lines.findIndex(l => new RegExp(`^${field}\\s*:`).test(l));
  if (index === -1) {
    lines.push(line);
  } else {
    // A value written over several indented lines goes with its key.
    let end = index + 1;
    while (end < lines.length && /^\s+\S/.test(lines[end])) end++;
    lines.splice(index, end - index, line);
  }
  return `---\n${lines.join('\n')}\n---\n${content.slice(match[0].length)}`;
}

const appendParagraph = (content: string, paragraph: string): string => `${content.trimEnd()}\n\n${paragraph.trim()}\n`;

// The file with one answer written in, or the reason it was not.
export function applyEntry(content: string, entry: WorksheetEntry, lintOptions: ProjectLintOptions = {}): { content: string } | { refused: string } {
  const answer = entry.replacement ?? '';
  const stillFails = (updated: string) => lintContent(updated, { filePath: entry.file, ...lintOptions }).find(r => r.rule === entry.rule && !r.passed);
  const field = FIELD_OF[entry.rule];

  if (field) {
    if (!answer.trim()) return { refused: 'the answer is empty' };
    const updated = setField(content, field, answer.trim());
    if (!updated) return { refused: 'the file has no frontmatter' };
    const failure = stillFails(updated);
    return failure ? { refused: failure.message } : { content: updated };
  }

  if (entry.rule === 'SEO-020') {
    const alt = answer.replace(/[[\]]/g, '').trim();
    if (!alt) return { refused: 'the alt text is empty' };
    if (!content.includes(entry.current)) return { refused: 'the image is no longer in the file' };
    return { content: content.replace(entry.current, entry.current.replace(/^!\[[^\]]*\]/, `![${alt}]`)) };
  }

  if (entry.rule === 'SEO-031') {
    if (!content.includes(entry.current)) return { refused: 'the sentence is no longer in the file' };
    if (PLACEHOLDER.test(answer)) return { refused: 'the answer is still placeholder text' };
    if (answer.trim()) return { content: content.replace(entry.current, answer.trim()) };
    // Removing a sentence takes one of the spaces around it too.
    const updated = content.includes(`${entry.current} `) ? content.replace(`${entry.current} `, '') : content.replace(new RegExp(` ?${entry.current.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`), '');
    return { content: updated };
  }

  if (entry.rule === 'SEO-013' || entry.rule === 'GTM-001') {
    if (!answer.trim()) return { refused: 'the answer is empty' };
    const updated = appendParagraph(content, answer);
    const failure = stillFails(updated);
    return failure ? { refused: failure.message } : { content: updated };
  }

  return { refused: `${entry.rule} is not a worksheet rule` };
}

export const worksheetHow = (file: string): string => `Write each "replacement", then run: gtm-toolkit fix --apply ${file}`;

// One entry per line: readable, and no more tokens than it needs.
export function serializeWorksheet(sheet: Worksheet): string {
  const rows = sheet.fixes.map(entry => JSON.stringify(entry));
  return `{\n"how": ${JSON.stringify(sheet.how)},\n"fixes": [${rows.length ? `\n${rows.join(',\n')}\n` : ''}]\n}\n`;
}
