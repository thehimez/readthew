import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";
import { filename } from "../supabase/functions/process-content-jobs/schema";
import { sanitize } from "../lib/svg";
async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  if (
    !/^http:\/\/(localhost|127\.0\.0\.1):54321$/.test(url) ||
    process.env.NODE_ENV === "production"
  )
    throw Error("Only local Supabase on port 54321");
  const db = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY!);
  const bucket = db.storage.from("logos");
  const reset = process.argv.includes("--reset");
  for (const d of ["lumier.ai", "higgsfield.ai", "querio.ai", "metabase.com"]) {
    const name = filename(d),
      path = "fixture/" + name;
    await db
      .from("companies")
      .upsert({
        domain: d,
        name: d.split(".")[0],
        description: "Illustrative test company",
      })
      .throwOnError();
    if (d === "metabase.com") {
      if (reset) {
        const { data } = await db
          .from("company_assets")
          .delete()
          .eq("domain", d)
          .select("path")
          .throwOnError();
        for (const row of data) {
          const { error } = await bucket.remove([row.path]);
          if (error) throw error;
        }
      }
      continue;
    }
    const { error } = await bucket.upload(
      path,
      Buffer.from(sanitize(readFileSync("tests/fixtures/" + name, "utf8"))),
      { contentType: "image/svg+xml", upsert: true },
    );
    if (error) throw error;
    await db
      .from("company_assets")
      .upsert({
        domain: d,
        filename: name,
        path,
        source: "W local fixture",
        rights: "Illustrative only, not an official logo",
      })
      .throwOnError();
  }
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
