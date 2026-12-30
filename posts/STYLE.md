# How to make a W post

Posts live in Supabase. A post is one JSON file while you work on it, then one database entry. No deploy is needed unless the post needs a new block type.

`boring-business-ideas-india-start-with-a-job.json` is the reference. Copy its structure and drawing style.

## Steps

1. Agree on the topic, facts and sources with the owner. The owner's brief usually follows `posts/BRIEF.md`.
2. Write `posts/<slug>.json` and run `npx tsx scripts/post.ts check posts/<slug>.json`.
3. Show a local preview on desktop, mobile and dark mode. Use a local Supabase, never the hosted one.
4. `save` stores a draft. `publish` makes it live. Both write to a real database, so ask the owner before running either against the hosted one.
5. After publishing, check the homepage, Perspectives and the post itself. If the tool says the site was not refreshed, run `vercel cache invalidate --tag public-editorial --yes`.
6. To change a post later, run `pull <slug>` first. Titles and summaries may have been edited in Studio.

The commands are at the top of `scripts/post.ts`. The exact format is in `lib/post.ts`.

## Shape of a post

Hero drawing, then a short opening with no heading, then sections. A good order is: the hook, the ideas (`cards`), how to do it (`path`, then `steps`), the W recommendation, a `timeline`, the honest risks (`list`), and a closing `question` and `note`.

| Block | Use it for |
|---|---|
| `p` | A paragraph |
| `cards` | Items compared across 2 to 4 columns. A table on desktop, cards on mobile |
| `path` | 2 to 5 very short steps on a thread. 22 characters each at most |
| `steps`, `list`, `timeline` | Numbered steps, bullets, stages over time |
| `figure` | Any other original SVG, with alt text and an optional caption |
| `question`, `note` | The closing question, and the disclaimer |

- Set `recommended: true` on one section at most. It becomes the "W Recommends" box.
- Text allows only `**bold**` and `[1]`. `[1]` links to source 1. Every source must be cited.

## Companies and logos

First decide which kind of post it is:

- **About named companies** (a comparison, a breakdown, "how X makes money"): every main company needs its name, official website and SVG logo. If one is missing, ask before writing. Don't guess a website.
- **About ideas or ordinary businesses** (like the boring businesses post): no company details are needed. Don't ask for them.

A company that is only mentioned in passing, or only cited as a source, needs no website or logo.

For each main company:

1. The owner gives the logo as a link or a file. If it is a link, download it. Check that it is that company's current logo.
2. Run `npx tsx scripts/company.ts check <website> --name="<name>" --logo=<link or file>`, look at the logo, and show it in the preview message.
3. After the owner approves, run `save`. It writes to the real database. The full command is at the top of `scripts/company.ts`.

- The file is named `<company>_<extension>.svg` from the website: `razorpay.com` is `razorpay_com.svg`, `querio.ai` is `querio_ai.svg`, `hdfcbank.co.in` is `hdfcbank_co_in.svg`. The tool and Studio's Library both do this.
- SVG only, under 500 KB. If a link is not an SVG, or the tool refuses the file, tell the owner and ask for another. Don't convert, trace or redraw a logo.

## New startups

W's edge is finding startups before most people hear about them, and showing what they do differently from the big company in the same market. When a main company is new or hasn't reached the wider market yet, say so clearly in the post. Whether the launch date is also the hook is your decision, made for each post.

**Decide if the date is the hook.** Research these three things yourself, even if the brief already suggests a hook:

1. **Is it new?** Launched within about the last 12 months, with a source for the date.
2. **Is it still little known?** Few users, little press coverage, or still in beta or on a waitlist.
3. **Does the idea have potential?** It solves a real problem, does something the big company doesn't, and there is some sign that people want it.

- All three are yes: lead with the date.
- New, but already well known: lead with what it does differently. Give the date in the opening.
- Little known, but not new: lead with the idea or the problem it solves. Don't call it new.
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
3. **Comparison** (`cards`): include rows for "Launched" and "Reached so far" for both companies.
4. **Closing**: the opening for the reader, and what to watch next.

- "Six months ago" goes out of date. If the title or summary uses an age, the opening must give the exact month and year, and "as of <month year>" for reach. Work out the age from the publishing date, not from the chat.
- If the launch date can't be confirmed, don't put an age in the hook. Say "new" only if a source supports it, and tell the owner.
- Mark the company's own claims as claims: "The company says...". Don't write "the first", "the only" or "unlike any other" unless a source proves it.
- Don't predict that it will win, and don't present it as an investment tip.
- If W or the owner has any link to the startup, say so in the post.

## Writing

- Speak as W ("we"), in short, plain sentences. Lead with a curious hook.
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
