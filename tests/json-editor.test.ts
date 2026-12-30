import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { checkJson } from "../lib/json-check";
import { readDocument, starter, writeDocument } from "../lib/story-document";
const post = readFileSync("posts/boring-business-ideas-india-start-with-a-job.json", "utf8");
const problem = (text: string) => { const r = checkJson(text); assert.ok(!r.ok); return r.problem; };
test("JSON mistakes are explained with the right line", () => {
  for (const [text, line, message] of [
    ['{\n "a": 1\n "b": 2\n}', 2, /Add a comma/],
    ['{\n "a": 1,\n}', 2, /extra comma/],
    ['{\n "a": "x\n}', 2, /closing quote/],
    ['{\n "a": "say "hi" now"\n}', 2, /quote mark inside/],
    ['{\n a: 1\n}', 2, /double quotes/],
    ['{\n "a" 1\n}', 2, /colon/],
    ['{\n "a": [1, 2\n}', 3, /expected \]/],
    ['{\n "a": {\n "b": 1', 2, /never closed/],
    ['{"a": 1}\n}', 2, /extra code/],
    ['{\n "a": 1,\n "a": 2\n}', 3, /twice/],
    ['{\n "a": “x”\n}', 2, /straight/],
    ['{\n "a": hello\n}', 2, /isn't valid/],
    ["", 1, /empty/],
  ] as [string, number, RegExp][]) {
    const p = problem(text);
    assert.equal(p.line, line, text);
    assert.match(p.message, message, text);
  }
});
test("the checker agrees with JSON.parse", () => {
  for (const text of [post, starter, "[]", "{}", '{"a":[1,-2.5e3,true,null,"\\u00e9\\n"]}']) assert.deepEqual((checkJson(text) as { value: unknown }).value, JSON.parse(text));
  for (let i = 0; i < 3000; i++) {
    const at = Math.floor((i * 7919) % post.length), text = post.slice(0, at) + (i % 2 ? "" : ',"]}'[i % 4]) + post.slice(at + 1);
    let valid = true;
    try { JSON.parse(text); } catch { valid = false; }
    const checked = checkJson(text);
    if (checked.ok !== valid) assert.match(checked.ok ? "" : checked.problem.message, /twice/);
  }
});
test("missing, misspelled and wrong fields point to their line", () => {
  const change = (f: (d: Record<string, never> & { post: { sections: { blocks: { type: string }[] }[] } }) => void) => { const d = JSON.parse(post); f(d); const r = readDocument(JSON.stringify(d, null, 2)); assert.ok(!r.ok); return r.problems[0]; };
  assert.match(change((d) => { delete d.title; }).message, /"title" is missing/);
  assert.match(change((d) => { Object.assign(d, { titel: "x" }); }).message, /"titel" isn't allowed/);
  const wrong = change((d) => { d.post.sections[1].blocks[0].type = "paragraph"; });
  assert.match(wrong.message, /known block type/);
  assert.ok(wrong.line > 40);
});
test("starter and existing stories open and save without losing anything", () => {
  assert.ok(readDocument(starter).ok);
  const first = readDocument(post);
  assert.ok(first.ok && first.story.type === "post");
  const { post: body, ...details } = first.story.doc as never as { post: never };
  const again = readDocument(writeDocument({ ...(details as object), id: "x", kind: "Perspective", domains: [] } as never, { sections: [], refs: [], matrix: [], post: body }));
  assert.deepEqual(again, first);
  const article = { id: "x", slug: "a-b", title: "A", summary: "S", kind: "Comparison", category: "AI", domains: ["example.com"], tags: [], story_gap_links: [] };
  const old = readDocument(writeDocument(article as never, { sections: [{ heading: "H", text: "T", label: "Fact" }], refs: [], matrix: [["a", "b"]] }));
  assert.ok(old.ok && old.story.type === "article");
});
test("a quiz without a correct answer is explained, not a crash", () => {
  const doc = JSON.parse(readFileSync("posts/querio-vs-tableau-data-rules-in-github.json", "utf8"));
  const quiz = doc.post.sections.flatMap((s: { blocks: { type: string }[] }) => s.blocks).find((b: { type: string }) => b.type === "quiz");
  for (const o of quiz.options) delete o.correct;
  const result = readDocument(JSON.stringify(doc, null, 2));
  assert.ok(!result.ok && result.problems.some((x) => x.line > 0 && /must be correct/.test(x.message)));
});
