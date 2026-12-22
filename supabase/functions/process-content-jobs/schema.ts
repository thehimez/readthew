import { z } from "zod";
import { gapLines, sections as researchSections } from "./compact.ts";
export function domain(input: string) {
  const url = new URL(/^https?:\/\//i.test(input) ? input : "https://" + input);
  const host = url.hostname
    .toLowerCase()
    .replace(/^www\./, "")
    .replace(/\.$/, "");
  if (
    url.username ||
    url.password ||
    !/^([a-z\d](?:[a-z\d-]*[a-z\d])?\.)+[a-z]{2,63}$/.test(host) ||
    host.length > 240
  )
    throw Error("Invalid official domain");
  return host;
}
export const filename = (d: string) => domain(d).replaceAll(".", "-") + ".svg";
export const kinds = ["Comparison", "Breakdown", "Perspective", "Gap"] as const;
const bodySchemaBase = z.object({
  sections: z
    .array(
      z.object({
        id: z.string().optional(),
        source_ids: z.array(z.string()).optional(),
        heading: z.string(),
        text: z.string().min(1),
        label: z.enum(["Fact", "Company claim", "Opinion", "Unverified"]),
      }),
    )
    .min(1),
  refs: z
    .array(
      z.object({
        id: z.string().optional(),
        title: z.string(),
        url: z.url({ protocol: /^https?$/ }),
        published_at: z.string().optional(),
        type: z.enum(["company", "investor", "customer", "press", "research", "other"]).optional(),
        verification_state: z.enum(["unreviewed", "reviewed", "broken"]).default("unreviewed"),
        claim_ids: z.array(z.string()).default([]),
      }),
    )
    .default([]),
  matrix: z.array(z.array(z.string())).default([]),
});
const evidence = z.object({ source_ids: z.array(z.string().min(1)).default([]), status: z.enum(["supported", "company_reported", "investor_reported", "customer_reported", "opinion", "unverified"]).default("unverified") });
export const articleV2Schema = z.object({
  version: z.literal(2),
  claims: z.array(z.object({ id: z.string(), text: z.string().min(1), classification: z.enum(["independently_supported", "company_reported", "investor_reported", "customer_reported", "editorial_opinion", "unverified"]), verification_status: z.enum(["unreviewed", "reviewed", "needs_review"]).default("unreviewed"), ...evidence.shape })).default([]),
  quick_read: z.object({ title: z.string().max(120).optional(), takeaways: z.array(z.object({ id: z.string(), title: z.string().max(140), text: z.string().max(600), ...evidence.shape })).max(5).default([]) }).default({ takeaways: [] }),
  company_profiles: z.array(z.object({ id: z.string(), domain: z.string(), name: z.string(), description: z.string().optional(), founded: z.string().nullable().optional(), founders: z.array(z.object({ id: z.string(), name: z.string(), role: z.string().optional(), bio: z.string().optional(), ...evidence.shape })).default([]), business_model: z.string().optional(), metrics: z.array(z.object({ id: z.string(), label: z.string(), value: z.string(), unit: z.string().optional(), date: z.string().optional(), ...evidence.shape })).default([]), ...evidence.shape })).default([]),
  comparison_dimensions: z.array(z.object({ id: z.string(), category: z.enum(["Essentials", "Technology", "Business", "Evidence"]), label: z.string(), values: z.array(z.string()).min(1).max(4), ...evidence.shape })).default([]),
  pricing: z.object({ currency: z.string().min(3).max(5), period: z.string().min(1).max(40), entries: z.array(z.object({ id: z.string(), company_id: z.string(), label: z.string(), amount: z.number().nonnegative(), unit: z.string(), ...evidence.shape })).min(1) }).optional(),
  timeline: z.array(z.object({ id: z.string(), date: z.string(), title: z.string(), detail: z.string().optional(), company_id: z.string().optional(), ...evidence.shape })).default([]),
  advantages: z.array(z.object({ id: z.string(), company_id: z.string(), title: z.string(), detail: z.string(), ...evidence.shape })).default([]),
  customer_problems: z.array(z.object({ id: z.string(), title: z.string(), detail: z.string(), company_id: z.string().optional(), ...evidence.shape })).default([]),
  future_scenarios: z.array(z.object({ id: z.string(), title: z.string(), detail: z.string(), ...evidence.shape })).default([]),
  perspective: z.object({ title: z.string().optional(), text: z.string(), ...evidence.shape }).optional(),
  visualizations: z.array(z.discriminatedUnion("type", [
    z.object({ id: z.string(), type: z.literal("horizontal_bar_chart"), title: z.string(), unit: z.string().optional(), points: z.array(z.object({ id: z.string(), label: z.string(), value: z.number(), ...evidence.shape })).min(1) }),
    z.object({ id: z.string(), type: z.literal("line_chart"), title: z.string(), unit: z.string().optional(), points: z.array(z.object({ id: z.string(), label: z.string(), value: z.number(), ...evidence.shape })).min(2) }),
    z.object({ id: z.string(), type: z.literal("donut_chart"), title: z.string(), unit: z.string().optional(), segments: z.array(z.object({ id: z.string(), label: z.string(), value: z.number().nonnegative(), ...evidence.shape })).min(2) }),
    z.object({ id: z.string(), type: z.literal("workflow_diagram"), title: z.string(), steps: z.array(z.object({ id: z.string(), label: z.string(), detail: z.string().optional(), ...evidence.shape })).min(2) }),
  ])).default([]),
  components: z.array(z.discriminatedUnion("type", [
    z.object({ id: z.string(), type: z.literal("metric_cards"), metric_ids: z.array(z.string()) }),
    z.object({ id: z.string(), type: z.literal("timeline"), event_ids: z.array(z.string()) }),
    z.object({ id: z.string(), type: z.literal("comparison_matrix"), dimension_ids: z.array(z.string()) }),
    z.object({ id: z.string(), type: z.literal("advantage_cards"), advantage_ids: z.array(z.string()) }),
    z.object({ id: z.string(), type: z.literal("problem_cards"), problem_ids: z.array(z.string()) }),
    z.object({ id: z.string(), type: z.literal("opinion_callout"), claim_id: z.string().optional() }),
    z.object({ id: z.string(), type: z.literal("pricing_calculator"), pricing_entry_ids: z.array(z.string()).min(1) }),
    z.object({ id: z.string(), type: z.literal("founder_cards"), founder_ids: z.array(z.string()).min(1) }),
    z.object({ id: z.string(), type: z.literal("horizontal_bar_chart"), metric_ids: z.array(z.string()).min(1) }),
    z.object({ id: z.string(), type: z.literal("line_chart"), metric_ids: z.array(z.string()).min(1) }),
    z.object({ id: z.string(), type: z.literal("donut_chart"), metric_ids: z.array(z.string()).min(1) }),
    z.object({ id: z.string(), type: z.literal("workflow_diagram"), steps: z.array(z.object({ id: z.string(), label: z.string() })).min(2) }),
  ])).default([]),
}).strict().superRefine((article, ctx) => {
  // Dates, years, percentages, prices, and plain numeric counts all need attribution.
  const numeric = /(?:[$€£]\s?\d|\b\d+(?:[,.]\d+)?\b)/i;
  const requireEvidenceForNumber = (text: string, sourceIds: string[], path: (string | number)[]) => {
    if (numeric.test(text) && sourceIds.length === 0)
      ctx.addIssue({ code: "custom", path, message: "Numeric claims require at least one source ID" });
  };
  article.claims.forEach((claim, i) => requireEvidenceForNumber(claim.text, claim.source_ids, ["claims", i]));
  article.quick_read.takeaways.forEach((item, i) => requireEvidenceForNumber(`${item.title} ${item.text}`, item.source_ids, ["quick_read", "takeaways", i]));
  article.company_profiles.forEach((profile, i) => {
    try { domain(profile.domain); } catch { ctx.addIssue({ code: "custom", path: ["company_profiles", i, "domain"], message: "Company profile needs a valid domain" }); }
    if (profile.founded) requireEvidenceForNumber(profile.founded, profile.source_ids, ["company_profiles", i, "founded"]);
    profile.metrics.forEach((metric, j) => requireEvidenceForNumber(`${metric.label} ${metric.value} ${metric.unit || ""}`, metric.source_ids, ["company_profiles", i, "metrics", j]));
    profile.founders.forEach((founder, j) => requireEvidenceForNumber(`${founder.name} ${founder.role || ""} ${founder.bio || ""}`, founder.source_ids, ["company_profiles", i, "founders", j]));
  });
  article.comparison_dimensions.forEach((dimension, i) => requireEvidenceForNumber(`${dimension.label} ${dimension.values.join(" ")}`, dimension.source_ids, ["comparison_dimensions", i]));
  article.timeline.forEach((event, i) => requireEvidenceForNumber(`${event.date} ${event.title} ${event.detail || ""}`, event.source_ids, ["timeline", i]));
  article.advantages.forEach((item, i) => requireEvidenceForNumber(`${item.title} ${item.detail}`, item.source_ids, ["advantages", i]));
  article.customer_problems.forEach((item, i) => requireEvidenceForNumber(`${item.title} ${item.detail}`, item.source_ids, ["customer_problems", i]));
  article.future_scenarios.forEach((item, i) => requireEvidenceForNumber(`${item.title} ${item.detail}`, item.source_ids, ["future_scenarios", i]));
  article.visualizations.forEach((visual, i) => {
    const unit = "unit" in visual ? visual.unit || "" : "";
    const entries = "points" in visual ? visual.points : "segments" in visual ? visual.segments : visual.steps;
    entries.forEach((entry, j) => {
      if ("value" in entry) requireEvidenceForNumber(`${entry.label} ${entry.value} ${unit}`, entry.source_ids, ["visualizations", i, j]);
      else requireEvidenceForNumber(`${entry.label} ${entry.detail || ""}`, entry.source_ids, ["visualizations", i, j]);
    });
  });
  if (article.pricing) article.pricing.entries.forEach((entry, i) => {
    if (!entry.source_ids.length) ctx.addIssue({ code: "custom", path: ["pricing", "entries", i, "source_ids"], message: "Pricing must cite its source" });
    if (!article.company_profiles.some((profile) => profile.id === entry.company_id)) ctx.addIssue({ code: "custom", path: ["pricing", "entries", i, "company_id"], message: "Pricing references an unknown company" });
  });
  for (const component of article.components) {
    if (component.type === "pricing_calculator" && component.pricing_entry_ids.some((id) => !article.pricing?.entries.some((entry) => entry.id === id))) ctx.addIssue({ code: "custom", path: ["components"], message: "Pricing component references unavailable pricing data" });
    if (component.type === "timeline" && component.event_ids.some((id) => !article.timeline.some((event) => event.id === id))) ctx.addIssue({ code: "custom", path: ["components"], message: "Timeline component references an unknown event" });
    if (component.type === "comparison_matrix" && component.dimension_ids.some((id) => !article.comparison_dimensions.some((dimension) => dimension.id === id))) ctx.addIssue({ code: "custom", path: ["components"], message: "Comparison component references an unknown dimension" });
  }
});
export type ArticleV2 = z.infer<typeof articleV2Schema>;
export const bodySchema = bodySchemaBase.extend({ article_v2: articleV2Schema.optional() });
export const editorial = bodySchema.extend({
  title: z.string().trim().min(1).max(200),
  summary: z.string().max(500),
  kind: z.enum(kinds),
  category: z.string().min(1),
  tags: z.array(z.string()),
  seo_title: z.string(),
  seo_description: z.string(),
  notes: z.string(),
});
export const generated = z.object({
  companies: z.array(z.object({ domain: z.string(), name: z.string().min(1) })),
  story: editorial.nullable(),
  gaps: z.array(editorial),
});
export type Body = z.infer<typeof bodySchema>;
export function prepare(
  value: unknown,
  raw: string,
  template: string,
  id: string,
) {
  const data = generated.parse(value);
  const companies = data.companies.map((c) => ({
    ...c,
    domain: domain(c.domain),
  }));
  const urls = new Set(
    Array.from(raw.matchAll(/https?:\/\/[^\s)<>"\]]+/gi), (m) =>
      m[0].replace(/[.,;]+$/, ""),
    ),
  );
  if (companies.some((c) => ![...urls].some((url) => domain(url) === c.domain)))
    throw Error("Company URL missing in input");
  const gaps = raw
    .match(/^#{1,6}\s*Market Gaps?\s*$([\s\S]*?)(?=^#|$(?![\s\S]))/im)?.[1]
    ?.trim();
  const standalone =
    template === "Gap" ||
    (template === "Auto" &&
      /^#+[ \t]*Recommended Story Format\s*\n(?:Market )?Gap\s*$/im.test(raw));
  if (!standalone) {
    const clean = (s: string) =>
      s
        .replace(/^\s*(?:[-*•]|\d+[.)])\s+/, "")
        .replace(/\s+/g, " ")
        .trim();
    const permitted = new Set(gapLines(raw).map(clean));
    for (const gap of data.gaps) {
      if (
        gap.sections.length !== 1 ||
        !permitted.delete(clean(gap.sections[0].text))
      )
        throw Error("Gap not supported by Market Gaps section");
    }
    if (permitted.size) throw Error("Missing supplied opportunities");
  }
  if (
    data.story?.kind === "Gap" ||
    (!data.story && !data.gaps.length) ||
    data.gaps.some((g) => g.kind !== "Gap") ||
    (template === "Gap"
      ? !!data.story
      : template !== "Auto" && data.story?.kind !== template)
  )
    throw Error("Unexpected template");
  function draft(s: z.infer<typeof editorial>, i: number) {
    if (s.refs.some((r) => !urls.has(r.url)))
      throw Error("Reference missing in input");
    const referenceIds = new Set(s.refs.map((_, index) => `ref-${index + 1}`));
    const citedIds = s.sections.flatMap((section) => section.source_ids || []);
    if (citedIds.some((sourceId) => !referenceIds.has(sourceId)))
      throw Error("Claim references a source that is not in the article reference list");
    // Never copy model-generated opportunity text into public teaser fields.
    if (s.kind === "Gap") {
      const category = data.story?.category || "Market research";
      const title = category + " · Market gap " + i;
      const summary =
        "An opportunity to investigate from W’s " + category + " coverage.";
      s = {
        ...s,
        title,
        summary,
        seo_title: title,
        seo_description: summary,
        category,
        tags: [category],
      };
    }
    const citations = (text: string) => Array.from(text.matchAll(/\[(\d+)\]/g), (m) => `ref-${m[1]}`);
    const brief = researchSections(raw).find((part) => /^(?:60[- ]second brief|quick read)$/i.test(part.name))?.text || "";
    const takeaways = brief.split("\n").map((line) => line.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, "").trim()).filter(Boolean).slice(0, 5).map((text, index) => ({
      id: `takeaway-${index + 1}`,
      title: text.length <= 90 ? text : `Key insight ${index + 1}`,
      text: text.length <= 90 ? text : text.slice(0, 600),
      source_ids: citations(text),
      status: /\bW Perspective\b/i.test(text) ? "opinion" as const : "unverified" as const,
    }));
    const table = s.matrix.length > 1 ? s.matrix.slice(1) : [];
    const article_v2 = s.kind === "Gap" ? undefined : articleV2Schema.parse({
      version: 2,
      claims: s.sections.map((section, index) => ({
        id: section.id || `claim-${index + 1}`,
        text: section.text,
        classification: section.label === "Opinion" ? "editorial_opinion" : section.label === "Company claim" ? "company_reported" : "unverified",
        verification_status: "unreviewed",
        source_ids: section.source_ids || [],
        status: section.label === "Opinion" ? "opinion" : section.label === "Company claim" ? "company_reported" : "unverified",
      })),
      quick_read: { takeaways },
      company_profiles: companies.map((c, index) => ({ id: `company-${index + 1}`, domain: c.domain, name: c.name, source_ids: [], status: "unverified" })),
      comparison_dimensions: table.filter((row) => row.length >= 3).map((row, index) => ({
        id: `dimension-${index + 1}`, category: "Essentials", label: row[0], values: row.slice(1, 3), source_ids: citations(row.join(" ")), status: "unverified",
      })),
      timeline: [], advantages: [], customer_problems: [], future_scenarios: [],
      ...(s.sections.find((section) => /perspective/i.test(section.heading)) ? {
        perspective: { text: s.sections.find((section) => /perspective/i.test(section.heading))!.text, source_ids: citations(s.sections.find((section) => /perspective/i.test(section.heading))!.text), status: "opinion" },
      } : {}),
      components: [],
    });
    if (article_v2) {
      const gatherSourceIds = (value: unknown): string[] => {
        if (Array.isArray(value)) return value.flatMap(gatherSourceIds);
        if (!value || typeof value !== "object") return [];
        const record = value as Record<string, unknown>;
        return [
          ...(Array.isArray(record.source_ids) ? record.source_ids.filter((x): x is string => typeof x === "string") : []),
          ...Object.entries(record).filter(([key]) => key !== "source_ids").flatMap(([, child]) => gatherSourceIds(child)),
        ];
      };
      const sourceIds = gatherSourceIds(article_v2);
      if (sourceIds.some((sourceId) => !referenceIds.has(sourceId)))
        throw Error("Structured claim references a source that is not in the article reference list");
    }
    return {
      ...s,
      ...(article_v2 ? { article_v2 } : {}),
      domains: companies.map((c) => c.domain),
      slug:
        (s.title
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .slice(0, 80)
          .replace(/^-+|-+$/g, "") || "story") +
        "-" +
        id.slice(0, 8) +
        "-" +
        i,
    };
  }
  return {
    companies,
    story: data.story ? draft(data.story, 0) : null,
    gaps: data.gaps.map((g, i) => draft(g, i + 1)),
  };
}
