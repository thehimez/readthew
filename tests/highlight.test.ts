import test from "node:test";
import assert from "node:assert/strict";
import { toggleHighlight } from "../lib/highlight";
const code = JSON.stringify({ title: "Not me", post: { sections: [{ id: "a", heading: "Nor me", blocks: [{ type: "p", text: 'Say "hi" **big deal** now [1]' }, { type: "list", items: ["One", "Two"] }, { type: "path", steps: ["No", "Go"] }] }] } }, null, 2);
const at = (from: string, to = from) => toggleHighlight(code, code.indexOf(from), code.indexOf(to) + to.length);
test("highlight wraps the selected words and a second press removes it", () => {
  const once = at("now")!;
  assert.match(once.code, /\*\* ==now== \[1\]/);
  assert.equal(once.code.slice(once.start, once.end), "==now==");
  assert.equal(toggleHighlight(once.code, once.start, once.end)!.code, code);
});
test("highlight covers several lines but leaves titles, ids and steps alone", () => {
  const all = toggleHighlight(code, 0, code.length)!;
  assert.deepEqual(JSON.parse(all.code).post.sections[0].blocks, [
    { type: "p", text: '==Say "hi" **big deal** now [1]==' }, { type: "list", items: ["==One==", "==Two=="] }, { type: "path", steps: ["No", "Go"] }]);
  assert.equal(JSON.parse(all.code).title, "Not me");
  assert.equal(at("Not me"), null);
  assert.equal(at("heading"), null);
});
test("highlight never cuts bold text or an escaped quote in half", () => {
  assert.match(at("deal** now")!.code, /==\*\*big deal\*\* now==/);
  assert.match(at("big")!.code, /\*\*==big== deal\*\*/);
  const start = code.indexOf('\\"hi') + 1;
  assert.doesNotThrow(() => JSON.parse(toggleHighlight(code, start, start + 3)!.code));
});
test("company names, table labels and quiz answers can't be highlighted", () => {
  const blocks = [{ type: "versus", left: "Acme", right: "Beta", items: [{ icon: "star", title: "Age", left: "Old", right: "New" }] }, { type: "cards", label: "Hidden", columns: ["A", "B"], items: [{ title: "T", text: "Body", cells: ["Cell"] }] }, { type: "quiz", question: "Q", options: [{ text: "Yes", reply: "Because" }] }];
  const doc = JSON.stringify({ post: { sections: [{ id: "a", blocks }] } }, null, 2);
  assert.deepEqual(toggleHighlight(doc, 0, doc.length)!.code.match(/==.+?==/g), ["==Old==", "==New==", "==Body==", "==Cell=="]);
});
