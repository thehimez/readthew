"use server";
import { verifyProof } from "../lib/origin";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { auth, context } from "../lib/db";
import { destination } from "../lib/safe";
export async function act(form: FormData) {
  const { db, user, cfg, member } = await context();
  const next = destination(String(form.get("next") || "/account"));
  if (!db || !user) redirect("/auth/login?next=" + encodeURIComponent(next));
  const u = user.id,
    op = form.get("op"),
    id = form.get("id");
  if (op === "logout") {
    await (await auth()).auth.signOut();
    redirect("/");
  }
  if (!(await db.rpc("throttle", { k: u, maximum: 40 })).data)
    redirect("/account?notice=limit");
  if (op === "unlock") {
    if (
      !member?.library &&
      !verifyProof(
        String(form.get("proof")),
        u,
        String(form.get("origin")),
        String(id),
      )
    )
      redirect("/account?notice=locked");
    const { error } = await db.rpc("unlock_gap", {
      u,
      g: z.uuid().parse(id),
      origin: z.uuid().nullable().parse(form.get("origin")),
    });
    if (error) redirect("/account?notice=locked");
  } else if (op === "bookmark" || op === "follow") {
    const [table, key] =
      op === "bookmark" ? ["bookmarks", "story"] : ["follows", "domain"];
    const record = { user_id: u, [key]: z.string().max(240).parse(id) };
    if (form.has("remove"))
      await db.from(table).delete().match(record).throwOnError();
    else await db.from(table).upsert(record).throwOnError();
    if (form.has("inline")) {
      revalidatePath(next);
      return;
    }
  } else if (op === "interest") {
    await db
      .from("premium_interest")
      .upsert({
        user_id: u,
        plan: z.enum(["Plus", "Pro", "Elite", "Enterprise"]).parse(id),
      })
      .throwOnError();
    redirect("/account?notice=thanks");
  } else if (op === "feedback") {
    await db
      .from("feedback")
      .insert({
        user_id: u,
        message: z.string().trim().min(1).max(3000).parse(form.get("message")),
      })
      .throwOnError();
    redirect("/account?notice=thanks");
  } else if (op === "apply" && cfg.funding && cfg.applications) {
    const line = z.string().trim().min(1).max(2000),
      video = z.url({ protocol: /^https$/, hostname: /^drive\.google\.com$/ });
    const parsed = z
      .object({
        founder: line,
        email: z.email(),
        startup: line,
        website: z.union([z.literal(""), z.url({ protocol: /^https?$/ })]),
        location: line,
        industry: line,
        team: line,
        edge: line,
        use: line,
        deck: z.union([z.literal(""), z.url({ protocol: /^https?$/ })]),
        stage: line,
        problem: line,
        traction: line,
        raise: line,
        intro: video,
        why: video,
        consent: z.literal("on"),
      })
      .refine((x) => x.intro !== x.why)
      .safeParse(Object.fromEntries(form));
    if (!parsed.success) redirect("/funding?notice=invalid");
    await db
      .from("founder_applications")
      .insert({ user_id: u, payload: parsed.data })
      .throwOnError();
    redirect("/tracking");
  }
  redirect(next);
}
