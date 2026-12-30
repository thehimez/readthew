import { z } from "zod";
import { domain, editorial } from "../supabase/functions/process-content-jobs/schema";
import type { Body, Story } from "./content";
import { checkJson, type Problem } from "./json-check";
import { documentSchema } from "./post";

// The JSON shown in the Studio editor. Illustrated posts use documentSchema.
// Older articles, comparisons and gaps use this one.
export const articleSchema = editorial.extend({
  slug: documentSchema.shape.slug,
  domains: z.array(z.string().transform((value, ctx) => {
    try { return domain(value); } catch { ctx.addIssue({ code: "custom", message: "Use a website name like example.com" }); return z.NEVER; }
  })),
  gaps: z.array(z.uuid()),
  featured: z.boolean(),
}).strict().superRefine((doc, ctx) => {
  const ids = (x: unknown): string[] => Array.isArray(x) ? x.flatMap(ids) : x && typeof x === "object"
    ? Object.entries(x).flatMap(([k, v]) => k === "source_ids" && Array.isArray(v) ? v.map(String) : ids(v)) : [];
  const missing = ids(doc.article_v2).find((id) => !doc.refs.some((_, i) => id === `ref-${i + 1}`));
  if (missing) ctx.addIssue({ code: "custom", path: ["article_v2"], message: `Source "${missing}" is used but isn't in refs` });
});
export type StoryDocument =
  | { type: "post"; doc: z.infer<typeof documentSchema> }
  | { type: "article"; doc: z.infer<typeof articleSchema> };

function explain(issue: z.core.$ZodIssue): string {
  const name = issue.path.length ? `"${issue.path.map((x) => typeof x === "number" ? `item ${x + 1}` : String(x)).join(" › ")}"` : "The code";
  if (issue.code === "unrecognized_keys") return `${issue.keys.map((k) => `"${k}"`).join(", ")} isn't allowed here. Check the spelling, or remove it.`;
  if (issue.code === "invalid_type" && /received undefined/.test(issue.message)) return `${name} is missing.`;
  if (issue.code === "invalid_type") return `${name} should be ${issue.expected === "array" ? "a list [ ]" : issue.expected === "object" ? "a group { }" : issue.expected === "string" ? "text in quotes" : issue.expected}.`;
  if (issue.code === "too_small") return Number(issue.minimum) <= 1 ? `${name} can't be empty.` : `${name} needs at least ${issue.minimum}.`;
  if (issue.code === "too_big") return `${name} is too long. The limit is ${issue.maximum}${issue.origin === "string" ? " characters" : ""}.`;
  if (issue.code === "invalid_union" && issue.path.at(-1) === "type") return `${name} isn't a known block type. Use p, facts, callout, versus, quiz, founders, visit, cards, path, steps, list, timeline, figure, question or note.`;
  if (issue.path.at(-1) === "slug") return `${name} can only use small letters, numbers and single dashes.`;
  if (issue.code === "invalid_format" && issue.format === "url") return `${name} must be a full link starting with https://.`;
  return `${name}: ${issue.message}.`;
}
export function readDocument(text: string): { ok: true; story: StoryDocument } | { ok: false; problems: Problem[] } {
  const json = checkJson(text);
  if (!json.ok) return { ok: false, problems: [json.problem] };
  const isPost = !!json.value && typeof json.value === "object" && "post" in json.value;
  const result = (isPost ? documentSchema : articleSchema).safeParse(json.value);
  if (!result.success)
    return { ok: false, problems: result.error.issues.map((x) => ({ line: json.lineOf(x.path as (string | number)[]), message: explain(x) })).sort((a, b) => a.line - b.line) };
  return { ok: true, story: { type: isPost ? "post" : "article", doc: result.data } as StoryDocument };
}
export function writeDocument(s: Story & { notes?: string | null; story_gap_links?: { gap: string }[] }, body: Body): string {
  const details = { slug: s.slug, title: s.title, summary: s.summary, category: s.category, tags: s.tags || [], seo_title: s.seo_title || s.title, seo_description: s.seo_description || s.summary };
  return JSON.stringify(body.post ? { ...details, ...(s.domains?.length && { companies: s.domains }), post: body.post } : {
    kind: s.kind, ...details, notes: s.notes || "", featured: !!s.featured, domains: s.domains || [],
    gaps: (s.story_gap_links || []).map((x) => x.gap), sections: body.sections, matrix: body.matrix, refs: body.refs,
    ...(body.article_v2 && { article_v2: body.article_v2 }),
  }, null, 2);
}
export const starter = JSON.stringify({
  slug: "my-new-post",
  title: "My new post",
  summary: "One or two sentences that make people want to read it.",
  category: "Business",
  tags: ["India"],
  seo_title: "My new post",
  seo_description: "What this post is about, in one sentence.",
  post: {
    version: 2,
    format: "blocks",
    author: { name: "W Editorial", type: "Organization" },
    hero: {
      svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 360"><path class="post-thread" pathLength="1" fill="none" stroke="var(--blue)" stroke-width="5" stroke-linecap="round" d="M80 180c200-160 200 160 400 0s200 160 400 0"/></svg>',
      alt: "An orange thread.",
    },
    sections: [
      { id: "intro", blocks: [{ type: "p", text: "Start with a hook." }] },
      { id: "main", heading: "Your first heading", blocks: [{ type: "p", text: "Use **bold** for key words." }, { type: "list", items: ["First point.", "Second point."] }] },
    ],
    sources: [],
  },
}, null, 2);
