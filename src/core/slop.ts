// The slop check: patterns that make writing read as machine-made.
//
// It names patterns; it does not guess who wrote the text. A named pattern
// with a line number is evidence a writer can check, and a detector's
// percentage is not.
//
// The word lists and most patterns are adapted from Peter Yang's no-ai-slop
// skill (https://github.com/petergyang/no-ai-slop, MIT; see
// THIRD_PARTY_NOTICES.md). The patterns marked "catalog" come from the
// categories in Wikipedia's "Signs of AI writing" advice page as it stood in
// late 2026: text written to the person who asked, placeholders left in,
// chatbot tracking links, claims that a subject shaped a wider conversation.
//
// Two severities. "hard" needs no judgment: cut it. "review" depends on the
// sentence: a writer or an editing agent decides, and may keep it.

export type SlopSeverity = 'hard' | 'review';

export interface SlopFinding {
  line: number;
  pattern: string;
  severity: SlopSeverity;
  match: string;
  fix: string;
}

export interface SlopOptions {
  // "none": every em dash is a hard finding. "sparing" (default): up to two
  // in a piece of 150 words or more are left for review; more are hard.
  emDashes?: 'none' | 'sparing';
}

export const BANNED_WORDS = [
  'delve', 'foster', 'leverage', 'utilize', 'facilitate', 'empower', 'streamline', 'robust', 'cutting-edge',
  'paradigm shift', 'game changer', 'game-changer', 'this is huge', 'this changes everything', 'tapestry', 'realm',
  'beacon', 'multifaceted', 'meticulous', 'intricate', 'paramount', 'transformative', 'elevate', 'embark',
  'supercharge', 'harness', 'ever-evolving', 'ever-changing', 'seamless', 'seamlessly', 'revolutionary',
  'groundbreaking', 'unlock the power', 'unlock the potential', 'evolving landscape', 'indelible mark'
];

export const EMPTY_PHRASES = [
  "it's worth noting", 'it is worth noting', "it's important to note", 'it is important to note',
  'at the end of the day', 'when it comes to', 'at its core', "in today's world", "in today's fast-paced",
  'in the age of', 'in the world of', 'the reality is', 'the truth is', 'in terms of', 'with regard to',
  'in order to', 'going forward', 'in this article', "let's dive in", 'dive deep into', 'navigate the complexities'
];

export const EMPTY_ADVERBS = [
  'just', 'literally', 'honestly', 'simply', 'actually', 'truly', 'fundamentally', 'importantly', 'crucially',
  'inherently', 'inevitably'
];

// Technical uses that share a word with the banned list and are not slop.
const EXCEPTIONS: Record<string, RegExp> = {
  harness: /\b(?:eval|evals|test|testing|agent|training)\s+harness\b/i,
  realm: /\brealm\b(?=\s*(?:name|id|configuration|=|:))/i,
  elevate: /\belevated?\s+(?:privileges|permissions|access)\b/i,
  robust: /\brobust(?:ness)?\s+(?:to|against|statistics|regression|estimator)\b/i
};

interface Pattern {
  name: string;
  regex: RegExp;
  severity: SlopSeverity;
  fix: string;
  // Matched against the line as written, link addresses included.
  raw?: boolean;
}

const PATTERNS: Pattern[] = [
  { name: 'binary contrast', severity: 'hard', fix: 'state the second half directly and drop the negation',
    regex: /\b(?:it'?s|it is|this is|that'?s|that is|they'?re|they are)\s+not\s+(?:just\s+)?[^.;!?]{2,45}[,.]\s*(?:it'?s|it is|but|they'?re|they are)\b/gi },
  { name: 'binary contrast', severity: 'hard', fix: 'say what it is, without the setup',
    regex: /\bthe\s+(?:question|problem|issue|point)\s+is\s?n'?t\b/gi },
  { name: 'binary contrast', severity: 'hard', fix: 'state the point once, plainly',
    regex: /\bis\s?n'?t\s+coming\.\s+it'?s\s+(?:already\s+)?here\b/gi },
  { name: 'negative listing', severity: 'hard', fix: 'say what it is',
    regex: /\bnot\s+an?\s+[^.;!?]{1,30}\.\s+not\s+an?\s+/gi },
  { name: 'throat-clearing opener', severity: 'hard', fix: 'cut it and state the point',
    regex: /\b(?:here(?:'?s| is) the thing|here(?:'?s| is) what i mean|let me be clear|i(?:'?ll| will) be honest|the uncomfortable truth is|let(?:'?s| us) be honest|let(?:'?s| us) unpack)\b/gi },
  { name: 'faux-insight setup', severity: 'hard', fix: 'cut the setup and let the claim stand alone',
    regex: /\b(?:what (?:most|so many) people get wrong|here(?:'?s| is) what nobody tells you|what nobody tells you|the part (?:everyone|most people) miss(?:es)?|this is the part most people skip|nobody talks about)\b/gi },
  { name: 'superficial analysis', severity: 'hard', fix: 'replace with the concrete consequence for the reader',
    regex: /,\s+(?:highlighting|underscoring|reflecting|showcasing|demonstrating|signaling|signalling|emphasizing|symbolizing)\b/gi },
  { name: 'importance puffery', severity: 'hard', fix: 'state the fact and let the reader judge whether it matters',
    regex: /\b(?:stands as a testament|is a testament to|marks a pivotal moment|represents a (?:significant|major) shift|plays a (?:vital|crucial|key|pivotal) role|solidifies its position|underscores its (?:significance|importance)|a key turning point|setting the stage for)\b/gi },
  { name: 'weasel attribution', severity: 'hard', fix: 'name the source or cut the claim',
    regex: /\b(?:experts agree|industry reports suggest|many argue|widely regarded as|studies show|research shows|it is widely believed)\b/gi },
  { name: 'rhetorical setup', severity: 'hard', fix: 'drop it and make the point',
    regex: /\b(?:what if i told you|think about it:|plot twist:|sound familiar\?|here'?s the kicker)/gi },
  { name: 'self-answered question', severity: 'hard', fix: 'say it as one plain sentence',
    regex: /\bthe (?:result|catch|problem|answer|kicker|best part|twist|upshot|reason|difference)\?\s+\S/gi },
  { name: 'interpretive metadiscourse', severity: 'hard', fix: 'delete the aside, or replace it with the fact that makes the point',
    regex: /\b(?:that last (?:part|point) matters|the key (?:point|takeaway) (?:here )?is|as you can see|this distinction matters|let that sink in|worth sitting with)\b/gi },
  { name: 'summary-recap ending', severity: 'hard', fix: 'end on the last concrete point, takeaway or next action',
    regex: /^\s*(?:[-*]\s+)?(?:in conclusion|ultimately,|overall,|to sum up|to wrap up|in summary)\b/gi },
  { name: 'dramatic fragmentation', severity: 'hard', fix: 'use a complete sentence',
    regex: /\bthat'?s it\.\s+that'?s (?:the whole|it)\b/gi },
  { name: 'emoji heading', severity: 'hard', fix: 'remove the emoji from the heading',
    regex: /^#{1,6}\s+.*[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}]/gu },
  // catalog: text written to the person who asked for the draft
  { name: 'assistant residue', severity: 'hard', fix: 'delete it: it was written to whoever asked for the draft, not to the reader',
    regex: /\b(?:i hope this helps|let me know if you(?:'d| would) like|would you like me to|as an ai (?:language )?model|as of my (?:last|latest) (?:update|training|knowledge)|here(?:'s| is) (?:a|an|the|your) (?:revised|updated|polished|rewritten|improved) (?:version|draft))\b|^\s*(?:certainly|absolutely|great question)!/gi },
  // catalog: a template slot nobody filled in
  { name: 'placeholder left in', severity: 'hard', fix: 'fill it in or remove it',
    regex: /\[(?:your\b|insert\b|add your\b|placeholder\b|citation needed|(?:company|client|product|author|first|last) name\b|(?:link|url|date|source) here\b)[^\]\n]{0,30}\](?!\()/gi },
  // catalog: a link copied out of a chatbot keeps its tracking tag
  { name: 'chatbot tracking link', severity: 'hard', fix: 'remove the utm_source tag, and open the link to check it says what the sentence claims', raw: true,
    regex: /utm_source=(?:chatgpt\.com|openai|claude\.ai|perplexity|copilot|gemini)/gi },
  // catalog: the subject "shaped the conversation"
  { name: 'shaped-the-conversation claim', severity: 'hard', fix: 'say who said what, with a source, or cut it',
    regex: /\b(?:has|have)\s+(?:shaped|sparked|fueled|prompted|generated)\s+(?:broader\s+|wider\s+|ongoing\s+|emerging\s+)?(?:conversations?|discussions?|debates?|reflection)\b/gi },
  { name: 'outline conclusion', severity: 'hard', fix: 'cut the stock closing, or replace it with one specific next step',
    regex: /^\s*(?:despite (?:these|its|the) challenges|looking ahead,|as [^.,]{3,40} continues to evolve)\b/gi },
  { name: 'fake-strong verb', severity: 'review', fix: 'prefer "is" or "has", and say what it does',
    regex: /\b(?:serves|stands|acts|functions) as (?:an?|the)\b/gi },
  { name: 'not only, but also', severity: 'review', fix: 'if both halves matter, say them in order; if one does, say that one',
    regex: /\bnot only\b[^.;!?]{2,80}\bbut(?: also)?\b/gi },
  { name: 'colon reveal', severity: 'review', fix: 'if this is drama, rewrite as a plain sentence; labels and lists are fine',
    regex: /^[A-Z][^.!?:\n]{8,60}:\s+[a-z]/g },
  { name: 'weak verb phrase', severity: 'review', fix: 'use the direct verb: decided, can, analyze, review',
    regex: /\b(?:made a decision|has the ability to|provides the capability|conduct an analysis|perform a review)\b/gi },
  { name: 'decorative bold', severity: 'review', fix: 'bold in the middle of a sentence is usually noise; keep it for labels',
    regex: /(?<=[a-z,] )\*\*[^*\n]{1,40}\*\*(?= [a-z])/g },
  { name: 'stock section heading', severity: 'review', fix: 'name the section for what it says',
    regex: /^#{1,6}\s+(?:conclusion|final thoughts|key takeaways|wrapping up|challenges and future (?:prospects|outlook)|the bottom line)\s*$/gi }
];

const escapeRegExp = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const wordPattern = (phrase: string): RegExp => new RegExp(`(?<![\\w-])${escapeRegExp(phrase)}(?![\\w-])`, 'gi');

// The writer's own words on the line: no code, no link addresses, and nothing
// that is someone else's wording. Link text is usually the title of the thing
// linked to, and words inside double quotation marks are a quotation. A
// banned word in either was not the writer's choice.
const blank = (match: string): string => ' '.repeat(match.length);
const visible = (line: string): string =>
  line
    .replace(/`[^`\n]*`/g, blank)
    .replace(/\[[^\]\n]*\]\([^)\n]*\)/g, blank)
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/"[^"\n]{1,300}"/g, blank);

// Frontmatter lines whose words a reader sees.
const READ_KEYS = /^(title|summary|description|excerpt)\s*:/i;

export function findSlop(text: string, options: SlopOptions = {}): SlopFinding[] {
  const findings: SlopFinding[] = [];
  const lines = text.split(/\r?\n/);
  const add = (line: number, pattern: string, severity: SlopSeverity, match: string, fix: string) =>
    findings.push({ line, pattern, severity, match: match.trim().replace(/\s+/g, ' ').slice(0, 90), fix });

  let inCode = false;
  let inFrontmatter = lines[0]?.trim() === '---';
  const dashes: number[] = [];
  let words = 0;

  lines.forEach((original, index) => {
    const lineNo = index + 1;
    if (inFrontmatter) {
      if (index > 0 && original.trim() === '---') {
        inFrontmatter = false;
        return;
      }
      if (index === 0 || !READ_KEYS.test(original)) return;
    }
    if (/^\s*(```|~~~)/.test(original)) {
      inCode = !inCode;
      return;
    }
    // Code is not prose, and a quotation is someone else's writing.
    if (inCode || /^\s*>/.test(original)) return;

    // A frontmatter value is the writer's text even when YAML wraps it in quotes.
    const value = inFrontmatter ? original.replace(READ_KEYS, blank).replace(/^(\s*)(["'])(.*)\2(\s*)$/, '$1 $3 $4') : original;
    const line = visible(value);
    words += line.split(/\s+/).filter(Boolean).length;

    for (const word of BANNED_WORDS) {
      if (EXCEPTIONS[word]?.test(line)) continue;
      for (const m of line.matchAll(wordPattern(word))) add(lineNo, 'banned word', 'hard', m[0], `cut or replace "${word}"`);
    }
    for (const phrase of EMPTY_PHRASES) {
      for (const m of line.matchAll(new RegExp(escapeRegExp(phrase), 'gi'))) add(lineNo, 'empty phrase', 'hard', m[0], 'cut it; it delays the point');
    }
    for (const adverb of EMPTY_ADVERBS) {
      for (const m of line.matchAll(new RegExp(`\\b${adverb}\\b`, 'gi'))) {
        add(lineNo, 'often-empty adverb', 'review', m[0], `cut "${adverb}" unless it carries emphasis or the writer's rhythm`);
      }
    }
    for (const pattern of PATTERNS) {
      for (const m of (pattern.raw ? original : line).matchAll(pattern.regex)) add(lineNo, pattern.name, pattern.severity, m[0], pattern.fix);
    }
    for (const _ of line.matchAll(/—/g)) dashes.push(lineNo);
  });

  const strict = options.emDashes === 'none';
  const tooMany = dashes.length > 2 || words < 150;
  for (const lineNo of dashes) {
    add(lineNo, 'em dash', strict || tooMany ? 'hard' : 'review', '—',
      strict ? 'this project uses no em dashes: use a comma, a colon, a period or parentheses' : 'use a comma, a colon, a period or parentheses unless the dash clearly reads better');
  }

  return findings.sort((a, b) => a.line - b.line);
}
