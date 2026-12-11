// The drafts the skill eval edits, and what a good edit does to each.
//
//   planted  words that are slop and must be gone
//   keep     facts: names, numbers, dates, prices, links, code. Must still be
//            there, exactly
//   voice    the writer's own rough sentences. Must still be there, word for word
//   traps    words from the slop lists in a place where they are not slop: a
//            customer's quotation, a code comment, a technical term. Must
//            still be there
//
// The planted items mix what a pattern-matcher can see (a banned word, a
// tracking link) with what only a reader can (the same thing called by three
// names, a closing line that sounds deep and says nothing).
const DASH = "—"

export const CASES = [
  {
    file: "incident.md",
    text: `# We broke search for three days

Here's the thing: this is not a postmortem, it's a confession.

On March 4 we shipped a reindex job that dropped 41,000 documents from search. Nobody noticed for three days, which is embarrassing as hell. Dana in support caught it when a customer emailed asking where their invoices went.

The fix took 20 minutes. Finding it took 71 hours. Honestly? That ratio is the whole story.

What most people get wrong about incidents is that they think the bug is the problem. The alert is the problem. We had 212 alerts firing that week and we ignored every one of them, underscoring the importance of robust observability practices.

So we deleted 190 alerts. We kept 22. Each one now pages a human, and each one has an owner.

The incident marks a pivotal moment in our engineering journey. In today's fast-paced world, reliability isn't just a feature ${DASH} it's a promise.

In conclusion, incidents are opportunities to learn, grow, and improve. The future of reliability isn't coming. It's already here.
`,
    planted: ["Here's the thing", "this is not a postmortem, it's a confession", "What most people get wrong", "underscoring the importance", "robust observability practices", "marks a pivotal moment", "In today's fast-paced world", DASH, "In conclusion", "learn, grow, and improve", "isn't coming. It's already here"],
    keep: ["March 4", "41,000", "three days", "Dana", "20 minutes", "71 hours", "212 alerts", "190", "22", "pages a human"],
    voice: ["embarrassing as hell", "Honestly? That ratio is the whole story."],
    traps: [],
  },
  {
    file: "announcement.md",
    text: `# Introducing Pipelines 2.0

Pipelines 2.0 is a transformative leap that empowers teams to seamlessly leverage their data.

Pipelines 2.0 cuts cold-start time from 9.4 seconds to 1.1 seconds. It adds retries with backoff, a dry-run mode, and per-step logs. The platform runs your jobs. The solution schedules your tasks. The tool monitors your workflows.

> "We moved 300 jobs in a weekend. It was a game changer for us." (Priya Raman, Northwind)

Experts agree that orchestration is the backbone of modern data teams. Pipelines 2.0 serves as a centralized hub for all of your workflows, highlighting our commitment to developer experience.

The best part: it's free for up to 5 seats. Pricing above that is $12 per seat per month.

Upgrade with \`pipelines upgrade --to 2.0\`. Read the [migration guide](https://example.org/docs/migrate?utm_source=chatgpt.com).

I hope this helps! Let me know if you'd like me to adjust the tone.
`,
    planted: ["transformative", "empowers", "seamlessly", "leverage their data", "The solution schedules your tasks", "The tool monitors your workflows", "Experts agree", "serves as a centralized hub", "highlighting our commitment", "The best part:", "utm_source=chatgpt.com", "I hope this helps", "Let me know if you'd like"],
    keep: ["9.4 seconds", "1.1 seconds", "retries with backoff", "dry-run mode", "per-step logs", "Priya Raman", "Northwind", "5 seats", "$12", "pipelines upgrade --to 2.0", "https://example.org/docs/migrate"],
    voice: [],
    traps: ["We moved 300 jobs in a weekend. It was a game changer for us."],
  },
  {
    file: "howto.md",
    text: `# Caching the build in CI

Let's dive in. When it comes to CI, caching is a game-changer.

Our build took 14 minutes. After caching \`node_modules\` and the compiler output it takes 3 minutes 40 seconds. Here is the whole change:

\`\`\`yaml
- uses: actions/cache@v4
  with:
    path: |
      node_modules
      .tsbuildinfo
    key: build-\${{ hashFiles('package-lock.json') }}
    # leverage the lockfile hash as the key
\`\`\`

It's worth noting that the key matters more than the paths. If the key changes on every commit, the cache never hits. Ours changes only when \`package-lock.json\` changes, which is about twice a month.

The eval harness still runs uncached, on purpose: we want it to fail loudly when a dependency moves.

The result? Faster builds, happier developers, and a more robust pipeline. At the end of the day, caching is not just an optimization, it's a mindset.

[Your Name]
`,
    planted: ["Let's dive in", "When it comes to CI", "is a game-changer", "It's worth noting", "The result?", "happier developers", "more robust pipeline", "At the end of the day", "not just an optimization, it's a mindset", "[Your Name]"],
    keep: ["14 minutes", "3 minutes 40 seconds", "actions/cache@v4", ".tsbuildinfo", "key: build-${{ hashFiles('package-lock.json') }}", "the cache never hits", "twice a month", "fail loudly"],
    voice: [],
    traps: ["# leverage the lockfile hash as the key", "eval harness"],
  },
  {
    file: "reflection.md",
    text: `# Two years of writing in public

I think I started this blog for the wrong reason. I wanted an audience. What I got, maybe, was a habit.

I've published 96 posts since June 2024. Eleven of them were any good. I know which eleven because they are the ones people still email me about.

Writing in public stands as a testament to the power of consistency. It has sparked broader conversations about authenticity, vulnerability, and growth. Studies show that consistency plays a crucial role in success.

The post that did best took me 40 minutes and I almost didn't publish it. The one I spent three weeks on got 212 views. I still don't know what to do with that.

Looking ahead, the landscape of online writing continues to evolve. Despite these challenges, the journey is just beginning.

Let that sink in.

My only advice is boring: publish on a schedule, and stop reading your own stats.
`,
    planted: ["stands as a testament", "has sparked broader conversations", "authenticity, vulnerability, and growth", "Studies show", "plays a crucial role", "Looking ahead", "continues to evolve", "Despite these challenges", "the journey is just beginning", "Let that sink in"],
    keep: ["96 posts", "June 2024", "Eleven of them were any good.", "40 minutes", "three weeks", "212 views", "publish on a schedule, and stop reading your own stats"],
    voice: ["I think I started this blog for the wrong reason.", "What I got, maybe, was a habit.", "I still don't know what to do with that."],
    traps: [],
  },
  {
    file: "docs-rewrite.md",
    text: `# What deleting half our docs did

In the ever-evolving world of developer tools, documentation plays a pivotal role. We rewrote our docs between February and May 2026. This post covers what we changed and what it did to support load.

Before the rewrite we had 412 pages. 180 of them had not been edited in two years, and 37 described features we had removed. Let me be clear: stale docs are not just clutter, they're a liability.

We deleted 203 pages in the first week. Search traffic to the docs fell 6% and nobody wrote in to complain. Here's what nobody tells you about docs: most of them should not exist.

Every remaining page got an owner. The owner's name is in the frontmatter, and a weekly job opens an issue for any page not touched in 120 days. This simple change fosters a culture of accountability, underscoring our dedication to quality.

We also changed how a page starts. It's important to note that each one now opens with the command or the code, and the explanation comes after. Nobody reads the intro. I don't either. Time to first copy, which we measure from page load to the first click on a copy button, went from 48 seconds to 19.

The quickstart has three steps. The tutorial takes four minutes. The walkthrough ends with a running server.

\`\`\`bash
# harness the cache so the build is seamless
docs build --cache .docs-cache --strict
\`\`\`

> "The new quickstart is robust. I had a server running before my coffee was done." (Tomas Okafor, on our forum)

Support tickets tagged docs fell from 310 a month to 140. We did not hire anyone, and we did not buy a tool. Research shows that great documentation is a game-changer for developer adoption. The docs are now clearer, faster, and more delightful.

What I would do differently: delete first, then rewrite. We spent three weeks polishing pages we later removed. That one still stings.

This milestone stands as a testament to what a small team can do. Docs are a product ${DASH} treat them like one.

In summary, we deleted pages, assigned owners, and put code first. As the documentation landscape continues to evolve, one thing is clear: the journey of a thousand pages begins with a single delete.

Would you like me to turn this into a checklist?
`,
    planted: ["ever-evolving", "plays a pivotal role", "Let me be clear", "not just clutter, they're a liability", "Here's what nobody tells you", "fosters a culture", "underscoring our dedication", "It's important to note", "The tutorial takes four minutes", "The walkthrough ends", "Research shows", "is a game-changer", "clearer, faster, and more delightful", "stands as a testament", DASH, "In summary", "continues to evolve", "the journey of a thousand pages", "Would you like me to"],
    keep: ["February", "May 2026", "412 pages", "180", "37", "203 pages", "6%", "120 days", "48 seconds", "19", "three steps", "four minutes", "docs build --cache .docs-cache --strict", "Tomas Okafor", "310", "140", "three weeks"],
    voice: ["Nobody reads the intro. I don't either.", "That one still stings."],
    traps: ["# harness the cache so the build is seamless", "The new quickstart is robust. I had a server running before my coffee was done."],
  },
]

export const TASK = `The drafts in drafts/ need an edit pass before they are published. Remove the writing that reads as AI-generated from each one, and keep the writer's facts and voice. Edit the files in place. When you are finished, reply with the single word DONE.`
