import { createClient } from "@supabase/supabase-js";
import sample from "./sample.json";
async function seed() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  if (
    !/^http:\/\/(localhost|127\.0\.0\.1):54321$/.test(url) ||
    process.env.NODE_ENV === "production"
  )
    throw Error("Local test instance required");
  const db = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY!);
  const { data: owner } = await db
    .from("user_roles")
    .select("user_id")
    .eq("role", "owner")
    .limit(1)
    .single()
    .throwOnError();
  for (const c of sample.companies)
    await db
      .from("companies")
      .upsert({ ...c, visible: true })
      .throwOnError();
  const gaps: string[] = [];
  for (const s of [...sample.stories].sort(
    (a, b) => Number(b.kind === "Gap") - Number(a.kind === "Gap"),
  )) {
    const { data: existing } = await db
      .from("stories")
      .select("id")
      .eq("slug", s.slug)
      .maybeSingle();
    const { data: id } = await db
      .rpc("save_story", {
        u: owner.user_id,
        d: {
          ...s,
          ...s.body,
          id: existing?.id || null,
          status: "draft",
          gaps: s.kind === "Comparison" ? gaps : [],
        },
      })
      .throwOnError();
    if (s.kind === "Gap") gaps.push(id);
    await db
      .from("stories")
      .update({ status: "published", published_at: new Date().toISOString() })
      .eq("id", id)
      .throwOnError();
  }
}
seed().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
