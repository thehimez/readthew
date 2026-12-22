import { createClient } from "@supabase/supabase-js";
import { generated, prepare, domain, filename } from "./schema.ts";
import { assembleFromResearch, generate } from "./generate.ts";
const env = (name: string) => Deno.env.get(name);
const db = createClient(
  env("SUPABASE_URL")!,
  env("SUPABASE_SERVICE_ROLE_KEY")!,
  { auth: { persistSession: false } },
);
const stages = [
  "Input parsing",
  "AI generation",
  "Structured JSON validation",
  "Company matching",
  "Public and premium content separation",
  "Reference processing",
  "Draft persistence",
  "Company asset lookup",
  "Editorial review",
];
export async function processJob(req: Request) {
  if (
    req.method !== "POST" ||
    !env("WORKER_SECRET") ||
    req.headers.get("authorization") !== "Bearer " + env("WORKER_SECRET")
  )
    return new Response(null, { status: 403 });
  const { data, error } = await db.rpc("claim_job");
  if (error) return new Response(null, { status: 500 });
  if (!data) return new Response(null, { status: 204 });
  const { job, input, config } = data;
  const token = job.lease;
  let result = job.output;
  try {
    for (let i = job.stage; i < stages.length; i++) {
      if (i === 0)
        result = {
          headings: input.raw
            .split("\n")
            .filter((x: string) => x.startsWith("#")),
        };
      if (i === 1) {
        // Very large submissions can exceed the provider's structured-output
        // budget even when processed in chunks. Preserve their source content
        // directly instead of retrying the same oversized generation forever.
        if (input.raw.length > 30_000) {
          result = assembleFromResearch(input.raw, input.template);
        } else {
        const selected = config.model || env("CLOUDFLARE_MODEL") || "@cf/openai/gpt-oss-120b";
        const provider = selected.startsWith("@cf/") ? "cloudflare" : "groq";
        const model = selected;
        const credential = provider === "cloudflare" ? env("CLOUDFLARE_API_TOKEN") : env("GROQ_API_KEY");
        if (!credential) throw Error(provider === "cloudflare" ? "Cloudflare API token missing" : "Groq API key missing");
        const prior = result?.ai_checkpoint || { sections: [], matrix: [], usage: [] };
        const generatedResult = await generate(
              input.raw,
              input.template,
              model,
              config.timeout_seconds,
              credential,
              fetch,
              provider,
              env("CLOUDFLARE_ACCOUNT_ID") || "",
              async (checkpoint) => {
                result = { ...(result || {}), ai_checkpoint: checkpoint, generation: { provider, model } };
                const saved = await db.rpc("checkpoint_job", { token, result });
                if (saved.error) throw Error("Could not persist AI generation checkpoint");
              },
              prior,
              async () => {
                const renewed = await db.rpc("checkpoint_job", { token, result: result || {} });
                if (renewed.error) throw Error("Could not renew AI generation lease");
              },
            );
        result = generatedResult;
        result.generation = { provider, model, usage: result.usage || prior.usage || [] };
        prepare(result, input.raw, input.template, job.id);
        }
      }
      if (i === 2) result = generated.parse(result);
      if (i === 3)
        result.companies = result.companies.map((c: { domain: string }) => ({
          ...c,
          domain: domain(c.domain),
        }));
      if (i === 4) result = prepare(result, input.raw, input.template, job.id);
      if (result.generation) result.generation = { ...result.generation };
      if (i === 5)
        for (const item of [result.story, ...result.gaps])
          if (item) generated.shape.gaps.element.parse(item);
      if (i === 7) {
        const report = [];
        for (const c of result.companies) {
          const { data: asset, error } = await db
            .from("company_assets")
            .select("path")
            .eq("domain", c.domain)
            .maybeSingle();
          if (error) throw Error("Asset lookup failed");
          const found =
            asset && (await db.storage.from("logos").exists(asset.path)).data;
          if (asset && !found)
            throw Error("Storage inconsistent for " + filename(c.domain));
          report.push({ filename: filename(c.domain), found: !!found });
        }
        result.report = report;
      }
      const step = await db.rpc("advance_job", {
        token,
          label: stages[i],
        result,
      });
      if (step.error) throw Error("Could not persist " + stages[i]);
    }
    return Response.json({ ok: true });
  } catch (e) {
    const reason =
      e instanceof Error && !["SyntaxError", "ZodError"].includes(e.name)
        ? e.message
        : "Invalid generated JSON";
    await db.rpc("advance_job", {
      token,
      label: "Processing failed",
      failure: reason.slice(0, 250),
    });
    return new Response(null, { status: 503 });
  }
}
