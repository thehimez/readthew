import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { documentSchema, plainRefs, plainSections } from "../lib/post";
import { refreshProof, validRefresh } from "../lib/refresh";
import { articleV2Schema } from "../supabase/functions/process-content-jobs/schema";
const files = readdirSync("posts").filter((f) => f.endsWith(".json"));
const read = () => JSON.parse(readFileSync("posts/" + files[0], "utf8"));
test("every post file is valid and its plain-text copy keeps source numbers", () => {
  for (const f of files) {
    const { slug, post } = documentSchema.parse(JSON.parse(readFileSync("posts/" + f, "utf8")));
    assert.equal(slug + ".json", f);
    assert.ok(!plainSections(post).some((s) => s.text.includes("**")));
    post.sources.forEach((s, i) => assert.equal(plainRefs(post)[i].url, s[0].url));
  }
});
test("posts reject unsafe drawings, missing sources and unsafe links", () => {
  for (const svg of ['<svg xmlns="http://www.w3.org/2000/svg"><script>1</script></svg>', '<svg xmlns="http://www.w3.org/2000/svg" onload="x()"/>', '<svg xmlns="http://www.w3.org/2000/svg"><text style="x">a</text></svg>']) {
    const doc = read();
    doc.post.hero.svg = svg;
    assert.ok(!documentSchema.safeParse(doc).success);
  }
  const cite = read();
  cite.post.sections[0].blocks[0].text += " [99]";
  assert.ok(!documentSchema.safeParse(cite).success);
  const link = read();
  link.post.sources[0][0].url = "javascript:alert(1)";
  assert.ok(!documentSchema.safeParse(link).success);
});
test("block posts are not mistaken for comparison articles", () => {
  assert.ok(!articleV2Schema.safeParse(read().post).success);
});
test("refresh needs a fresh proof signed with the server key", () => {
  const old = process.env.SUPABASE_SERVICE_ROLE_KEY, now = Date.now();
  process.env.SUPABASE_SERVICE_ROLE_KEY = "test-key";
  assert.ok(validRefresh(now, refreshProof(now)));
  assert.ok(!validRefresh(now, refreshProof(now, "wrong")));
  assert.ok(!validRefresh(now - 600000, refreshProof(now - 600000)));
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  assert.ok(!validRefresh(now, "x"));
  if (old !== undefined) process.env.SUPABASE_SERVICE_ROLE_KEY = old;
});
test("founder links must be real LinkedIn profile links", () => {
  const doc = JSON.parse(readFileSync("posts/querio-vs-tableau-data-rules-in-github.json", "utf8"));
  const card = doc.post.sections[0].blocks.find((b: { type: string }) => b.type === "founders");
  assert.ok(documentSchema.safeParse(doc).success);
  for (const bad of ["javascript:alert(1)", "https://linkedin.com.evil.test/in/x", "https://www.linkedin.com/company/querioai", "linkedin.com/in/x"]) {
    card.people[0].linkedin = bad;
    assert.ok(!documentSchema.safeParse(doc).success, bad);
  }
});
