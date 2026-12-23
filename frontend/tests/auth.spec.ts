import { test, expect } from "@playwright/test";
test.use({ channel: "msedge", baseURL: "http://127.0.0.1:5173" });
for (const width of [375, 850, 1280]) {
  test("anonymous authentication flow at " + width, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text());
    });
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/");
    if (width <= 840)
      await page.getByLabel("Navigation", { exact: true }).click();
    await page.getByRole("link", { name: "Create account" }).click();
    await expect(page).toHaveURL(/\/register$/);
    await expect(
      page.getByLabel("Confirm password", { exact: true }),
    ).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(width);
    await page.getByRole("link", { name: "Sign in" }).click();
    await expect(
      page.getByRole("heading", { name: "Welcome back" }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Show password" }).click();
    await expect(page.locator("#password")).toHaveAttribute("type", "text");
    await page.getByRole("button", { name: "Hide password" }).click();
    await expect(page.locator("#password")).toHaveAttribute("type", "password");
    await page.getByText("Forgot password?").click();
    await expect(
      page.getByRole("heading", { name: "Reset your password" }),
    ).toBeVisible();
    await page.goto("/onboarding?uid=student");
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByText("Welcome to StudentPulse")).toHaveCount(0);
    if (await page.getByText(/Sign-in is unavailable/).isVisible()) {
      await expect(
        page.getByRole("button", { name: "Sign in", exact: true }),
      ).toBeDisabled();
      await expect(
        page.getByRole("button", { name: "Continue with Google" }),
      ).toBeDisabled();
    }
    expect(errors).toEqual([]);
  });
}
