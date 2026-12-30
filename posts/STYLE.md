# How to make a W post

Posts live in Supabase. A post is one JSON file while you work on it, then one database entry. No deploy is needed unless the post needs a new block type.

`boring-business-ideas-india-start-with-a-job.json` is the reference. Copy its structure and drawing style.

## Steps

1. Agree on the topic, facts and sources with the owner.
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
