import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { destination } from "../src/utils/profile";
import type { Profile } from "../src/types/profile";
test.use({ channel: "msedge", baseURL: "http://127.0.0.1:5173" });

test("new pages require a verified completed profile", async ({ page }) => {
  for (const path of ["/career", "/academics"]) {
    expect(destination(false, path)).toBe("/onboarding");
    expect(destination(true, path)).toBe(path);
    await page.goto(path);
    await expect(page).toHaveURL(/\/login$/);
  }
});

for (const width of [375, 1366]) {
  test(
    "dashboard chart refresh and navigation at " + width,
    async ({ page }) => {
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await page.setViewportSize({ width, height: 900 });
      const profile: Profile = {
        uid: randomUUID(),
        fullName: randomUUID().slice(0, 12),
        college: randomUUID().slice(0, 15),
        course: "BCA",
        semester: 2,
        specialization: "",
        graduationYear: new Date().getFullYear() + 2,
        careerGoal: "Java Developer",
        onboardingComplete: true,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      async function render(score: number | null) {
        await page.evaluate(
          async ({ profile, score }) => {
            const path = "/tests/mountDashboard.tsx";
            const module = await import(path);
            const records = [
              {
                id: "a",
                subject: "Custom module",
                semester: 1,
                obtained: score,
                maximum: 100,
                percentage: score,
              },
              {
                id: "b",
                subject: "Pending module",
                semester: 2,
                obtained: null,
                maximum: 50,
                percentage: null,
              },
            ];
            module.renderDashboard(profile, { records, overall: score });
          },
          { profile, score },
        );
      }
      await page.goto("/login");
      await page.getByRole("heading", { name: "Welcome back" }).waitFor();
      await render(null);
      await expect(page.getByText("Waiting for results")).toBeVisible();
      await render(0);
      await expect(page.locator(".chart li")).toHaveText(
        "S1 · Custom module 0%",
      );
      await render(74);
      await expect(
        page.locator(".chart svg").getByText("74%", { exact: true }),
      ).toBeVisible();
      await expect(page.locator(".chart li")).toHaveCount(1);
      await page.reload();
      await page.getByRole("heading", { name: "Welcome back" }).waitFor();
      await render(74);
      await expect(page.locator(".chart li")).toHaveText(
        "S1 · Custom module 74%",
      );
      const toggle = page.getByLabel(
        width < 900 ? "Toggle menu" : "Toggle sidebar",
      );
      await toggle.click();
      await expect(
        page.getByRole("link", { name: "Academic records" }),
      ).toBeVisible();
      await toggle.click();
      await page.getByLabel("Use dark theme").click();
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBe(width);
      expect(errors).toEqual([]);
    },
  );
}
