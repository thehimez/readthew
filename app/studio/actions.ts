"use server";
import { z } from "zod";
import { redirect } from "next/navigation";
import { revalidatePath, updateTag } from "next/cache";
import { performance } from "node:perf_hooks";
import { staff } from "../../lib/db";
import { sanitize } from "../../lib/svg";
import { isPost, plainRefs, plainSections, postSchema } from "../../lib/post";
import { checks, statuses, planNames } from "../../lib/policy";
import {
  domain,
  filename,
  editorial,
  articleV2Schema,
  kinds,
} from "../../supabase/functions/process-content-jobs/schema";
const text = z.string().trim().min(1).max(4000),
  integer = z.coerce.number().int().min(0).max(10000000);
export async function change(f: FormData) {
  const { db, user, role, cfg } = await staff();
  const op = String(f.get("op")),
    u = user.id;
  if (
    (role === "contributor" && op !== "story") ||
    (role !== "owner" &&
      ![
        "story",
        "company",
        "asset",
        "source",
        "newsletter",
        "submit",
        "retry",
        "delete-job",
        "story-lifecycle",
        "story-lifecycle-bulk",
        "settings-flag",
      ].includes(op))
  )
    throw Error("Forbidden");
  const get = (k: string) => String(f.get(k) ?? "").trim();
  const list = (k: string) =>
    get(k)
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
  const file = f.get("file");
  let tab = get("tab"),
    edit = "";
  try {
    if (!(await db.rpc("throttle", { k: "studio" + u, maximum: 45 })).data)
      throw Error("Rate limit");
    if (op === "story-lifecycle-bulk") {
      if (role === "contributor") throw Error("Forbidden");
      const storyIds = z.array(z.uuid()).min(1).max(100).parse(JSON.parse(get("ids")));
      const operation = z.enum(["trash", "restore", "delete"]).parse(get("lifecycle"));
      const rpcName = operation === "trash" ? "studio_trash_story" : operation === "restore" ? "studio_restore_story" : "studio_delete_story";
      for (const storyId of storyIds) await db.rpc(rpcName, { p_story: storyId, p_actor: u }).throwOnError();
      tab = operation === "restore" ? "Trash" : operation === "delete" ? "Trash" : "Content";
    } else if (op === "story-lifecycle") {
      if (role === "contributor") throw Error("Forbidden");
      const storyId = z.uuid().parse(get("id"));
      const operation = z.enum(["trash", "restore", "delete", "version", "duplicate"]).parse(get("lifecycle"));
      if (operation === "trash") await db.rpc("studio_trash_story", { p_story: storyId, p_actor: u }).throwOnError();
      if (operation === "restore") await db.rpc("studio_restore_story", { p_story: storyId, p_actor: u }).throwOnError();
      if (operation === "delete") await db.rpc("studio_delete_story", { p_story: storyId, p_actor: u }).throwOnError();
      if (operation === "version") await db.rpc("studio_save_version", { p_story: storyId, p_actor: u, p_reason: get("reason") || "Manual save" }).throwOnError();
      if (operation === "duplicate") edit = (await db.rpc("studio_duplicate_story", { p_story: storyId, p_actor: u }).throwOnError()).data;
      tab = operation === "version" ? "Editor" : "Content";
      if (operation !== "duplicate") edit = storyId;
    } else if (op === "story") {
      const status = z
        .enum(["draft", "review", "scheduled", "published", "archived"])
        .parse(get("status"));
      const id = get("id") ? z.uuid().parse(get("id")) : null;
      // Studio can't edit a block post's body, so it always keeps the stored one.
      const stored = id ? (await db.from("story_article_v2").select("payload").eq("story", id).maybeSingle().throwOnError()).data?.payload : null;
      const post = isPost(stored) ? postSchema.parse(stored) : null;
      const parsed = editorial.parse({
        ...Object.fromEntries(f),
        tags: list("tags"),
        sections: post ? plainSections(post) : JSON.parse(get("sections")),
        matrix: post ? [] : JSON.parse(get("matrix")),
        refs: post ? plainRefs(post) : JSON.parse(get("refs")),
        article_v2: undefined,
      });
      const articleV2Text = post ? "" : get("article_v2");
      const articleV2 = articleV2Text
        ? articleV2Schema.parse(JSON.parse(articleV2Text))
        : null;
      if (articleV2) {
        const validSources = new Set(parsed.refs.map((_, i) => `ref-${i + 1}`));
        const sourceIds = (value: unknown): string[] => {
          if (Array.isArray(value)) return value.flatMap(sourceIds);
          if (!value || typeof value !== "object") return [];
          const record = value as Record<string, unknown>;
          return [
            ...(Array.isArray(record.source_ids) ? record.source_ids.filter((x): x is string => typeof x === "string") : []),
            ...Object.entries(record).filter(([key]) => key !== "source_ids").flatMap(([, child]) => sourceIds(child)),
          ];
        };
        if (sourceIds(articleV2).some((sourceId) => !validSources.has(sourceId)))
          throw Error("Article V2 contains a citation that is missing from its references");
      }
      const approved = checks.every((_, i) => f.has("check" + i));
      const existingStory = id ? (await db.from("stories").select("status").eq("id",id).single().throwOnError()).data : null;
      const publishNow = ["scheduled", "published"].includes(status) && (existingStory?.status !== "published" || f.has("publish_update"));
      if (publishNow && !approved)
        throw Error("Complete the review checklist");
      let cover = id
        ? (await db.from("stories").select("cover").eq("id", id).single()).data
            ?.cover
        : null;
      if (f.has("clear")) cover = null;
      if (file instanceof File && file.size) {
        if (
          file.size > 3500000 ||
          !["image/png", "image/jpeg", "image/webp"].includes(file.type)
        )
          throw Error("Invalid cover");
        const bytes = Buffer.from(await file.arrayBuffer());
        if (
          ![
            bytes.toString("hex", 0, 8) === "89504e470d0a1a0a",
            bytes.toString("hex", 0, 3) === "ffd8ff",
            bytes.toString("ascii", 0, 4) === "RIFF" &&
              bytes.toString("ascii", 8, 12) === "WEBP",
          ].some(Boolean)
        )
          throw Error("Invalid image");
        cover = crypto.randomUUID();
        const upload = await db.storage
          .from("covers")
          .upload(cover, bytes, { contentType: file.type });
        if (upload.error) throw Error("Upload failed");
      }
      const d = {
        ...parsed,
        article_v2: articleV2,
        id,
        cover,
        domains: [...new Set(list("domains").map(domain))],
        slug: z
          .string()
          .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/)
          .parse(get("slug")),
        gaps: z.array(z.uuid()).parse(f.getAll("gaps")),
        status: existingStory?.status === "published" && status === "published" && !f.has("publish_update") ? "draft" : status,
        approved,
        published_at:
          status === "scheduled"
            ? new Date(get("published_at")).toISOString()
            : null,
        featured: f.has("featured"),
      };
      if (existingStory?.status === "published" && status === "published" && !f.has("publish_update")) {
        d.status = "draft";
        d.published_at = null;
      }
      if (id) await db.rpc("studio_save_version", { p_story: id, p_actor: u, p_reason: "Before editor save" }).throwOnError();
      const { data } = await db.rpc("save_story", { d, u }).throwOnError();
      edit = data;
      tab = "Editor";
    } else if (op === "submit") {
      const submission = z.object({
        request_id: z.uuid().optional(),
        raw: z.string().trim().min(10).max(120000),
        template: z.enum(["Auto", ...kinds]),
      }).parse({
        request_id: get("request_id") || undefined,
        raw: f.get("raw"),
        template: get("template"),
      });
      const request_id = submission.request_id || crypto.randomUUID();
      await db
        .rpc("submit_research", {
          u,
          request_id,
          raw_text: submission.raw,
          format: submission.template,
        })
        .throwOnError();
      tab = "Generation queue";
      edit = request_id;
    } else if (op === "retry") {
      await db
        .rpc("retry_job", { jid: z.uuid().parse(get("id")) })
        .throwOnError();
    } else if (op === "delete-job") {
      if (role !== "owner" && role !== "editor") throw Error("Forbidden");
      const deleteRelated = f.get("delete_related") === "on";
      if (f.has("delete_related") && !["on", ""].includes(String(f.get("delete_related")))) throw Error("Invalid deletion option");
      const { data } = await db
        .rpc("delete_generation_job", {
          p_job_id: z.uuid().parse(get("id")),
          p_delete_related: deleteRelated,
          p_actor_id: u,
        })
        .throwOnError();
      const coverPaths = Array.isArray(data?.cover_paths)
        ? data.cover_paths.filter((path: unknown): path is string => typeof path === "string")
        : [];
      if (coverPaths.length) {
        const { error } = await db.storage.from("covers").remove(coverPaths);
        if (error) console.error("Could not remove unreferenced cover files", error.message);
      }
      tab = "Generation queue";
      edit = "";
    } else if (op === "company") {
      await db
        .from("companies")
        .upsert({
          name: text.parse(get("name")),
          domain: domain(get("domain")),
          category: get("category"),
          description: get("description"),
          visible: f.has("visible"),
        })
        .throwOnError();
    } else if (op === "asset") {
      const d = domain(get("domain")),
        name = filename(d),
        path = crypto.randomUUID() + "/" + name;
      if (!(file instanceof File) || file.size > 500000 || !file.size)
        throw Error("Choose an SVG under 500KB");
      const source = text.parse(get("source")),
        rights = text.parse(get("rights"));
      const { error } = await db.storage
        .from("logos")
        .upload(path, Buffer.from(sanitize(await file.text())), {
          contentType: "image/svg+xml",
        });
      if (error) throw Error("Upload failed");
      await db
        .from("company_assets")
        .upsert({ domain: d, filename: name, path, source, rights })
        .throwOnError();
      await db.rpc("refresh_assets").throwOnError();
    } else if (op === "source") {
      let evidence = null;
      if (file instanceof File && file.size) {
        if (file.size > 1000000 || file.type !== "application/pdf")
          throw Error("PDF under 1MB required");
        evidence = crypto.randomUUID() + ".pdf";
        const { error } = await db.storage
          .from("evidence")
          .upload(evidence, file);
        if (error) throw Error("Evidence upload failed");
      }
      await db
        .from("sources")
        .insert({
          title: text.parse(get("title")),
          url: z.url({ protocol: /^https?$/ }).parse(get("url")),
          notes: get("notes"),
          evidence,
        })
        .throwOnError();
    } else if (op === "newsletter") {
      await db
        .from("newsletter")
        .insert({
          subject: text.parse(get("subject")),
          body: text.parse(get("body")),
        })
        .throwOnError();
    } else if (op === "settings") {
      if (role !== "owner") throw Error("Forbidden");
      const patch: Record<string, string | number | boolean> = {};
      if (f.has("timezone")) {
        new Intl.DateTimeFormat("en", { timeZone: get("timezone") });
        patch.timezone = get("timezone");
      }
      if (f.has("delay_days")) patch.delay_days = integer.parse(get("delay_days"));
      if (f.has("timeout_seconds")) patch.timeout_seconds = z.coerce.number().int().min(5).max(45).parse(get("timeout_seconds"));
      if (f.has("retries")) patch.retries = z.coerce.number().int().min(0).max(6).parse(get("retries"));
      if (f.has("model")) patch.model = z.enum(["@cf/openai/gpt-oss-120b", "@cf/openai/gpt-oss-20b", "openai/gpt-oss-120b", "openai/gpt-oss-20b"]).parse(get("model"));
      if (!Object.keys(patch).length) throw Error("No settings were submitted");
      await db.from("platform_settings").update(patch).eq("id", true).throwOnError();
    } else if (op === "settings-flag") {
      if (role !== "owner") throw Error("Forbidden");
      const key = z.enum(["funding", "applications", "pricing", "index_articles", "index_gaps", "ai_enabled", "fallback", "articles_login", "gaps_login", "restrictions", "payments"]).parse(get("key"));
      const value = z.enum(["true", "false"]).parse(get("value")) === "true";
      if (key === "payments" && value && cfg.demo) throw Error("Payments stay disabled while demo mode is active");
      await db.from("platform_settings").update({ [key]: value }).eq("id", true).throwOnError();
    } else if (op === "plan") {
      const plan = z.enum(planNames).parse(get("id"));
      if (plan === "Enterprise") throw Error("Configure an organization");
      await db
        .from("plans")
        .update({
          monthly:
            plan === "Elite"
              ? null
              : plan === "Free"
                ? 0
                : integer.parse(get("monthly")),
          annual: plan === "Free" ? 0 : integer.parse(get("annual")),
          credits: integer.parse(get("credits")),
          hours: plan === "Elite" ? null : integer.parse(get("hours")),
          library: f.has("library"),
        })
        .eq("id", plan)
        .throwOnError();
    } else if (op === "role") {
      const user_id = z.uuid().parse(get("user_id"));
      if (user_id === u) throw Error("Cannot change your own role");
      if (get("role") === "reader")
        await db
          .from("user_roles")
          .delete()
          .eq("user_id", user_id)
          .throwOnError();
      else
        await db
          .from("user_roles")
          .upsert({
            user_id,
            role: z.enum(["owner", "editor", "contributor"]).parse(get("role")),
          })
          .throwOnError();
    } else if (op === "subscription") {
      if (role !== "owner") throw Error("Forbidden");
      const user_id = z.uuid().parse(get("user_id"));
      const plan = z.enum(["Free", "Plus", "Pro", "Elite"]).parse(get("plan"));
      if (plan === "Free") {
        await db.from("subscriptions").delete().eq("user_id", user_id).throwOnError();
      } else {
        const expiryText = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).parse(get("expires_at"));
        const expires_at = new Date(`${expiryText}T23:59:59.999Z`);
        if (Number.isNaN(expires_at.getTime()) || expires_at <= new Date()) throw Error("Choose a future expiry date");
        await db.from("subscriptions").upsert({ user_id, plan, expires_at: expires_at.toISOString(), provider_reference: null }).throwOnError();
      }
      await db.from("organization_members").delete().eq("user_id", user_id).throwOnError();
    } else if (op === "founder") {
      await db
        .rpc("update_founder", {
          a: z.uuid().parse(get("id")),
          st: z.enum(statuses).parse(get("status")),
          msg: get("message"),
          u,
        })
        .throwOnError();
    } else if (op === "organization") {
      await db
        .from("organizations")
        .insert({
          name: text.parse(get("name")),
          credits: integer.parse(get("credits")),
          unlimited: f.has("unlimited"),
          expires_at: new Date(get("expires_at")).toISOString(),
        })
        .throwOnError();
    } else if (op === "assign") {
      await db
        .from("organization_members")
        .upsert({
          user_id: z.uuid().parse(get("user_id")),
          organization_id: z.uuid().parse(get("organization_id")),
        })
        .throwOnError();
    } else throw Error("Unknown operation");
    if (op !== "delete-job")
      await db
        .from("audit_logs")
        .insert({
          actor: u,
          action: op,
          subject: get("id") || get("domain") || get("user_id"),
        });
  } catch (e) {
    const reason =
      e instanceof SyntaxError
        ? "Invalid JSON"
        : e instanceof z.ZodError
          ? "Check fields: " + e.issues.map((x) => x.path.join(".")).join(", ")
          : e instanceof Error
            ? e.message
            : "Check fields, linked records, slug and permissions";
    redirect(
      "/studio?" +
        new URLSearchParams({
          tab,
          id: get("id"),
          section: get("section"),
          error: reason.slice(0, 180),
        }),
    );
  }
  const status = op === "delete-job"
    ? get("delete_related") === "on" ? "related-deleted" : "history-only"
    : op === "story-lifecycle" ? get("lifecycle") : get("status");
  if (["story", "story-lifecycle", "story-lifecycle-bulk"].includes(op)) {
    updateTag("public-editorial");
    revalidatePath("/sitemap.xml");
  }
  if (["company", "asset"].includes(op)) {
    updateTag("public-editorial");
    updateTag("public-assets");
  }
  if (["settings", "settings-flag"].includes(op)) updateTag("launch-settings");
  redirect("/studio?" + new URLSearchParams({ tab, id: edit, section: get("section"), saved: "1", status, operation: op }));
}

export async function changeMode(demo: boolean) {
  const started = performance.now();
  const { db, role } = await staff();
  if (role !== "owner") throw Error("Forbidden");
  if (typeof demo !== "boolean") throw Error("Invalid mode");
  const { error } = await db
    .from("platform_settings")
    .update({ demo, ...(demo ? { payments: false } : {}) })
    .eq("id", true);
  if (error) return { ok: false as const, persisted: false, message: "Could not save the launch mode. The previous mode is still active." };
  const { data: persisted, error: readError } = await db.from("platform_settings").select("demo,payments").eq("id", true).single();
  if (readError || persisted?.demo !== demo || (demo && persisted.payments)) return { ok: false as const, persisted: true, message: "The mode update was sent, but its saved state could not be verified. Refresh Studio before trying again." };
  updateTag("public-editorial");
  updateTag("public-assets");
  updateTag("launch-settings");
  revalidatePath("/");
  revalidatePath("/discover");
  revalidatePath("/comparisons");
  revalidatePath("/articles/[id]", "page");
  revalidatePath("/gaps/[id]", "page");
  revalidatePath("/studio");
  if (process.env.PERFORMANCE_LOGS === "1") console.info("[perf]", JSON.stringify({ area: "mode_change", duration_ms: Math.round((performance.now() - started) * 10) / 10, demo, persisted: true }));
  return { ok: true as const, demo: persisted.demo, payments: persisted.payments };
}
