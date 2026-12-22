import { test, expect } from "@playwright/test";

test("Studio primary destinations render and mobile navigation opens", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/studio");
  // Fixture builds intentionally have no authenticated Studio session.
  test.skip((await page.locator(".studio-side").count()) === 0, "requires local authenticated Supabase fixture");
  for (const tab of ["Overview", "Content", "Create with AI", "Generation queue", "Library", "Analytics", "Inbox", "Settings", "Calendar", "Trash", "Membership & access", "Advertising", "Users & roles", "Security"]) {
    await page.goto(`/studio?tab=${encodeURIComponent(tab)}`);
    await expect(page.locator(".studio-crumb")).toContainText(/W STUDIO/);
    await page.screenshot({ path: `test-results/studio-${tab.toLowerCase().replaceAll(" ", "-")}-390.png`, fullPage: true });
  }
  await page.getByRole("button", { name: "Open navigation" }).click();
  await expect(page.locator(".studio-side")).toHaveClass(/mobile-open/);
  await page.keyboard.press("Escape");
  await expect(page.locator(".studio-side")).not.toHaveClass(/mobile-open/);
});

test("content table and editor routes load", async ({ page }) => {
  await page.goto("/studio?tab=Content");
  test.skip((await page.locator(".studio-side").count()) === 0, "requires local authenticated Supabase fixture");
  await expect(page.locator(".content-panel")).toBeVisible();
  await page.screenshot({ path: "test-results/studio-content.png", fullPage: true });
  await page.goto("/studio?tab=Generation+queue");
  await page.screenshot({ path: "test-results/studio-generation-queue.png", fullPage: true });
  await page.goto("/studio?tab=Calendar");
  await page.screenshot({ path: "test-results/studio-calendar.png", fullPage: true });
});

test("new and invalid story editor links stay inside the Studio shell", async ({ page }) => {
  await page.goto("/studio?tab=Editor&id=");
  test.skip((await page.locator(".studio-side").count()) === 0, "requires local authenticated Supabase fixture");
  await expect(page.locator(".studio-crumb")).toContainText("Editor");
  await expect(page.locator(".editor-toolbar")).toContainText("New story");
  await expect(page.locator('input[name="id"]')).toHaveValue("");
  await expect(page.locator('select[name="kind"]')).toHaveValue("Comparison");
  await expect(page.locator('select[name="status"]')).toHaveValue("draft");

  await page.goto("/studio?tab=Editor&id=not-a-uuid");
  await expect(page.locator(".studio-side")).toBeVisible();
  await expect(page.getByRole("alert")).toContainText("This story link is invalid");
  await expect(page.getByRole("link", { name: "Return to content" })).toBeVisible();
});
