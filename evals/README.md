# Evals

Two questions, each answered by something that runs.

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

Results for each run are in `evals/promise/results/`. `npm test` runs every promise against the checkout (`tests/promise-eval.test.mjs`), so a broken promise fails the build.

Adding a promise: add an entry to `PROMISES` in `promises.mjs` with the sentence being promised, where it is promised, and a check. Write the check before the fix.
