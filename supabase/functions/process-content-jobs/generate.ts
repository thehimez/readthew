import { z } from "zod";
import { generated, domain } from "./schema.ts";
import { gapLines, sections } from "./compact.ts";
import { researchSegmentPromptV2 } from "./prompts/research-segment-v2.ts";
const responseSchema = z.object({ text: z.string(), matrix: z.array(z.array(z.string())), label: z.enum(["Fact", "Company claim", "Opinion", "Unverified"]), source_ids: z.array(z.string()) });
const section = (raw: string, name: string) =>
  sections(raw).find((s) => s.name === name)?.text || "";
const gapReferences = (raw: string) => Array.from(section(raw, "Gap References").matchAll(/^\[(G\d+)\]\s*([^\n]+)\s*\n(https?:\/\/\S+)/gm), (m) => ({ id: m[1], title: m[2].trim(), url: m[3].replace(/[.,;]+$/, "") }));
const storyFormat = (raw: string, template: string) =>
  template === "Auto"
    ? sections(raw)
        .find((s) => s.name.startsWith("Recommended Story Format"))
        ?.text.split("\n")[0]
        .trim() || ""
    : template;
export async function generate(
  raw: string,
  template: string,
  model: string,
  seconds: number,
  apiKey: string,
  send: typeof fetch = fetch,
  provider = "groq",
  accountId = "",
  checkpoint: (value: unknown) => Promise<void> = async () => {},
  initial: { sections: unknown[]; matrix: string[][]; usage?: unknown[]; completed_chunks?: number } = { sections: [], matrix: [] },
  heartbeat: () => Promise<void> = async () => {},
) {
  const title = section(raw, "Title").split("\n")[0].trim();
  const summary = section(raw, "Short Description").split("\n")[0].trim();
  const companyRows = section(raw, "Companies")
    .split("\n")
    .map((line) => line.match(/^\s*([^|\n]+)\|\s*(https?:\/\/\S+)/))
    .filter((x): x is RegExpMatchArray => !!x);
  const companies = companyRows.map((m) => ({
    name: m[1].trim(),
    domain: domain(m[2]),
  }));
  if (!title || !summary || !companies.length)
    throw Error("Missing title, summary or company website");
  const format = storyFormat(raw, template);
  const kind =
    format === "Startup Breakdown"
      ? "Breakdown"
      : format === "Comparison"
        ? "Comparison"
        : format === "Perspective"
          ? "Perspective"
          : "Breakdown";
  const refs = Array.from(
    section(raw, "References").matchAll(/https?:\/\/[^\s)]+/g),
    (m) => ({
      title: new URL(m[0]).hostname,
      url: m[0].replace(/[.,;]+$/, ""),
    }),
  );
  const endpoint = provider === "cloudflare"
    ? `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/v1/chat/completions`
    : "https://api.groq.com/openai/v1/chat/completions";
  const excluded = new Set(["Recommended Story Format", "Title", "Short Description", "Companies", "Market Gaps", "Gap References", "References", "Verification Required"]);
  const chunks: string[] = [];
  let current = "";
  for (const part of sections(raw).filter((entry) => !excluded.has(entry.name))) {
    const value = `# ${part.name}\n${part.text}`;
    if (current && current.length + value.length > 900) { chunks.push(current); current = ""; }
    if (value.length <= 900) current += (current ? "\n\n" : "") + value;
    else {
      let rest = value;
      while (rest.length) { let end = Math.min(900, rest.length); const boundary = rest.lastIndexOf("\n", end); if (boundary > 450) end = boundary; chunks.push(rest.slice(0, end)); rest = rest.slice(end); }
    }
  }
  if (current) chunks.push(current);
  const collected = { sections: initial.sections as { id?: string; source_ids?: string[]; heading: string; text: string; label: "Fact" | "Company claim" | "Opinion" | "Unverified" }[], matrix: initial.matrix };
  const usage = Array.isArray(initial.usage) ? initial.usage as Record<string, unknown>[] : [];
  for (let index = initial.completed_chunks || 0; index < chunks.length; index++) {
  let response: Response | undefined;
  for (let attempt = 0; attempt < 4; attempt++) {
  await heartbeat();
  response = await send(
    endpoint,
    {
      method: "POST",
      headers: {
        Authorization: "Bearer " + apiKey,
        "Content-Type": "application/json",
      },
      signal: AbortSignal.timeout(seconds * 1000),
      body: JSON.stringify({
        model,
        temperature: 0,
        max_tokens: 1024,
        response_format: {
          type: "json_schema",
          json_schema: {
            name: "editorial_segment",
            strict: true,
            schema: {
              type: "object",
              properties: {
                text: { type: "string" },
                matrix: { type: "array", items: { type: "array", items: { type: "string" } } },
                label: { type: "string", enum: ["Fact", "Company claim", "Opinion", "Unverified"] },
                source_ids: { type: "array", items: { type: "string" } },
              },
              required: ["text", "matrix", "label", "source_ids"],
              additionalProperties: false,
            },
          },
        },
        messages: [
          {
            role: "system",
            content: researchSegmentPromptV2 + " Segment " + (index + 1) + " of " + chunks.length,
          },
          { role: "user", content: chunks[index] },
        ],
      }),
    },
  );
  if (response.ok || ![408, 429, 500, 502, 503, 504].includes(response.status) || attempt === 3) break;
  await heartbeat();
  await new Promise((resolve) => setTimeout(resolve, Math.min(8000, 500 * 2 ** attempt)));
  }
  if (!response) throw Error("AI provider request failed before response");
  if (!response.ok) {
    const detail = await response.json().catch(() => null);
    throw Error(
      (provider === "cloudflare" ? "Cloudflare" : "Groq") + " HTTP " +
        response.status +
        ": " +
      String(detail?.error?.message || "Request failed").slice(0, 180),
    );
  }
  const payload = await response.json();
  if (payload.usage) usage.push(payload.usage);
  const choice = payload.choices?.[0];
  if (choice?.finish_reason === "length") throw Error("AI response exceeded output token budget; retry with smaller source chunks");
  if (!choice?.message?.content)
    throw Error(`AI response has no content (finish_reason=${choice?.finish_reason || "unknown"})`);
  const output = responseSchema.parse(JSON.parse(choice.message.content));
  if (output.text.trim()) collected.sections.push({ id: `claim-${index + 1}`, source_ids: output.source_ids, heading: chunks[index].split("\n")[0].replace(/^#\s*/, "Source detail"), text: output.text, label: output.label });
  if (output.matrix.length) collected.matrix = output.matrix;
  await checkpoint({ sections: collected.sections, matrix: collected.matrix, usage, completed_chunks: index + 1 });
  }
  const output = { sections: collected.sections, matrix: collected.matrix };
  const category = /analytics|software|saas|intelligence/i.test(title)
    ? "SaaS"
    : "AI";
  const notes = section(raw, "Verification Required").slice(0, 1800);
  const story = {
    title,
    summary,
    kind,
    category,
    tags: [category],
    seo_title: title,
    seo_description: summary.slice(0, 160),
    notes,
    sections: collected.sections,
    refs,
    matrix: output.matrix,
  };
  const gapRefs = gapReferences(raw);
  const gaps = gapLines(raw).map((line, i) => ({
    title: category + " · Market gap " + (i + 1),
    summary:
      "An opportunity to investigate from W’s " + category + " coverage.",
    kind: "Gap" as const,
    category,
    tags: [category],
    seo_title: category + " · Market gap " + (i + 1),
    seo_description:
      "An opportunity to investigate from W’s " + category + " coverage.",
    notes:
      "Source text copied from submitted research. Verify before publication.",
    sections: [
      { heading: "Opportunity", text: line, label: "Unverified" as const },
    ],
    refs: gapRefs.filter((ref) => new RegExp(`\\[${ref.id}(?:[–-]\\d+)?\\]`).test(line)).map(({ title, url }) => ({ title, url })),
    matrix: [],
  }));
  const parsed = generated.parse({ companies, story, gaps });
  return { ...parsed, usage };
}

export function assembleFromResearch(raw: string, template: string) {
  const title = section(raw, "Title").split("\n")[0].trim();
  const summary = section(raw, "Short Description").split("\n")[0].trim();
  const companyRows = section(raw, "Companies")
    .split("\n")
    .map((line) => line.match(/^\s*([^|\n]+)\|\s*(https?:\/\/\S+)/))
    .filter((x): x is RegExpMatchArray => !!x);
  const companies = companyRows.map((m) => ({
    name: m[1].trim(),
    domain: domain(m[2]),
  }));
  if (!title || !summary || !companies.length)
    throw Error("Missing title, summary or company website");
  const format = storyFormat(raw, template);
  const kind =
    format === "Startup Breakdown"
      ? "Breakdown"
      : format === "Comparison"
        ? "Comparison"
        : format === "Perspective"
          ? "Perspective"
          : "Breakdown";
  const category = /analytics|software|saas|intelligence/i.test(title)
    ? "SaaS"
    : "AI";
  const excluded = new Set([
    "Recommended Story Format",
    "Title",
    "Short Description",
    "Companies",
    "Market Gaps",
    "Gap References",
    "References",
    "Verification Required",
    "Competitive Comparison",
  ]);
  const storySections = sections(raw)
    .filter((s) => !excluded.has(s.name) && s.text)
    .map((s) => ({
      heading: s.name,
      text: s.text,
      label: "Unverified" as const,
    }));
  const matrix = section(raw, "Competitive Comparison")
    .split("\n")
    .filter((s) => /^\|/.test(s.trim()) && !/^\|[- :|]+\|?$/.test(s.trim()))
    .map((s) =>
      s
        .split("|")
        .slice(1, -1)
        .map((x) => x.trim()),
    );
  const refs = Array.from(
    section(raw, "References").matchAll(/https?:\/\/[^\s)]+/g),
    (m) => ({
      title: new URL(m[0]).hostname,
      url: m[0].replace(/[.,;]+$/, ""),
    }),
  );
  const story = {
    title,
    summary,
    kind,
    category,
    tags: [category],
    seo_title: title,
    seo_description: summary.slice(0, 160),
    notes:
      "Model output exceeded validation limits. This draft was assembled directly from the original research. Verify every claim, source and section before publishing.\n" +
      section(raw, "Verification Required").slice(0, 1600),
    sections: storySections,
    refs,
    matrix,
  };
  const gaps = gapLines(raw).map((line, i) => ({
    title: category + " · Market gap " + (i + 1),
    summary:
      "An opportunity to investigate from W’s " + category + " coverage.",
    kind: "Gap" as const,
    category,
    tags: [category],
    seo_title: category + " · Market gap " + (i + 1),
    seo_description:
      "An opportunity to investigate from W’s " + category + " coverage.",
    notes: "Copied from submitted research. Verify before publication.",
    sections: [
      { heading: "Opportunity", text: line, label: "Unverified" as const },
    ],
    refs: [],
    matrix: [],
  }));
  return generated.parse({ companies, story, gaps });
}
