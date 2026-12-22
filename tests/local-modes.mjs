import { chromium } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import assert from "node:assert/strict";
const env = parseEnv(readFileSync(".env.local", "utf8"));
assert.equal(env.SUPABASE_URL, "http://127.0.0.1:54321");
const db = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY);
const password = parseEnv(readFileSync(".env.accounts", "utf8")).reader;
const browser = await chromium.launch({ channel: "chrome" });
const p = await browser.newPage({ baseURL: env.NEXT_PUBLIC_SITE_URL });
p.setDefaultTimeout(12000);
const { data: cfg } = await db
  .from("platform_settings")
  .select("demo,funding,applications,delay_days")
  .single()
  .throwOnError();
try {
  await db
    .from("platform_settings")
    .update({ demo: false, funding: true, applications: true, delay_days: 0 })
    .eq("id", true)
    .throwOnError();
  const response = await p.goto("/articles/video");
  assert.ok(!(await response.text()).includes("Workflow reliability"));
  await p.getByText("Local sign-in").click();
  await p.selectOption("select", "reader@readthew.test");
  await p.fill("input[type=password]", password);
  await p.click("button.btn");
  await p.waitForURL("**/articles/video");
  await p.locator(".prose").waitFor();
  console.log("Commercial body withheld, intended destination restored");
  await p.getByText("Open gap ·", { exact: false }).first().click();
  await p.waitForURL("**/gaps/*");
  await p.locator(".prose").waitFor();
  await p.goto("/account");
  await p.getByText("2 credits remaining", { exact: false }).waitFor();
  console.log("Free gap unlock persisted");
  await p.goto("/funding");
  for (const field of await p.locator("form input[required]").all()) {
    const name = await field.getAttribute("name");
    if (name === "consent") await field.check();
    else
      await field.fill(
        name === "email"
          ? "reader@readthew.test"
          : ["intro", "why"].includes(name)
            ? "https://drive.google.com/file/d/demo-" + name + "/view"
            : "Illustrative " + name,
      );
  }
  await p.getByText("Submit application").click();
  await p.waitForURL("**/tracking");
  await p.getByText("Illustrative startup", { exact: false }).waitFor();
  console.log("Founder form and tracking passed");
} finally {
  await db.from("platform_settings").update(cfg).eq("id", true).throwOnError();
  await browser.close();
}
