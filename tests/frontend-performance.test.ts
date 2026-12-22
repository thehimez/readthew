import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("demo switching consumes authoritative state and avoids a second router refresh", () => {
  const mode = readFileSync("app/studio/mode-switch.tsx", "utf8");
  const actions = readFileSync("app/studio/actions.ts", "utf8");
  const shell = readFileSync("app/studio/studio-shell.tsx", "utf8");
  assert.match(mode, /const result = await changeMode\(next\)/);
  assert.match(mode, /if \(!result\.ok\)/);
  assert.match(mode, /setDemoMode\(result\.demo\)/);
  assert.doesNotMatch(mode, /router\.refresh\(\)/);
  assert.match(actions, /persisted: true, message: "The mode update was sent/);
  assert.match(actions, /return \{ ok: true as const, demo: persisted\.demo, payments: persisted\.payments \}/);
  assert.match(shell, /visibleDemoMode \? "Demo mode active" : "Live access mode"/);
  assert.match(shell, /studio-toast/);
});

test("public shell and route content stream independently", () => {
  const ui = readFileSync("app/ui.tsx", "utf8");
  assert.match(ui, /<Suspense fallback=\{null\}><EarlyAccess/);
  assert.match(ui, /<Suspense fallback=\{<MainLoading\/>\}>\{children\}<\/Suspense>/);
});

test("bookmark and follow actions optimistically update but keep server authorization", () => {
  const ui = readFileSync("app/ui.tsx", "utf8");
  const optimistic = readFileSync("app/optimistic-action.tsx", "utf8");
  const actions = readFileSync("app/actions.ts", "utf8");
  assert.match(ui, /<OptimisticAction op=\{op\}/);
  assert.match(optimistic, /setActive\(desired\)/);
  assert.match(optimistic, /setActive\(previous\)/);
  assert.match(optimistic, /disabled=\{pending\}/);
  assert.match(actions, /if \(!\(await db\.rpc\("throttle"/);
  assert.match(actions, /from\(table\)\.upsert\(record\)/);
  assert.match(actions, /revalidatePath\(next\)/);
});

test("public images defer by default and promote only explicit above-fold covers", () => {
  const ui = readFileSync("app/ui.tsx", "utf8");
  assert.match(ui, /loading=\{priority \? "eager" : "lazy"\}/);
  assert.match(ui, /fetchPriority=\{priority \? "high" : "auto"\}/);
});

test("browser performance capture registers observers before navigation and records required vitals", () => {
  const capture = readFileSync("tests/performance.capture.mjs", "utf8");
  assert.ok(capture.indexOf("addInitScript") < capture.indexOf("page.goto(baseURL"));
  for (const metric of ["ttfbMs", "fcpMs", "lcpMs", "inpCandidateMs", "cls", "imageBytes", "scriptBytes", "warmToHeadingMs", "serverSuccessToVisibleUiMs"]) assert.match(capture, new RegExp(metric));
});
