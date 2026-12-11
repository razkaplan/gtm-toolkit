# Evals

Three questions, each answered by something that runs.

## 1. Does the toolkit keep its promises?

`evals/promise/` lists every promise the README and the docs make and checks each one by running the CLI in a throwaway project. A promise passes or fails; the score is the share kept.

```bash
npm run build
node evals/promise/run.mjs                      # this checkout
node evals/promise/run.mjs --package <dir>      # any installed copy, e.g. node_modules/gtm-toolkit
```

| Version | Promises kept | Score |
|---|---|---|
| 0.5.4 (published) | 10 of 26 | 38.5% |
| 0.6.0 (before the eval existed) | 22 of 26 | 84.6% |
| 0.6.0 (with the four remaining fixes) | 26 of 26 | 100% |
| 0.6.0 (after the agent eval found one more: an image counted as a link) | 27 of 27 | 100% |
| 0.6.0 (with the agent-facing commands) | 31 of 31 | 100% |
| 0.6.0 (with the funnel features) | 34 of 34 | 100% |
| 0.6.0 (with the fix worksheet) | 36 of 36 | 100% |
| 0.6.0 (with the block for agent instructions) | 37 of 37 | 100% |
| 0.6.0 (with the slop check) | 39 of 39 | 100% |
| 0.6.0 (with the eval built in) | 40 of 40 | 100% |
| 0.6.0 (with the bundled skill) | 41 of 41 | 100% |
| 0.6.1 (published), scored on the promises of 0.6.2 | 42 of 58 | 72.4% |
| 0.6.2 (18 fixes from the documentation audit, 17 new promises) | 58 of 58 | 100% |

The same eval ships in the npm package: `gtm-toolkit eval` runs it against whatever copy is installed.

Results for each run are in `evals/promise/results/`. `npm test` runs every promise against the checkout (`tests/promise-eval.test.mjs`), so a broken promise fails the build.

Adding a promise: add an entry to `PROMISES` in `promises.mjs` with the sentence being promised, where it is promised, and a check. Write the check before the fix.

## 2. Is an agent cheaper with the toolkit than with a marketing skill, or with nothing?

`evals/agent/` gives the same content job to the same model in three projects that differ in one thing.

| Arm | What the project has |
|---|---|
| toolkit | gtm-toolkit installed, and the block from `gtm-toolkit guide --agents` in the agent's instructions |
| skill | the `seo-audit` skill from [coreyhaines31/marketingskills](https://github.com/coreyhaines31/marketingskills) (MIT, pinned to commit `2c919ba4149e`), and a line telling the agent to use it |
| bare | neither |

Every arm gets the same blog (30 or 120 posts with planted defects), the same `RULES.md` and the same task. There are two tasks: **audit** (list every broken rule in `audit.json`, change nothing) and **fix** (the audit, then fix every post). Each run is a headless Claude Code session with no user settings and no MCP servers. Tokens and cost come from the session itself. The result is judged by `check.mjs`, which does not use gtm-toolkit.

```bash
npm run build
node evals/agent/run.mjs --reps 3                         # fix task, 30 posts, all three arms
node evals/agent/run.mjs --reps 3 --posts 120 --task audit
node evals/agent/report.mjs                               # the labels in the ledger, and total spend
node evals/agent/report.mjs --label v4-fix-30
```

### Result (Claude Sonnet 5.5, December 2026)

Mean cost per session, with tokens processed in brackets. Every fix session in every arm fixed 100% of the defects, damaged no post and added no new problem. The written audits were not all equal: the toolkit's listed every defect in 12 of 12 sessions, the bare agent's in 12 of 14, and the skill's in 9 of 14.

| Task | Posts | Toolkit | Marketing skill | Bare agent | Toolkit vs skill | Toolkit vs bare |
|---|---|---|---|---|---|---|
| fix | 30 | $0.109 (219k) | $0.172 (344k) | $0.145 (310k) | 37% less | 25% less |
| fix | 120 | $0.148 (323k) | $0.286 (648k) | $0.255 (591k) | 48% less | 42% less |
| audit | 30 | $0.077 (140k) | $0.135 (269k) | $0.090 (191k) | 43% less | 15% less |
| audit | 120 | $0.104 (167k) | $0.148 (305k) | $0.100 (213k) | 30% less | 4% more |

Sessions per cell: toolkit 3; skill and bare 6, 4, 2 and 2. Every run is a row in `ledger.jsonl`, with its tool calls.

### How the toolkit got there

The first fair run did not look like this. The toolkit was installed, the agent was told so in one line, and the toolkit cost more than a bare agent on the 30-post fix ($0.167 against $0.134 in that run).

| Toolkit set up as | fix, 30 posts | fix, 120 posts | Sessions that used `fix` for the fixing |
|---|---|---|---|
| installed, one-line note, `fix --auto` only | $0.167 | $0.175 | 0 of 5 |
| the same, plus the worksheet (`fix --worksheet`, `fix --apply`) | $0.193 | $0.228 | 2 of 5 |
| worksheet, and the `guide --agents` block in the agent's instructions | $0.109 | $0.148 | 6 of 6 |

The transcripts explain it. An agent that has to look a tool up often does not: it reads the rules and writes its own checker and fixer in Python, which costs about as much as the bare arm plus the lookup. Two things changed that. The worksheet gave the agent a way to do the whole fix through the tool, writing only the words. The block put that loop where the agent already reads. The two worksheet sessions in the middle row were the cheapest of their groups ($0.122 and $0.151), which is what pointed at adoption as the problem.

### What this does and does not show

- Most of a session's tokens are the agent re-reading its own context on every turn. The toolkit saves turns: 5.3 against 7.3 on the 30-post fix, 7.0 against 12.2 on the 120-post fix. That is where the saving comes from.
- The marketing skill costs more than no skill here. It is a good skill for a site audit, and this job is checking posts against rules; its text is carried on every turn and does not shorten the work.
- The job is the toolkit's own: its rules, by its ids. The eval asks whether the tool is the cheaper way to do the job it claims. It says nothing about jobs the toolkit does not do.
- The posts are generated from templates, so a script can fix them by pattern. Real posts need a writer for each title and summary, which favours the worksheet more than this eval shows. The referee checks the rules and not the quality of the words.
- The cells are small: two to six sessions each, one model, one fixture. The spread inside an arm is wide (the bare 30-post fix ran from $0.127 to $0.187). The 120-post audit is a tie.
- The toolkit's block tells the agent not to write another checker. The skill's line says "Use it." A team that adopts a tool writes the first kind of instruction, so the arm is set up the way the README recommends, and that difference is part of what is measured.
- Three sessions, spread over the arms, lost two minutes and a couple of turns to a shell command that hung. They are in the ledger with `longest_wait_seconds` of 100 or more. Leaving them out changes one figure in the first table: the 30-post audit against the skill becomes 37% less.
- Rows with `protocol: 1` are from an earlier version of the task that named the rules differently from the tool. They are kept in the ledger and used in no table.

Total spend on this eval so far: $10.05 over 63 sessions.

## 3. Does the bundled no-ai-slop skill edit better than the skill it is adapted from, or than no skill?

`evals/skill/` gives the same edit pass to the same model in three projects.

| Arm | What the project has |
|---|---|
| none | no skill |
| upstream | the [no-ai-slop](https://github.com/petergyang/no-ai-slop) skill by Peter Yang (MIT), pinned to commit `000650b15698` |
| bundled | the skill in `skills/no-ai-slop/`, installed with `gtm-toolkit skills add`, and the toolkit |

Both skill arms get the same line in the agent's instructions. The task is to remove what reads as AI-generated from five drafts and keep the writer's facts and voice. `cases.mjs` holds the drafts and what a good edit does to each: 63 planted pieces of slop that must go, 53 facts that must stay exactly (numbers, names, links, commands), 7 sentences in the writer's own voice that must stay word for word, and 5 traps, which are words from the slop lists in places where they are not slop: a customer's quotation, a comment inside a code block, a technical term. `check.mjs` compares the edited files with that list. It does not use the toolkit and does not judge style.

```bash
npm run build
node evals/skill/run.mjs --reps 3
node evals/skill/report.mjs
```

### Result (Claude Sonnet 5.5, December 2026, three sessions per arm)

| | No skill | Upstream skill | Bundled skill |
|---|---|---|---|
| Planted slop removed | 94.7% | 96.8% | 96.8% |
| Facts kept | 100% | 99.4% | 100% |
| Voice lines kept | 85.7% | 85.7% | 90.5% |
| Traps kept (quotations, code, terms) | 60% | 60% | 100% |
| Drafts cut to under half their length | 3 of 15 | 0 | 0 |
| Numbers invented | 0 | 0 | 0 |
| Cost per session | $0.083 | $0.124 | $0.134 |
| Tokens per session | 148k | 193k | 181k |
| Skill text shipped | none | 14,067 characters | 10,289, of which 5,826 always load |

### What this shows

- The bundled skill removes as much slop as the one it is adapted from, and it stops editing things that are not the writer's prose. In all six sessions without it, the agent rewrote or deleted a comment inside a code block because the comment contained a word from the slop lists. With it, in none.
- It is not cheaper. It costs about what the upstream skill costs (8% more here, inside the spread between sessions) and about 60% more than no skill. The two checker runs cost a turn; the shorter skill text saves less than that.
- A skill buys little slop removal over a plain instruction on drafts this short: two points. What it buys is restraint. With no skill the agent cut one draft to under half its length in every session.
- One voice line was lost by almost every session in every arm: "Honestly? That ratio is the whole story." became "That ratio is the whole story." Whether that is an edit or a loss is a fair argument; the eval counts it as a loss for everyone.
- One planted item was left in by all nine sessions: a quickstart, a tutorial and a walkthrough, planted as one thing under three names. A reader can take them for three things, so this item probably measures the fixture and not the arms.

### Limits

- Three sessions per arm, one model, five short drafts that I wrote. The first version of the bundled skill used examples that mirrored the drafts; they were replaced before any run that is reported here, and the skill's examples now share no sentence with the drafts.
- The referee checks strings: whether a planted phrase is gone and a protected one is still there. It cannot tell a good rewrite from a bad one.
- The `baseline` and `v1` rows in the ledger are from four drafts, before the fifth was added. The table uses the `final` rows.

Spend: $1.59 over 15 sessions.

