import { base, database, sample } from "../lib/db";
export const dynamic = "force-dynamic";
export default async function sitemap() {
  const urls = [
    "",
    "discover",
    "comparisons",
    "breakdowns",
    "about",
    "membership",
  ];
  if (!sample) {
    const db = database(),
      { data: c } = await db.from("platform_settings").select("*").single();
    const { data } = await db
      .from("stories")
      .select("slug,kind")
      .eq("status", "published")
      .lte("published_at", new Date().toISOString());
    for (const s of data || [])
      if (s.kind === "Gap" ? c?.demo && c.index_gaps : c?.index_articles)
        urls.push((s.kind === "Gap" ? "gaps/" : "articles/") + s.slug);
  }
  return urls.map((p) => ({ url: base + "/" + p }));
}
