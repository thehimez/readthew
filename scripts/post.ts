// Saves block posts to Supabase. Read posts/STYLE.md first.
//   npx tsx scripts/post.ts check posts/<slug>.json
//   npx tsx --env-file=.env.local scripts/post.ts save posts/<slug>.json --to=<supabase host>
//   npx tsx --env-file=.env.local scripts/post.ts publish posts/<slug>.json --to=<supabase host> --site=https://readthew.vercel.app
//   npx tsx --env-file=.env.local scripts/post.ts pull <slug>
// save makes a draft and refuses to touch a live post. Only publish changes what readers see.
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { chromium } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { documentSchema, plainRefs, plainSections } from "../lib/post";
import { refreshProof } from "../lib/refresh";

const [command, target, ...flags] = process.argv.slice(2);
const flag = (name: string) => flags.find((x) => x.startsWith(`--${name}=`))?.slice(name.length + 3);
const load = () => documentSchema.parse(JSON.parse(readFileSync(target, "utf8")));
type Doc = ReturnType<typeof load>;

function connect() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw Error("Supabase is not configured");
  if (command !== "pull" && flag("to") !== new URL(url).host)
    throw Error(`This would write to ${new URL(url).host}. Add --to=${new URL(url).host} to confirm.`);
  return createClient(url, key, { auth: { persistSession: false } });
}
async function shareImage(doc: Doc) {
  const escape = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
    await page.setContent(`<style>:root{--ink:#111;--blue:#ff4800;--green:#d9fa86;--card:#fff;--panel:#f3f3f3;--muted:#666963;--line:#dcded6;--paper:#fff}*{box-sizing:border-box;margin:0}body{display:flex;flex-direction:column;width:1200px;height:630px;padding:46px 60px 22px;background:${{ green: "#d1ff48", orange: "#ffb08f", peach: "#ffe6da", dark: "#f3f3f3", plain: "#f3f3f3" }[doc.post.hero.tone || "plain"]};color:#111;font-family:Arial,Helvetica,sans-serif}.w{font-size:62px;line-height:.85;font-weight:950;letter-spacing:-8px}.w i{display:inline-block;width:11px;height:11px;margin-left:7px;background:#ff4800}h1{margin:26px 0 12px;font-size:60px;line-height:1.04;letter-spacing:-3px;font-weight:850}.art{flex:1;min-height:0}svg{display:block;width:100%;height:100%}</style><div class="w">W<i></i></div><h1>${escape(doc.title)}</h1><div class="art">${doc.post.hero.svg}</div>`);
    return await page.screenshot();
  } finally {
    await browser.close();
  }
}
async function save(doc: Doc, status: "draft" | "published") {
  const db = connect();
  const owner = (await db.from("user_roles").select("user_id").eq("role", "owner").limit(1).single().throwOnError()).data.user_id;
  const old = (await db.from("stories").select("id,status,featured,notes,kind").eq("slug", doc.slug).maybeSingle().throwOnError()).data;
  if (status === "draft" && ["published", "scheduled"].includes(old?.status))
    throw Error("This post is live or scheduled. Saving a draft would take it down. Use publish to update it.");
  const image = await shareImage(doc);
  const cover = `posts/${doc.slug}/${createHash("sha256").update(image).digest("hex").slice(0, 16)}.png`;
  const upload = await db.storage.from("covers").upload(cover, image, { contentType: "image/png", upsert: true });
  if (upload.error) throw upload.error;
  if (old) await db.rpc("studio_save_version", { p_story: old.id, p_actor: owner, p_reason: "Before Claude Code save" }).throwOnError();
  const { post, companies = [], ...details } = doc;
  const { data: id } = await db.rpc("save_story", {
    u: owner,
    d: {
      ...details, id: old?.id ?? null, kind: "Perspective", domains: [...new Set(companies)], gaps: [], matrix: [], cover,
      notes: old?.notes ?? "", featured: old?.featured ?? false, status, approved: status === "published",
      sections: plainSections(post), refs: plainRefs(post), article_v2: post,
    },
  }).throwOnError();
  console.log(`${status}: ${doc.slug} (${id})`);
}
async function refresh(site: string) {
  const at = Date.now();
  const response = await fetch(new URL("/refresh", site), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ at, proof: refreshProof(at) }) });
  console.log(response.ok ? "Site refreshed" : `Saved, but the site was not refreshed (${response.status}). Run: vercel cache invalidate --tag public-editorial --yes`);
}
async function main() {
  if (command === "check") {
    const doc = load();
    console.log(`OK: ${doc.title} (${doc.post.sections.length} sections, ${doc.post.sources.length} sources)`);
  } else if (command === "save") await save(load(), "draft");
  else if (command === "publish") {
    const site = flag("site");
    if (!site) throw Error("Add --site=<website address>");
    await save(load(), "published");
    await refresh(site);
  } else if (command === "pull") {
    const { data } = await connect().from("stories").select("slug,title,summary,category,tags,domains,seo_title,seo_description,story_article_v2(payload)").eq("slug", target).single().throwOnError();
    const { story_article_v2: extra, domains, ...details } = data as unknown as Record<string, unknown> & { domains: string[]; story_article_v2: { payload: unknown } | null };
    const doc = documentSchema.parse({ ...details, ...(domains?.length && { companies: domains }), post: extra?.payload });
    writeFileSync(`posts/${doc.slug}.json`, JSON.stringify(doc, null, 2) + "\n");
    console.log(`Wrote posts/${doc.slug}.json`);
  } else throw Error("Use check, save, publish or pull");
}
main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exitCode = 1;
});
