import { z } from "zod";
import { domain } from "../supabase/functions/process-content-jobs/schema";
import { sanitize } from "./svg";

// A post is stored in Supabase as an ordered list of blocks (story_article_v2.payload).
// It holds content and SVG only. app/post.tsx decides how each block looks.
// See posts/STYLE.md before writing one.
const svg = z.string().max(100000).transform((value, ctx) => {
  try {
    return sanitize(value);
  } catch (e) {
    ctx.addIssue({ code: "custom", message: e instanceof Error ? e.message : "Unsafe SVG" });
    return z.NEVER;
  }
});
const text = z.string().trim().min(1).max(5000);
const short = z.string().trim().min(1).max(200);
// Names of the ready-made icons in app/post.tsx.
export const iconNames = ["alert", "bolt", "brain", "calendar", "chat", "check", "code", "crown", "database", "eye", "file", "fire", "flag", "globe", "heart", "lightbulb", "lock", "money", "puzzle", "rocket", "search", "shop", "star", "target", "trophy", "users"] as const;
const icon = z.enum(iconNames, { error: `Unknown icon. Use one of these: ${iconNames.join(", ")}` });
const tone = z.enum(["green", "orange", "dark", "peach", "plain"], { error: "Use green, orange, dark, peach or plain" });
const website = z.string().transform((value, ctx) => {
  try { return domain(value); } catch { ctx.addIssue({ code: "custom", message: "Use a website name like example.com" }); return z.NEVER; }
});
const linkedin = z.string().regex(/^https:\/\/([a-z]{2,3}\.)?linkedin\.com\/in\/[^\s/?#]+\/?$/, "Use a full profile link like https://www.linkedin.com/in/name/");
const block = z.discriminatedUnion("type", [
  z.object({ type: z.literal("p"), text }),
  z.object({ type: z.literal("question"), text }),
  z.object({ type: z.literal("note"), text }),
  z.object({ type: z.literal("figure"), svg, alt: text, caption: text.optional() }),
  z.object({
    type: z.literal("cards"),
    label: short,
    numbered: z.boolean().default(false),
    columns: z.array(short).min(2).max(4),
    items: z.array(z.object({ icon: svg.optional(), title: short, text, cells: z.array(text) })).min(1).max(20),
  }),
  z.object({ type: z.literal("facts"), items: z.array(z.object({ icon, value: z.string().trim().min(1).max(14), label: short, tone: tone.default("plain") })).min(2).max(4) }),
  z.object({ type: z.literal("callout"), tone: tone.default("orange"), icon, title: short, text }),
  z.object({ type: z.literal("versus"), left: short, right: short, items: z.array(z.object({ icon, title: short, left: text, right: text })).min(1).max(10) }),
  z.object({
    type: z.literal("quiz"),
    question: short,
    options: z.array(z.object({ text: short, correct: z.boolean().default(false), reply: text })).min(2).max(4)
      .refine((x) => x.filter((o) => o.correct).length === 1, "One option must be correct, and only one"),
  }),
  z.object({ type: z.literal("founders"), company: website, text: text.optional(), people: z.array(z.object({ name: short, role: short, linkedin: linkedin.optional() })).min(1).max(6) }),
  z.object({ type: z.literal("visit"), company: website, text }),
  z.object({ type: z.literal("path"), steps: z.array(z.string().trim().min(1).max(22)).min(2).max(5) }),
  z.object({ type: z.enum(["steps", "list", "timeline"]), items: z.array(text).min(1).max(20) }),
]);
export type Block = z.infer<typeof block>;
export const postSchema = z
  .object({
    version: z.literal(2),
    format: z.literal("blocks"),
    author: z.object({ name: short, type: z.enum(["Organization", "Person"]) }),
    hero: z.object({ svg, alt: text, tone: tone.optional() }),
    sections: z.array(z.object({
      id: z.string().regex(/^[a-z][a-z0-9-]*$/),
      heading: short.optional(),
      icon: icon.optional(),
      recommended: z.boolean().optional(),
      blocks: z.array(block).min(1),
    })).min(1),
    sources: z.array(z.array(z.object({ title: short, url: z.url({ protocol: /^https?$/ }) })).min(1).max(5)).default([]),
  })
  .strict()
  .superRefine((post, ctx) => {
    const ids = post.sections.map((s) => s.id);
    if (new Set(ids).size !== ids.length) ctx.addIssue({ code: "custom", path: ["sections"], message: "Section ids must be unique" });
    for (const b of post.sections.flatMap((s) => s.blocks))
      if (b.type === "cards" && b.items.some((x) => x.cells.length !== b.columns.length - 1))
        ctx.addIssue({ code: "custom", path: ["sections"], message: "Every card needs one cell per extra column" });
    const cited = new Set([...post.sections.flatMap((s) => s.blocks.map(blockText)).join("\n").matchAll(/\[(\d+)\]/g)].map((m) => +m[1]));
    for (const n of cited) if (!post.sources[n - 1]) ctx.addIssue({ code: "custom", path: ["sources"], message: `Source [${n}] is cited but missing` });
    post.sources.forEach((_, i) => {
      if (!cited.has(i + 1)) ctx.addIssue({ code: "custom", path: ["sources", i], message: `Source [${i + 1}] is never cited` });
    });
  });
export type Post = z.infer<typeof postSchema>;
export const isPost = (payload: unknown) =>
  !!payload && typeof payload === "object" && (payload as { format?: unknown }).format === "blocks";

export const documentSchema = z.object({
  slug: z.string().max(180).regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),
  title: short,
  summary: z.string().trim().min(1).max(500),
  category: short,
  tags: z.array(short),
  // Websites of the main companies. Their saved logos appear under the title.
  companies: z.array(website).max(6).optional(),
  seo_title: short,
  seo_description: z.string().trim().min(1).max(300),
  post: postSchema,
}).strict();

function blockText(b: Block): string {
  const plain = (x: string) => x.replaceAll("**", "").replace(/==(.+?)==/g, "$1");
  if (b.type === "figure") return [b.alt, b.caption].filter(Boolean).join("\n");
  if (b.type === "facts") return b.items.map((x) => plain(`${x.value}: ${x.label}`)).join("\n");
  if (b.type === "callout") return plain(`${b.title}\n${b.text}`);
  if (b.type === "versus") return b.items.map((x) => plain(`${x.title}\n${b.left}: ${x.left}\n${b.right}: ${x.right}`)).join("\n\n");
  if (b.type === "quiz") return plain(`${b.question}\n${b.options.map((x) => `- ${x.text}`).join("\n")}\nAnswer: ${b.options.find((x) => x.correct)?.reply || ""}`);
  if (b.type === "founders") return [b.text && plain(b.text), ...b.people.map((x) => `${x.name}, ${x.role}`)].filter(Boolean).join("\n");
  if (b.type === "visit") return `${plain(b.text)}\nhttps://${b.company}`;
  if (b.type === "path") return b.steps.join(" > ");
  if (b.type === "cards")
    return b.items.map((x, i) => [(b.numbered ? `${i + 1}. ` : "") + x.title, x.text, ...x.cells.map((c, j) => `${b.columns[j + 1]}: ${c}`)].map(plain).join("\n")).join("\n\n");
  if ("items" in b) return b.items.map((x, i) => (b.type === "steps" ? `${i + 1}. ` : "- ") + plain(x)).join("\n");
  return plain(b.text);
}
// Plain-text copy kept in the normal article tables, for Studio and as a fallback.
export const plainSections = (post: Post) =>
  post.sections.map((s) => ({ heading: s.heading || "Introduction", text: s.blocks.map(blockText).join("\n\n"), label: "Opinion" as const }));
// Extra links go last so [n] still points at source n.
export const plainRefs = (post: Post) =>
  [...post.sources.map((s) => s[0]), ...post.sources.flatMap((s) => s.slice(1))].map((s) => ({ ...s, verification_state: "unreviewed" as const, claim_ids: [] as string[] }));
export const readingMinutes = (post: Post) =>
  Math.max(1, Math.round(plainSections(post).map((s) => s.heading + " " + s.text).join(" ").split(/\s+/).length / 200));
