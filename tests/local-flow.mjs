import { chromium } from "@playwright/test";
import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import assert from "node:assert/strict";
const baseURL = "http://localhost:3169";
const passwords = parseEnv(readFileSync(".env.accounts", "utf8"));
const browser = await chromium.launch({ channel: "chrome" });
const p = await browser.newPage({ baseURL });
p.setDefaultTimeout(13500);
p.on("response", (r) => {
  if (r.status() >= 400 && r.url().startsWith(baseURL))
    console.log(r.status(), new URL(r.url()).pathname);
});
async function login(name) {
  await p.goto(
    "/local-login?next=" + (name === "owner" ? "/studio" : "/account"),
  );
  await p.selectOption("select", name + "@readthew.test");
  await p.fill("input[type=password]", passwords[name]);
  await p.click("button[type=submit],button.btn");
  await p.waitForURL(name === "owner" ? "**/studio" : "**/account");
  console.log(name, "signed in");
}
try {
  const mode = process.argv[2];
  if (mode === "read") {
    await p.goto("/");
    await p.locator(".home-tile").first().click();
    await p.locator(".prose").waitFor();
    await p.getByText("Read gap", { exact: false }).first().click();
    await p.locator(".prose").waitFor();
    console.log("Demo article and gap open");
    await login("reader");
    await p.goto("/articles/video");
    await p.getByRole("button", { name: "Save", exact: true }).click();
    await p.getByText("Unsave", { exact: true }).waitFor();
    await p.goto("/saved");
    await p.locator("article").first().waitFor();
    console.log("Bookmark persisted");
    await p.goto("/studio");
    assert.equal(await p.locator(".studio-main").count(), 0);
    console.log("Reader blocked from Studio");
  } else {
    await login("owner");
    await p.locator(".studio-main").waitFor();
    if (mode === "edit") {
      await p.goto("/studio?tab=Editor&id=" + process.argv[3]);
      await p.locator("summary").first().click();
      await p.locator(".prose").waitFor();
      await p
        .locator("textarea[name=notes]")
        .fill("Illustrative research. Verify all claims before publishing.");
      await p.getByText("Save selected status").click();
      await p.waitForURL(/saved=1/);
      await p.reload();
      assert.match(
        await p.locator("textarea[name=notes]").inputValue(),
        /Illustrative/,
      );
      console.log("Preview and draft changes persisted");
    } else if (mode === "submit") {
      for (const letter of ["A", "B"]) {
        await p.goto("/studio?tab=Content+Engine");
        await p.fill(
          "textarea[name=raw]",
          readFileSync("tests/fixtures/" + letter + ".md", "utf8"),
        );
        await p.getByText("Add to generation queue").click();
        await p.getByText("Job ID ·", { exact: false }).waitFor();
        console.log(
          "Submitted",
          letter,
          new URL(p.url()).searchParams.get("id"),
        );
      }
    } else if (mode === "upload") {
      await p.goto("/studio?tab=Company+assets&id=metabase.com");
      await p.setInputFiles("input[type=file]", "tests/fixtures/upload.svg");
      await p.fill("[name=source]", "W demo");
      await p.fill("[name=rights]", "Illustration only");
      await p.getByText("Upload sanitized SVG").click();
      await p.waitForURL(/saved=1/);
      console.log("SVG uploaded");
    } else {
      for (const tab of await p.locator(".navitem").allTextContents()) {
        const res = await p.goto(
          "/studio?tab=" + encodeURIComponent(tab.trim()),
        );
        const title = await p.locator("h1").first().innerText();
        assert.equal(title, tab.trim());
        console.log(res.status(), title);
      }
    }
  }
} catch (e) {
  console.log(
    "Page",
    new URL(p.url()).pathname,
    (await p.locator("body").innerText()).slice(200, 540),
  );
  throw e;
} finally {
  await browser.close();
}
