import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  domain,
  filename,
  prepare,
  generated,
  articleV2Schema,
} from "../supabase/functions/process-content-jobs/schema";
import { sanitize } from "../lib/svg";
import { destination } from "../lib/safe";
import { checkout } from "../lib/policy";
test("OAuth keeps local destinations only", () => {
  assert.equal(
    destination("/articles/video?from=home"),
    "/articles/video?from=home",
  );
  for (const x of [
    "//example.org",
    "/\\example.org",
    "/..//example.org",
    "https://example.org",
  ])
    assert.equal(destination(x), "/");
});
test("demo never reaches checkout", () => {
  assert.throws(
    () =>
      checkout(
        {
          checkout: async () => {
            throw Error("called");
          },
        },
        { demo: true, payments: true },
        "u",
        "Plus",
        true,
      ),
    /unavailable/,
  );
});
test("company identity preserves meaningful subdomains", () => {
  assert.equal(domain("https://www.QuErio.ai/profile?q=1"), "querio.ai");
  assert.equal(filename("labs.metabase.com/test"), "labs-metabase-com.svg");
  assert.throws(() => domain("javascript:alert(1)"));
});
test("SVG allowlist rejects executable content and remote loads", () => {
  const wrap = (v: string) =>
    '<svg xmlns="http://www.w3.org/2000/svg">' + v + "</svg>";
  for (const x of [
    "<script/>",
    '<image href="https://bad.test"/>',
    '<path onload="run()"/>',
    '<rect fill="url(#x)"/>',
    "<foreignObject/>",
    "<!DOCTYPE x>",
    "<style/>",
    "<use/>",
    '<g xmlns="http://bad.test"/>',
  ])
    assert.throws(() => sanitize(wrap(x)));
  assert.match(sanitize(wrap('<circle r="3"/>')), /circle/);
  assert.match(
    sanitize(
      '<svg xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Fueler"/>',
    ),
    /aria-label="Fueler"/,
  );
});
const item = {
  title: "Test",
  kind: "Comparison",
  category: "AI",
  summary: "Safe teaser",
  seo_title: "Test",
  seo_description: "Safe teaser",
  notes: "Verify",
  tags: [],
  sections: [{ heading: "Analysis", text: "Illustrative", label: "Opinion" }],
  refs: [],
  matrix: [],
};
test("structured mock AI, separate gaps, grounded domains and references", () => {
  const raw =
    "# Companies\nA | https://lumier.ai\n# Market Gaps\nOpportunity\n# References\n";
  const data = {
    companies: [{ name: "A", domain: "lumier.ai" }],
    story: item,
    gaps: [
      {
        ...item,
        kind: "Gap",
        sections: [
          { heading: "Hypothesis", text: "Opportunity", label: "Unverified" },
        ],
      },
    ],
  };
  const out = prepare(data, raw, "Auto", "abc");
  assert.equal(out.gaps.length, 1);
  assert.equal(out.story?.article_v2?.version, 2);
  assert.doesNotMatch(JSON.stringify(out.story?.article_v2), /Opportunity/);
  assert.ok(!out.gaps[0].title.includes("Test"));
  assert.equal(out.gaps[0].sections[0].text, "Opportunity");
  assert.throws(
    () =>
      prepare(
        { ...data, gaps: [...data.gaps, { ...item, kind: "Gap" }] },
        raw + "# Verification Required\nIllustrative",
        "Auto",
        "abc",
      ),
    /Gap not supported/,
  );
  assert.throws(() =>
    prepare(
      data,
      raw.replace("Opportunity", "No market gaps identified"),
      "Auto",
      "abc",
    ),
  );
  assert.throws(() =>
    prepare(data, raw.replace("lumier.ai", "example.com"), "Auto", "abc"),
  );
  assert.throws(() =>
    prepare(
      {
        ...data,
        story: {
          ...item,
          refs: [{ title: "Unfounded", url: "https://bad.test" }],
        },
      },
      raw,
      "Auto",
      "abc",
    ),
  );
  assert.throws(() => generated.parse({ story: "<script>" }));
});
test("article V2 accepts allowlisted structured components and rejects private gap payloads", () => {
  const payload = articleV2Schema.parse({
    version: 2,
    quick_read: { takeaways: [] },
    company_profiles: [{ id: "company-1", domain: "example.com", name: "Example", source_ids: [], status: "unverified" }],
    comparison_dimensions: [],
    pricing: { currency: "USD", period: "monthly", entries: [{ id: "price-1", company_id: "company-1", label: "Reported seat rate", amount: 10, unit: "user/month", source_ids: ["ref-1"], status: "company_reported" }] },
    timeline: [], advantages: [], customer_problems: [], future_scenarios: [],
    components: [{ id: "calculator-1", type: "pricing_calculator", pricing_entry_ids: ["price-1"] }],
  });
  assert.equal(payload.components[0].type, "pricing_calculator");
  assert.throws(() => articleV2Schema.parse({ ...payload, market_gaps: ["private"] }));
  assert.throws(() => articleV2Schema.parse({ ...payload, components: [{ id: "unsafe", type: "script", html: "<script/>" }] }));
  assert.throws(() => articleV2Schema.parse({ ...payload, company_profiles: [{ ...payload.company_profiles[0], founded: "2024", source_ids: [] }] }), /Numeric claims require at least one source ID/);
  assert.throws(() => articleV2Schema.parse({ ...payload, visualizations: [{ id: "chart-1", type: "horizontal_bar_chart", title: "Revenue", points: [{ id: "point-1", label: "Example", value: 42, source_ids: [] }] }] }), /Numeric claims require at least one source ID/);
});
test("A and B illustrative SVGs and replacement", () => {
  const assets = new Map(
    ["lumier.ai", "higgsfield.ai", "querio.ai"].map((d) => [
      filename(d),
      sanitize(readFileSync("tests/fixtures/" + filename(d), "utf8")),
    ]),
  );
  const missing = (ds: string[]) =>
    ds.map(filename).filter((f) => !assets.has(f));
  assert.deepEqual(missing(["lumier.ai", "higgsfield.ai"]), []);
  assert.deepEqual(missing(["querio.ai", "metabase.com"]), [
    "metabase-com.svg",
  ]);
  assets.set(
    "metabase-com.svg",
    sanitize(readFileSync("tests/fixtures/upload.svg", "utf8")),
  );
  assert.deepEqual(missing(["querio.ai", "metabase.com"]), []);
});
test("real Groq opt-in", { skip: process.env.TEST_GROQ !== "1" }, async () => {
  const response = await fetch(
    "https://api.groq.com/openai/v1/chat/completions",
    {
      method: "POST",
      headers: {
        Authorization: "Bearer " + process.env.GROQ_API_KEY,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: process.env.GROQ_MODEL || "openai/gpt-oss-20b",
        response_format: { type: "json_object" },
        messages: [{ role: "user", content: 'Output JSON {"ok":true}' }],
      }),
    },
  );
  assert.equal(response.status, 200);
  assert.equal(
    JSON.parse((await response.json()).choices[0].message.content).ok,
    true,
  );
});
import { generate } from "../supabase/functions/process-content-jobs/generate";
test("mocked Groq HTTP contract validates JSON and surfaces retries", async () => {
  const research =
    "# Recommended Story Format\nComparison\n# Title\nTest\n# Short Description\nSafe teaser\n# Companies\nA | https://lumier.ai\n# Detailed Analysis\nA documented comparison point.\n# Market Gaps\nOpportunity";
  const out = await generate(
    research,
    "Auto",
    "openai/gpt-oss-20b",
    5,
    "test",
    async (_, init) => {
      const b = JSON.parse(String(init?.body));
      assert.match(b.messages[1].content, /^# /);
      assert.equal(b.response_format.type, "json_schema");
      assert.equal(b.response_format.json_schema.strict, true);
      return Response.json({
        choices: [
          {
            finish_reason: "stop",
            message: { content: JSON.stringify({ text: "A concise comparison point.", matrix: [], label: "Unverified", source_ids: [] }) },
          },
        ],
      });
    },
  );
  assert.equal(out.story?.title, "Test");
  assert.equal(out.gaps.length, 1);
  await assert.rejects(
    generate(
      research,
      "Auto",
      "test",
      5,
      "test",
      async () => new Response(null, { status: 401 }),
    ),
    /401/,
  );
});
import { assembleFromResearch } from "../supabase/functions/process-content-jobs/generate";
test("large research uses exact source headings and gap bullets", () => {
  const raw =
    "# Recommended Story Format (Comparison, Market Gap, Startup Breakdown or Perspective)\n\nComparison\n# Title\nA vs B\n# Short Description\nSafe summary\n# Companies\nA | https://lumier.ai\nB | https://higgsfield.ai\n# Detailed Analysis\n" +
    "Source detail. ".repeat(3000) +
    "\n# Market Gaps\n- **Opportunity one:** Verify the first need.\n- **Opportunity two:** Verify the second need.\n# Verification Required\nCheck all claims.";
  const out = assembleFromResearch(raw, "Auto");
  assert.equal(out.story?.kind, "Comparison");
  assert.equal(out.gaps.length, 2);
  assert.equal(
    out.gaps[0].sections[0].text,
    "**Opportunity one:** Verify the first need.",
  );
  assert.ok(out.story?.notes.includes("Verify every claim"));
});
