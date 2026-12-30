import { cache } from "react";
import { context, database, publicContext, signed, signedPublic } from "./db";
import { performance } from "node:perf_hooks";
import { unstable_cache } from "next/cache";
import { isPost, postSchema, type Post } from "./post";
import { articleV2Schema, bodySchema, type ArticleV2, type Body as LegacyBody } from "../supabase/functions/process-content-jobs/schema";
export type Body = LegacyBody & { article_v2?: ArticleV2; post?: Post };
export type Story = {
  id: string;
  slug: string;
  title: string;
  kind: string;
  summary: string;
  category: string;
  domains: string[];
  cover?: string;
  published_at?: string;
  seo_title?: string;
  seo_description?: string;
  featured?: boolean;
  tags?: string[];
  hero?: Post["hero"];
  author?: Post["author"];
};
export type Company = {
  name: string;
  domain: string;
  category: string;
  description: string;
  logo?: string;
};
export const fields =
  "id,slug,title,kind,summary,category,domains,cover,published_at,seo_title,seo_description,featured,tags,story_article_v2(hero:payload->hero,author:payload->author)";
// Block posts carry their hero drawing and author, so cards and metadata can use them.
function toStory(row: unknown): Story {
  const { story_article_v2: extra, ...story } = row as Story & { story_article_v2?: { hero?: unknown; author?: unknown } | null };
  const hero = postSchema.shape.hero.safeParse(extra?.hero), author = postSchema.shape.author.safeParse(extra?.author);
  return { ...story, ...(hero.success && author.success ? { hero: hero.data, author: author.data } : {}) };
}
export const pathFor = (s: Story) =>
  (s.kind === "Gap" ? "/gaps/" : "/articles/") + s.slug;
export const library = cache(async () => {
  const { db, cfg, member, user } = await context();
  const show = cfg.demo || !cfg.restrictions || member?.library;
  if (!db) {
    const data = (await import("../tests/sample.json")).default;
    return {
      stories: data.stories as Story[],
      companies: data.companies as Company[],
      saved: [] as string[],
      followed: [] as string[],
      show: true,
    };
  }
  const [stories, companies, b, f] = await Promise.all([
    db
      .from("stories")
      .select(fields)
      .eq("status", "published")
      .lte("published_at", new Date().toISOString())
      .order("published_at", { ascending: false })
      .limit(500)
      .throwOnError(),
    db
      .from("companies")
      .select("*,company_assets(path)")
      .eq("visible", true)
      .limit(500)
      .throwOnError(),
    user ? db.from("bookmarks").select("story").eq("user_id", user.id) : null,
    user ? db.from("follows").select("domain").eq("user_id", user.id) : null,
  ]);
  return {
    stories: stories.data.map(toStory),
    companies: await Promise.all(
      companies.data.map(
        async (c) =>
          ({
            ...c,
            logo: await signed("logos", c.company_assets?.path),
          }) as Company,
      ),
    ),
    saved: b?.data?.map((x) => String(x.story)) || [],
    followed: f?.data?.map((x) => String(x.domain)) || [],
    show,
  };
});
// Public feeds contain only published content that anonymous readers may see.
// Gap teasers are included only when launch settings make gaps public; bodies
// always remain behind body_for().
export const publicLibrary = cache(async () => {
  const started = performance.now();
  const { db, cfg } = await publicContext();
  if (!db) return library();
  const includePublicGaps = Boolean(cfg.demo || (!cfg.restrictions && !cfg.gaps_login));
  const readPublicFeed = unstable_cache(async (includeGaps: boolean) => {
    const publicDb = database();
    let storyQuery = publicDb.from("stories").select(fields).eq("status", "published").lte("published_at", new Date().toISOString()).order("published_at", { ascending: false }).limit(500);
    if (!includeGaps) storyQuery = storyQuery.neq("kind", "Gap");
    const [stories, companies] = await Promise.all([
      storyQuery.throwOnError(),
      publicDb.from("companies").select("domain,name,category,description,visible,company_assets(path)").eq("visible", true).limit(500).throwOnError(),
    ]);
    return { stories: stories.data.map(toStory), companies: companies.data };
  }, ["public-editorial-feed-v2"], { revalidate: 3600, tags: ["public-editorial"] });
  const { stories, companies: companyRows } = await readPublicFeed(includePublicGaps);
  const result = {
    stories,
    companies: await Promise.all(companyRows.map(async (company) => {
      const asset = Array.isArray(company.company_assets) ? company.company_assets[0] : company.company_assets;
      return { ...company, logo: await signedPublic("logos", asset?.path) } as Company;
    })),
    saved: [] as string[], followed: [] as string[], show: includePublicGaps,
  };
  if (process.env.PERFORMANCE_LOGS === "1") console.info("[perf]", JSON.stringify({ area: "public_library", duration_ms: Math.round((performance.now() - started) * 10) / 10, stories: result.stories.length, companies: result.companies.length }));
  return result;
});
export const findStory = cache(async (slug: string) => {
  const { db } = await publicContext();
  if (!db) return (await library()).stories.find((s) => s.slug === slug);
  const readStory = unstable_cache(async (storySlug: string) => {
    const { data } = await database().from("stories").select(fields).eq("slug", storySlug).eq("status", "published").lte("published_at", new Date().toISOString()).maybeSingle().throwOnError();
    return data && toStory(data);
  }, ["public-story-teaser-v2", slug], { revalidate: 3600, tags: ["public-editorial"] });
  return readStory(slug);
});
export async function body(id: string, preview = false): Promise<Body | null> {
  const started = performance.now();
  const { db, user } = await context();
  if (!db)
    return bodySchema.parse((await import("../tests/sample.json")).default.stories.find(
      (s) => s.id === id,
    )?.body);
  const { data } = await db
    .rpc("body_for", { sid: id, u: user?.id ?? null, preview })
    .throwOnError();
  if (!data) return null;
  const { data: articleV2 } = await db.rpc("article_v2_for", {
    sid: id,
    u: user?.id ?? null,
    preview,
  });
  const result = {
        sections: data.sections || [],
        refs: data.refs || [],
        matrix: data.matrix || [],
        ...(isPost(articleV2) ? { post: postSchema.parse(articleV2) } : articleV2 ? { article_v2: articleV2Schema.parse(articleV2) } : {}),
      };
  if (process.env.PERFORMANCE_LOGS === "1") console.info("[perf]", JSON.stringify({ area: "protected_body", duration_ms: Math.round((performance.now() - started) * 10) / 10, allowed: true }));
  return result;
}
