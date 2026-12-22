import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("public feed only includes gap teasers under anonymous-readable launch policy", () => {
  const content = readFileSync("lib/content.ts", "utf8");
  const start = content.indexOf("export const publicLibrary");
  const end = content.indexOf("export const findStory", start);
  const implementation = content.slice(start, end);
  assert.match(implementation, /includePublicGaps = Boolean\(cfg\.demo \|\| \(!cfg\.restrictions && !cfg\.gaps_login\)\)/);
  assert.match(implementation, /if \(!includeGaps\) storyQuery = storyQuery\.neq\("kind", "Gap"\)/);
  assert.match(implementation, /\.eq\("status", "published"\)/);
  assert.match(implementation, /saved: \[\] as string\[\], followed: \[\] as string\[\]/);
});

test("persistent public cache contains teasers only and keeps signed URLs outside", () => {
  const content = readFileSync("lib/content.ts", "utf8");
  const start = content.indexOf("export const publicLibrary");
  const end = content.indexOf("export const findStory", start);
  const implementation = content.slice(start, end);
  assert.match(implementation, /unstable_cache/);
  assert.match(implementation, /tags: \["public-editorial"\]/);
  assert.match(implementation, /if \(!includeGaps\) storyQuery = storyQuery\.neq\("kind", "Gap"\)/);
  assert.doesNotMatch(implementation.slice(implementation.indexOf("const readPublicFeed"), implementation.indexOf("const \{ stories")), /signed\(/);
  assert.match(implementation.slice(implementation.indexOf("const \{ stories")), /signedPublic\("logos"/);
});

test("public signed image tokens are cached separately from protected storage URLs", () => {
  const db = readFileSync("lib/db.ts", "utf8");
  const start = db.indexOf("export async function signedPublic");
  const end = db.indexOf("export const requestTime", start);
  const implementation = db.slice(start, end);
  assert.match(implementation, /"logos" \| "covers"/);
  assert.match(implementation, /createSignedUrl\(objectPath, 86400\)/);
  assert.match(implementation, /revalidate: 72000/);
  assert.match(implementation, /tags: \["public-assets"\]/);
});

test("theme and unused query strings do not need server request values", () => {
  const layout = readFileSync("app/layout.tsx", "utf8");
  const page = readFileSync("app/[[...path]]/page.tsx", "utf8");
  assert.doesNotMatch(layout, /cookies\(\)/);
  assert.match(layout, /document\.cookie/);
  assert.match(page, /const q: Record<string, string \| undefined> = needsQuery \? await searchParams : \{\}/);
});

test("member URLs retain their existing server-side access checks", () => {
  const route = readFileSync("app/[[...path]]/page.tsx", "utf8");
  assert.match(route, /if \(p === "saved"\)/);
  assert.match(route, /if \(p === "account" \|\| p === "unlocked"\)/);
  assert.match(route, /if \(privatePages\.includes\(p\) && p !== "search" && !user\)/);
  assert.match(route, /<Login next=\{"\/" \+ p\} \/>/);
});

test("protected body reads remain behind database access function", () => {
  const content = readFileSync("lib/content.ts", "utf8");
  assert.match(content, /rpc\("body_for", \{ sid: id, u: user\?\.id \?\? null, preview \}\)/);
});

test("public route proxy continues to apply edge throttle", () => {
  const proxy = readFileSync("proxy.ts", "utf8");
  assert.match(proxy, /if \(process\.env\.VERCEL && ip && !firewallOwnsPublicRateLimit\)/);
  assert.match(proxy, /VERCEL_FIREWALL_PUBLIC_RATE_LIMIT === "1" && publicRead/);
});

test("demo mode verifies persisted state before reporting success", () => {
  const actions = readFileSync("app/studio/actions.ts", "utf8");
  const modeAction = actions.slice(actions.indexOf("export async function changeMode"));
  assert.match(modeAction, /select\("demo,payments"\)/);
  assert.match(modeAction, /persisted\?\.demo !== demo/);
  assert.match(modeAction, /role !== "owner"/);
  assert.match(modeAction, /updateTag\("public-editorial"\)/);
});

test("editorial writes invalidate cached public teaser data", () => {
  const actions = readFileSync("app/studio/actions.ts", "utf8");
  assert.match(actions, /updateTag\("public-editorial"\)/);
  assert.match(actions, /updateTag\("public-assets"\)/);
  assert.match(actions, /updateTag\("launch-settings"\)/);
});
