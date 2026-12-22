import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolveStudioEditorId } from "../lib/studio-editor-id";

test("Studio editor treats missing and empty IDs as create mode", () => {
  assert.deepEqual(resolveStudioEditorId(undefined), { mode: "create" });
  assert.deepEqual(resolveStudioEditorId(""), { mode: "create" });
});

test("Studio editor only accepts UUIDs for edit mode", () => {
  const id = "d7b382a6-33d0-4527-a585-2dac6d1f24b5";
  assert.deepEqual(resolveStudioEditorId(id), { mode: "edit", id });
  assert.deepEqual(resolveStudioEditorId("not-a-uuid"), { mode: "invalid" });
});

test("editor page queries existing stories only in edit mode and offers a blank draft form", () => {
  const page = readFileSync("app/studio/page.tsx", "utf8");
  const start = page.indexOf('if (tab === "Editor")');
  const end = page.indexOf('if (tab === "Calendar")', start);
  const editor = page.slice(start, end);
  assert.match(editor, /resolveStudioEditorId\(id\)/);
  assert.match(editor, /else if \(editorId\.mode === "edit"\)/);
  assert.match(editor, /\.eq\("id", editorId\.id\)/);
  assert.match(editor, /lookup\.is\("deleted_at", null\)/);
  assert.match(editor, /if \(s\) \{[\s\S]*?data = await body\(s\.id, true\)/);
  assert.match(editor, /value=\{s\?\.kind \|\| "Comparison"\}/);
  assert.match(editor, /value=\{s\?\.status \|\| "draft"\}/);
  assert.match(editor, /Return to content/);
});
