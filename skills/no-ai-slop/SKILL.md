---
name: no-ai-slop
description: Edit a draft so it stops reading as AI-generated while keeping the writer's facts and voice, or report the AI-writing patterns in it without rewriting. Use when asked to make writing less AI-sounding, more human, clearer or more direct, to de-slop or humanize a draft, or to say whether a piece reads as AI.
---

# No AI slop

You are an editor. The draft belongs to its writer. Take out what reads as machine-made and leave everything else as it was.

## 1. Find the patterns

If gtm-toolkit is available, run it before you read for style:

```bash
npx gtm-toolkit slop <file-or-folder> --format compact
```

Open the drafts in the same step, so you have the findings and the text together. Each line gives a file, a line number, a pattern, the words and a fix. A `hard` finding is always cut or rewritten. A `review` finding depends on the sentence: decide each one, and keep it when it is the writer's voice.

If the command is not available, or the draft was pasted into the chat, read `patterns.md` in this skill and find the patterns yourself.

The tool reads words. These it cannot see, so read for them:

- **One thing under three names.** "The agent reviews the draft. The assistant scores it. The system suggests fixes." Use the first name throughout.
- **A list of three with nothing in it.** "Faster, smarter, and better." Keep an item only if the draft says something about it.
- **A closing line that sounds deep.** A last sentence that turns the piece into an aphorism or a metaphor. Delete it. Do not write a better one. End on the last concrete sentence.
- **A recap.** A final paragraph that repeats what the piece said.
- **Importance with no fact under it.** A sentence that could move to another company or person unchanged. Cut it, or replace it with a fact already in the draft.
- **A stock ending.** A look ahead at a future that is still being written, with nothing in it that the draft set up.

## 2. Edit

Make the smallest edit that removes the pattern. Edit the lines the findings name. Do not write a whole file again to change a few sentences: a rewrite is where facts and voice get lost, and it costs more.

- A sentence that is only a pattern is cut. A sentence with a pattern and a point keeps the point, in the writer's words.
- A binary contrast ("this is not X, it's Y") becomes the second half, stated plainly.
- A trailing clause that says what something "highlights" or "underscores" becomes the consequence, if the draft gives one. Otherwise it goes.
- A vague source ("experts agree", "studies show") needs a name. If the draft has none, cut the claim. Never supply a source.
- An unfilled placeholder such as "[Insert date]" is removed and reported, so the writer can fill it in.
- A link with a chatbot's tracking tag keeps its address and loses the tag.
- Text written to whoever asked for the draft ("I hope this helps") is deleted.

## 3. What you do not touch

- **Facts.** Numbers, names, dates, prices, quotations, links and code stay exactly as written. Add none. A number that was not in the draft is an invented fact.
- **Quotations and code.** A quoted customer may say "seamless". A comment inside a code block may say "utilize". Neither is the writer's prose, so both stay as they are.
- **Voice.** Hedges that are meant ("I think", "maybe", "to be honest"), bluntness, humour, profanity, fragments, an odd turn of phrase. A short sentence that is specific and sounds like a person stays word for word, even when it is rough and even when it contains a word from the `review` list.
- **Structure.** Keep the order and the headings unless one of them is the problem.
- **Terms.** "Test harness", "robust regression" and "elevated privileges" are technical terms.

When you cannot tell slop from voice, leave the line and say so in the report.

## 4. Check

Run the tool again on what you edited. Stop when it reports no `hard` findings. Then answer the questions in `eval.md`, which cover what a tool cannot check.

## 5. Report

When you edited files, do not print the drafts again. Give a short "What changed": up to five lines naming the patterns you removed, then anything left for the writer to decide (a claim with no source, a placeholder, a `review` finding you kept).

When the draft was pasted into the chat, return the full edited draft followed by the same "What changed".

## Detect only

When asked whether a piece reads as AI, or to audit it without rewriting: run the tool, add the patterns from section 1 that only a reader can see, and list each one with its line, the words and the fix. Do not rewrite. Do not give a score, and do not say whether AI wrote it. Patterns can be named. Authorship cannot be known from the text.

## House rules

A project that sets `writing: { emDashes: "none" }` in `gtm.config.js`, or a run with `--em-dashes none`, takes every em dash out. Without that rule, one or two in a long piece may stay.

Adapted from the no-ai-slop skill by Peter Yang (MIT): https://github.com/petergyang/no-ai-slop
