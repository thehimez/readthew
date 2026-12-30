# How to make a W post

Posts live in Supabase. A post is one JSON file while you work on it, then one database entry. No deploy is needed unless the post needs a new block type.

`querio-vs-tableau-data-rules-in-github.json` is the reference for a post about companies. `boring-business-ideas-india-start-with-a-job.json` is the reference for a post about ideas. Copy their structure and drawing style.

## Who reads W

Teenagers and Gen Z who want to build something, many of them in India. They read on a phone and leave when they get bored. Every post must be colourful, quick to scan, and leave them with a startup idea they could try.

## Steps

1. Agree on the topic, facts and sources with the owner. The owner's brief usually follows `posts/BRIEF.md`.
2. Write `posts/<slug>.json` and run `npx tsx scripts/post.ts check posts/<slug>.json`.
3. Show a local preview on desktop, mobile and dark mode. Use a local Supabase, never the hosted one.
4. `save` stores a draft. `publish` makes it live. Both write to a real database, so ask the owner before running either against the hosted one.
5. After publishing, check the homepage, Perspectives and the post itself. If the tool says the site was not refreshed, run `vercel cache invalidate --tag public-editorial --yes`.
6. To change a post later, run `pull <slug>` first. Titles and summaries may have been edited in Studio.

The commands are at the top of `scripts/post.ts`. The exact format is in `lib/post.ts`.

## Shape of a post

Hero drawing, then a short opening with no heading, then sections. A good order is: the hook, the key numbers (`facts`), the idea in one box (`callout`), a `quiz`, the comparison (`versus`) or the ideas (`cards`), how it works (`path`), the W recommendation, **the gap worth knowing** with `steps` to test it, the honest risks (`list`), and a closing `question`, a `visit` box for a startup, and the `note`.

- Never put more than three paragraphs in a row. Break them up with a coloured block, a drawing or a list.
- Give every section heading an `icon`, except the W recommendation.
- Give the hero a `tone`, usually `green`.

| Block | Use it for |
|---|---|
| `p` | A paragraph |
| `facts` | 2 to 4 coloured tiles with one big number or date each, 14 characters at most. The founding year goes here |
| `callout` | One coloured box for the big idea or the gap |
| `versus` | Two companies side by side. `left` and `right` must match the saved company names, so their logos show |
| `founders` | A card with the startup's large logo and its founders. `company` is the website. Each person has a `name`, a `role` and a `linkedin` link |
| `visit` | A closing box with the logo and a "Visit" button. `company` is the website |
| `quiz` | One quick question with 2 to 4 answers. Exactly one has `"correct": true`. Every answer needs a `reply` |
| `cards` | Items compared across 2 to 4 columns. A table on desktop, cards on mobile |
| `path` | 2 to 5 very short steps on a thread. 22 characters each at most |
| `steps`, `list`, `timeline` | Numbered steps, bullets, stages over time |
| `figure` | Any other original SVG, with alt text and an optional caption |
| `question`, `note` | The closing question, and the disclaimer |

- Set `recommended: true` on one section at most. It becomes the "W Recommends" box.
- Tones: `green`, `orange`, `dark`, `peach`, `plain`. Mix them. Don't put two boxes of the same colour next to each other.
- Icons: `alert`, `bolt`, `brain`, `calendar`, `chat`, `check`, `code`, `crown`, `database`, `eye`, `file`, `fire`, `flag`, `globe`, `heart`, `lightbulb`, `lock`, `money`, `puzzle`, `rocket`, `search`, `shop`, `star`, `target`, `trophy`, `users`.
- `==words==` highlights them. Studio's Highlight button does the same. Highlight the one line in each section that a skimmer must see, and the founding year in a comparison. A few words each, never a whole paragraph.
- Text allows only `**bold**`, `==highlight==` and `[1]`. `[1]` links to source 1. Every source must be cited.

## Companies and logos

First decide which kind of post it is:

- **About named companies** (a comparison, a breakdown, "how X makes money"): every main company needs its name, official website and SVG logo. If one is missing, ask before writing. Don't guess a website.
- **About ideas or ordinary businesses** (like the boring businesses post): no company details are needed. Don't ask for them.

A company that is only mentioned in passing, or only cited as a source, needs no website or logo.

For every startup in the post:

- Put a `founders` card in the opening, where the post first talks about the people behind it.
- Each founder needs their LinkedIn profile. If the brief has no link, ask the owner. Open each profile and check that it names the founder and the startup. Never guess a link: the wrong person's profile is worse than none. If you can't check it, leave out `linkedin`.
- Put a `visit` box near the end, after the closing question and before the note. Link the startup, not the big company.
- These links are for readers to check facts. If a company pays for one, the post must say so.

For each main company:

1. The owner gives the logo as a link or a file. If it is a link, download it. Check that it is that company's current logo.
2. Run `npx tsx scripts/company.ts check <website> --name="<name>" --logo=<link or file>`, look at the logo, and show it in the preview message.
3. After the owner approves, run `save`. It writes to the real database. The full command is at the top of `scripts/company.ts`.

- List the main companies in the post file, in order: `"companies": ["querio.ai", "tableau.com"]`. Their logos appear under the title. Save the companies before saving the post.
- The file is named `<company>_<extension>.svg` from the website: `razorpay.com` is `razorpay_com.svg`, `querio.ai` is `querio_ai.svg`, `hdfcbank.co.in` is `hdfcbank_co_in.svg`. The tool and Studio's Library both do this.
- SVG only, under 500 KB. If a link is not an SVG, or the tool refuses the file, tell the owner and ask for another. Don't convert, trace or redraw a logo.

## New startups

W's edge is finding startups before most people hear about them, and showing what they do differently from the big company in the same market. When a main company is new or hasn't reached the wider market yet, say so clearly in the post. Whether the launch date is also the hook is your decision, made for each post.

**Decide if the date is the hook.** Research these three things yourself, even if the brief already suggests a hook:

1. **Is it new?** Launched within about the last 12 months, with a source for the date. A startup founded in the last three years is still young: use the year ("Founded in 2024"), and don't say it "just launched".
2. **Is it still little known?** Few users, little press coverage, or still in beta or on a waitlist.
3. **Does the idea have potential?** It solves a real problem, does something the big company doesn't, and there is some sign that people want it.

- All three are yes: lead with the date.
- New, but already well known: lead with what it does differently. Give the date in the opening.
- Young, but not brand new: lead with the founding year against something bigger, like "Founded in 2024. Coming for a $15.7 Billion Giant."
- Little known and older: lead with the idea or the problem it solves. Don't call it new.
- Weak potential: don't use the date to make it look exciting. Tell the owner why, and suggest another angle or another startup.

In the plan, tell the owner in one or two lines which hook you chose and why. "Potential" is W's opinion, so write it as "we think", with the reason.

Find these first, each with a source:

- **Launch date**: month and year. Say which date it is: founded, beta or public launch. These are often different.
- **How far it has reached**: waitlist, beta, first customers, users, funding, countries. If nothing is public, write "It hasn't shared user numbers yet".
- **What it does differently** from the big company, in one sentence.
- **What the big company still does better**, and what could go wrong for the startup.
- **The opening**: what a reader could learn, try or build from this.

Then put it in the post:

1. **Title or summary**: the hook you chose. If it is the date, add the one different thing. For example: "This startup launched six months ago. It does one thing <big company> doesn't."
2. **Opening paragraph**: the exact launch month and year, and how far it has reached.
3. **Comparison** (`versus`): include "Started" and "How far it's got" for both companies.
4. **Closing**: the opening for the reader, and what to watch next.

- "Six months ago" goes out of date. If the title or summary uses an age, the opening must give the exact month and year, and "as of <month year>" for reach. Work out the age from the publishing date, not from the chat.
- If the launch date can't be confirmed, don't put an age in the hook. Say "new" only if a source supports it, and tell the owner.
- Mark the company's own claims as claims: "The company says...". Don't write "the first", "the only" or "unlike any other" unless a source proves it.
- Don't predict that it will win, and don't present it as an investment tip.
- If W or the owner has any link to the startup, say so in the post.

## Writing

- Speak as W ("we") to "you", like a smart friend explaining it. Lead with a curious hook.
- One or two short sentences per idea, three at most in a paragraph. Aim for a 3 to 5 minute read.
- Explain any tech word with something they already know: "GitHub is a shared folder that remembers every change."
- Titles: under 60 characters, one surprising fact or contrast. No jargon, and don't make it sound like a report.
- Casual is good ("Real talk", "Awkward"). Don't force slang or add emojis.
- End with an idea the reader could test this week without money or code. Say it's our opinion, and that they should check who already does it.
- Never invent quotes, numbers, earnings or stories. A hook can tease, but it can't promise something the sources don't show.
- Open every source and check that it says what the post says. Say when a figure is an estimate.
- Include the catch for every idea.

## Drawings

- Original line art only. No real logos or characters.
- Hero: `viewBox="0 0 960 360"`, 5px lines, round caps and joins, one orange thread linking the parts of the story. Give the thread `class="post-thread"` and `pathLength="1"` to animate it.
- Icons: `viewBox="0 0 48 48"`, 2.5px lines, one orange detail each.
- Colours: `var(--ink)` lines, `var(--blue)` for orange, `var(--green)` for lime, `var(--card)` for fills. These follow dark mode. Use `#111` for lines drawn on lime.
- Allowed: basic shapes, paths, groups and short text. No styles, scripts, links, images or gradients.
- Write alt text that says what the drawing shows.
