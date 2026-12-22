import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("Team screen displays current membership and manual plan controls", () => {
  const page = readFileSync("app/studio/page.tsx", "utf8");
  assert.match(page, /from\("subscriptions"\)\.select\("user_id,plan,expires_at"\)/);
  assert.match(page, /Membership · \{currentPlan\}/);
  assert.match(page, /<option value="Free">Free<\/option>/);
  assert.match(page, /<option value="Plus">Plus<\/option>/);
  assert.match(page, /<option value="Pro">Pro<\/option>/);
  assert.match(page, /<option value="Elite">Elite<\/option>/);
  assert.match(page, /Enterprise access is managed through organization assignments/);
});

test("manual membership action is owner-only and writes the existing entitlement tables", () => {
  const actions = readFileSync("app/studio/actions.ts", "utf8");
  const start = actions.indexOf('op === "subscription"');
  const end = actions.indexOf('op === "founder"', start);
  const action = actions.slice(start, end);
  assert.ok(start >= 0 && end > start);
  assert.match(action, /if \(role !== "owner"\) throw Error\("Forbidden"\)/);
  assert.match(action, /z\.enum\(\["Free", "Plus", "Pro", "Elite"\]\)/);
  assert.match(action, /from\("subscriptions"\)\.delete\(\)/);
  assert.match(action, /from\("subscriptions"\)\.upsert\(/);
  assert.match(action, /from\("organization_members"\)\.delete\(\)/);
});
