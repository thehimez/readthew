import { database, sample } from "../../../lib/db";
import { findStory } from "../../../lib/content";
// Social networks need a link that never expires, so signed Storage links don't work here.
export async function GET(_: Request, { params }: { params: Promise<{ slug: string }> }) {
  const story = sample ? null : await findStory((await params).slug.replace(/\.png$/, ""));
  if (!story?.hero || !story.cover) return new Response(null, { status: 404 });
  const { data } = await database().storage.from("covers").download(story.cover);
  if (!data) return new Response(null, { status: 404 });
  return new Response(data, { headers: { "Content-Type": "image/png", "Cache-Control": "public, max-age=86400" } });
}
