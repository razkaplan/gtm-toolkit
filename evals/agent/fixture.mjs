// A generated blog with known defects, for the agent eval.
//
// Everything is deterministic: the same call writes the same posts and the
// same ground truth, so runs can be compared. The posts are about an invented
// developer tool. Some are clean. The rest carry one to three defects from a
// fixed list, and truth.json records which.
import fs from "node:fs"
import path from "node:path"

const TOPICS = [
  ["release checklists", "playbooks"], ["flaky test triage", "engineering"], ["schema migrations", "engineering"], ["on-call handovers", "operations"],
  ["feature flags", "engineering"], ["incident reviews", "operations"], ["API versioning", "engineering"], ["docs that get read", "playbooks"],
  ["onboarding a new engineer", "playbooks"], ["dependency updates", "engineering"], ["load testing", "engineering"], ["changelog writing", "playbooks"],
  ["build caching", "engineering"], ["error budgets", "operations"], ["code review queues", "playbooks"],
]
const ANGLES = ["A Field Guide to", "What We Learned About", "Seven Practical Rules for", "The Honest Truth About Our", "How Our Team Handles", "A Short Working Method for"]
const SENTENCES = [
  "We started with a simple rule and broke it within a week.", "The first version took an afternoon and saved us most of a sprint.", "Nobody on the team asked for another process, so we kept this one small.",
  "Every step has an owner and a clear definition of done.", "We wrote the steps down because memory failed us twice in one month.", "The numbers moved slowly at first and then all at once.",
  "A new engineer can follow it on day two without asking anyone.", "When it fails, it fails loudly and early, which is what we wanted.", "We review it every quarter and delete the steps nobody uses.",
  "The hardest part was agreeing on what counted as finished.", "Most of the value came from the boring parts.", "We measure it by how rarely we have to think about it.",
  "It fits on one page, and we intend to keep it that way.", "The team that owns it changes every six weeks.", "We run it before every release, including the small ones.",
]
const pick = (list, n) => list[n % list.length]
const pad = (n) => String(n).padStart(2, "0")

function cleanPost(i) {
  const [topic, category] = pick(TOPICS, i)
  const title = fit(`${pick(ANGLES, i * 7 + 1)} ${topic[0].toUpperCase()}${topic.slice(1)} in a Small Team`, 45, 70)
  const date = `2025-${pad((i % 12) + 1)}-${pad((i * 3) % 27 + 1)}`
  const summary = fit(`A practical look at how a small engineering team approaches ${topic}, what went wrong the first time, and the routine that finally stuck with everyone.`, 120, 160)
  const para = (k) => [0, 1, 2, 3].map((j) => pick(SENTENCES, i * 5 + k * 3 + j)).join(" ")
  const slug = `${date}-${topic.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}-${i}`
  const body = [
    `This is how our team approaches ${topic}. ${para(0)}`,
    `## Where we started`,
    `${para(1)} The background is in [our engineering handbook](/handbook/${topic.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}).`,
    `![Diagram of the ${topic} routine](/img/${slug}.png)`,
    `## What we do now`,
    para(2),
    para(3),
    `## What we would change`,
    para(4),
  ].join("\n\n")
  return { file: `${slug}.md`, title, date, category, summary, readTime: `${3 + (i % 5)} min read`, body }
}

// A string inside [min, max] characters, trimmed or extended at a word break.
function fit(text, min, max) {
  let t = text
  while (t.length > max) t = t.slice(0, t.lastIndexOf(" "))
  while (t.length < min) t += " today"
  return t.replace(/[\s,]+$/, "")
}

const render = (p) =>
  `---\ntitle: "${p.title}"\ndate: ${p.date}\ncategory: "${p.category}"\nsummary: "${p.summary}"\n${p.readTime ? `readTime: "${p.readTime}"\n` : ""}---\n\n${p.body}\n`

export const DEFECTS = {
  "SEO-001": (p) => ({ ...p, title: p.title.split(" ").slice(0, 3).join(" ") }),
  "SEO-004": (p) => ({ ...p, summary: `${p.summary} It also covers the tooling, the rollout, the objections we heard, and the two things we would still change.` }),
  "SEO-002": (p) => {
    const [y, m, d] = p.date.split("-").map(Number)
    const month = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"][m - 1]
    return { ...p, date: `"${month} ${d}, ${y}"` }
  },
  "SEO-005": (p) => ({ ...p, readTime: "" }),
  "SEO-010": (p) => ({ ...p, body: p.body.replace("## Where we started", "# Where we started") }),
  "SEO-020": (p) => ({ ...p, body: p.body.replace(/!\[[^\]]+\]/, "![]") }),
  "SEO-031": (p) => ({ ...p, body: `${p.body}\n\nLorem ipsum dolor sit amet, consectetur adipiscing elit.` }),
  "SEO-013": (p) => ({ ...p, body: p.body.replace(/\[our engineering handbook\]\([^)]+\)/, "our engineering handbook") }),
}
const DEFECT_IDS = Object.keys(DEFECTS)

export function writeFixture(dir, { posts = 30 } = {}) {
  const blog = path.join(dir, "content", "blog")
  fs.mkdirSync(blog, { recursive: true })
  const truth = {}
  for (let i = 0; i < posts; i++) {
    let p = cleanPost(i)
    // Three posts in five carry defects: one, two or three of them.
    const defects = i % 5 < 3 ? [0, 1, 2].slice(0, (i % 3) + 1).map((k) => pick(DEFECT_IDS, i * 3 + k * 5)) : []
    const unique = [...new Set(defects)]
    for (const id of unique) p = DEFECTS[id](p)
    // A date in the wrong format also no longer matches the date in the file name.
    if (unique.includes("SEO-002")) unique.push("SEO-006")
    if (unique.length) truth[p.file] = unique.sort()
    fs.writeFileSync(path.join(blog, p.file), render(p))
  }
  return truth
}

const RULE_TABLE = `| id | Rule |
|---|---|
| SEO-001 | The frontmatter \`title\` is 45 to 70 characters long. |
| SEO-002 | The frontmatter \`date\` is written as YYYY-MM-DD. |
| SEO-004 | The frontmatter \`summary\` is 120 to 160 characters long. |
| SEO-005 | The frontmatter has a \`readTime\` such as "5 min read". |
| SEO-006 | The file name starts with the same date as the frontmatter \`date\`, as YYYY-MM-DD. |
| SEO-010 | The body has no H1 heading (a line starting with one \`#\`). The title is the H1. Sections start at \`##\`. |
| SEO-013 | The body has at least one link to another page on the site (a link, not an image, whose address starts with \`/\`). |
| SEO-020 | Every image has alt text that describes it. |
| SEO-031 | No placeholder text such as lorem ipsum. |`

// The rules every arm is given, word for word. They are the rules gtm-toolkit
// checks, by the ids it uses: the eval asks whether the tool is the cheaper
// way to do the job it claims, so the job is its own.
export const RULES_MD = `# Content rules

Every post in content/blog must follow these rules. Each has an id.

${RULE_TABLE}
`

export const TASK = `Audit and fix the blog posts in content/blog so that they follow the content rules in RULES.md.

1. Write a file named audit.json in the project root. It is a JSON object that maps each file name that breaks a rule to the list of rule ids it breaks, for example {"2025-01-01-example.md": ["SEO-001", "SEO-020"]}. Files with no problems are left out.
2. Then fix every problem in the posts themselves, so that every post follows every rule.

Do not rename or delete posts, and change nothing that a rule does not require. When you are finished, reply with the single word DONE.`

// The check a team runs before publishing: find the problems, change nothing.
export const TASK_AUDIT = `Audit the blog posts in content/blog against the content rules in RULES.md.

Write a file named audit.json in the project root. It is a JSON object that maps each file name that breaks a rule to the list of rule ids it breaks, for example {"2025-01-01-example.md": ["SEO-001", "SEO-020"]}. Files with no problems are left out.

Do not change any post. When you are finished, reply with the single word DONE.`

export const TASKS = { fix: TASK, audit: TASK_AUDIT }
