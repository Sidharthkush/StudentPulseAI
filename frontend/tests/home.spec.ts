import { test, expect } from "@playwright/test";
test.use({ channel: "msedge", colorScheme: "light" });
for (const width of [375, 768, 1024, 1440]) {
  test("home at " + width, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text());
    });
    await page.setViewportSize({ width, height: 850 });
    await page.goto("http://127.0.0.1:5173/");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(width);
    await page.getByText("View example plan").click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await page.getByLabel("Use dark theme").click();
    await page.reload();
    await expect(page.getByLabel("Use light theme")).toBeVisible();
    if (width <= 840)
      await page.getByLabel("Navigation", { exact: true }).click();
    await page.locator('nav a[href="#how"]').click();
    await expect(page).toHaveURL(/#how$/);
    expect(errors).toEqual([]);
  });
}
