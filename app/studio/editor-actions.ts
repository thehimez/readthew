"use server";
import { revalidatePath, updateTag } from "next/cache";
import { z } from "zod";
import { staff } from "../../lib/db";
import type { Problem } from "../../lib/json-check";
import { plainRefs, plainSections } from "../../lib/post";
import { readDocument } from "../../lib/story-document";

const DRAFT = "Unpublished changes";
const input = z.object({
  id: z.uuid().nullable(),
  base: z.string().nullable(),
  text: z.string().max(1000000),
  mode: z.enum(["save", "review", "publish", "unpublish", "discard"]),
});
export type SaveResult = { ok: true; id: string; message: string } | { ok: false; problems: Problem[] };
const fail = (message: string, line = 0): SaveResult => ({ ok: false, problems: [{ line, message }] });

export async function saveStory(raw: z.infer<typeof input>): Promise<SaveResult> {
  const { db, user, role } = await staff();
  const u = user.id;
  const parsedInput = input.safeParse(raw);
  if (!parsedInput.success) return fail("This request isn't valid. Reload the page and try again.");
  const { id, base, text, mode } = parsedInput.data;
  if (role === "contributor" && !["save", "review"].includes(mode)) return fail("Only editors can do this.");
  try {
    if (!(await db.rpc("throttle", { k: "studio" + u, maximum: 45 })).data) return fail("Too many saves in a short time. Wait a minute and try again.");
    const old = id ? (await db.from("stories").select("id,status,kind,cover,notes,featured,author,updated_at").eq("id", id).maybeSingle().throwOnError()).data : null;
    if (id && !old) return fail("This story no longer exists.");
    if (old && role === "contributor" && old.author !== u) return fail("You can only edit your own stories.");
    const dropDraft = async () => { if (id) await db.from("story_versions").delete().eq("story", id).eq("reason", DRAFT).throwOnError(); };
    if (mode === "discard") {
      await dropDraft();
      return { ok: true, id: id!, message: "Unpublished changes removed" };
    }
    if (old && base && Date.parse(old.updated_at) !== Date.parse(base))
      return fail("This story was changed somewhere else since you opened it. Copy your code, reload the page, then paste it back.");
    const live = !!old && ["published", "scheduled"].includes(old.status);
    if (mode === "unpublish") {
      if (!live) return fail("This story isn't live.");
      await db.rpc("studio_save_version", { p_story: id, p_actor: u, p_reason: "Before unpublishing" }).throwOnError();
      await db.from("stories").update({ status: "draft", published_at: null, updated_at: new Date().toISOString() }).eq("id", id).throwOnError();
      await db.from("audit_logs").insert({ actor: u, action: "story_unpublish", subject: id }).throwOnError();
      refresh();
      return { ok: true, id: id!, message: "Taken off the site. It's now a draft" };
    }
    const read = readDocument(text);
    if (!read.ok) return read;
    const { type, doc } = read.story;
    const kind = type === "post" ? "Perspective" : doc.kind;
    if (old && old.kind !== kind) return fail(`This story's type is ${old.kind} and can't be changed.`, 1);
    // A live story stays as it is until Publish, so its edits wait beside it.
    if (live && mode === "save") {
      await dropDraft();
      const last = (await db.from("story_versions").select("version_number").eq("story", id).order("version_number", { ascending: false }).limit(1).maybeSingle().throwOnError()).data;
      await db.from("story_versions").insert({ story: id, version_number: (last?.version_number || 0) + 1, actor: u, reason: DRAFT, snapshot: { text, base: old.updated_at } }).throwOnError();
      return { ok: true, id: id!, message: "Saved. Readers still see the old version until you publish" };
    }
    const status = mode === "publish" ? "published" : mode === "review" ? "review" : old?.status || "draft";
    const shared = { id, cover: old?.cover ?? null, status, approved: mode === "publish", published_at: null };
    const { post, companies = [], ...details } = type === "post" ? doc : { ...doc, post: null, companies: [] };
    if (old) await db.rpc("studio_save_version", { p_story: id, p_actor: u, p_reason: "Before editor save" }).throwOnError();
    const { data } = await db.rpc("save_story", {
      u,
      d: post
        ? { ...details, ...shared, kind, domains: [...new Set(companies)], gaps: [], matrix: [], notes: old?.notes ?? "", featured: old?.featured ?? false, sections: plainSections(post), refs: plainRefs(post), article_v2: post }
        : { ...details, ...shared, domains: "domains" in details ? [...new Set(details.domains)] : [] },
    }).throwOnError();
    await dropDraft();
    refresh();
    return { ok: true, id: data, message: mode === "publish" ? "Published. Readers can see it now" : mode === "review" ? "Sent for review" : "Draft saved" };
  } catch (e) {
    const message = e && typeof e === "object" && "message" in e ? String(e.message) : "";
    console.error("[studio-editor] save failed", { message: message.slice(0, 200) });
    if (/stories_slug_key|Reserved slug/.test(message)) return fail("Another story already uses this slug. Choose a different one.");
    if (/Missing SVG/.test(message)) return fail("A company in this story has no logo yet. Add it in Library first.");
    if (/story_companies/.test(message)) return fail("A company in this story isn't in your Library yet.");
    if (/Forbidden/.test(message)) return fail("You don't have permission to do this.");
    if (/Restore story/.test(message)) return fail("This story is in Trash. Restore it first.");
    return fail("It could not be saved. Your code is still here, so please try again.");
  }
}
function refresh() {
  updateTag("public-editorial");
  revalidatePath("/sitemap.xml");
}
