import { test, expect } from "@playwright/test";
for (const width of [390, 1440])
  test("navigation " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    await expect(page.locator("h1")).toContainText("Big ideas");
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(width);
    await page.screenshot({ path: "test-results/home-" + width + ".png" });
    await page.locator(".home-tile").first().click();
    await expect(page.locator(".w-article-v2")).toContainText("Workflow reliability");
    await page.getByRole("link", { name: "Read gap" }).click();
    await expect(page.locator(".w-article-v2")).toContainText("Creator-led marketing");
    await page.goto("/");
    await page
      .locator(width < 680 ? ".mobile-nav" : ".nav")
      .getByText("Discover")
      .click();
    await expect(page.locator("h1")).toContainText("Discover");
    await page.getByLabel(/Toggle.*theme/i).click();
    await expect(page.locator("body")).toHaveClass("dark");
    await page.keyboard.press("Control+k");
    await expect(page).toHaveURL(/search/);
    await page.locator("input[name=q]").fill("Querio");
    await page.getByRole("button", { name: "Search", exact: true }).click();
    await expect(page.locator(".radar-item")).toHaveCount(1);
  });
test("unknown and draft routes are not exposed", async ({ request }) => {
  for (const p of ["/articles/draft-1", "/missing"])
    expect((await request.get(p)).status()).toBe(404);
  const studio = await request.get("/studio");
  const studioHtml = await studio.text();
  expect(studioHtml).not.toContain("Reader events");
  expect(studioHtml).not.toContain("Manage your publication and editorial workspace");
});
