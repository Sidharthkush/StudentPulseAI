import { test, expect } from "@playwright/test";
import { destination, profileInput, validate } from "../src/utils/profile";
import { randomUUID } from "node:crypto";
test.use({ channel: "msedge", baseURL: "http://127.0.0.1:5173" });

test("returning students bypass setup and can edit", () => {
  for (const path of ["/dashboard", "/onboarding", "/profile/edit"]) {
    expect(destination(false, path)).toBe("/onboarding");
    expect(destination(true, path)).toBe(
      path === "/profile/edit" ? path : "/dashboard",
    );
  }
});

test("anonymous dashboard and editor redirect on refresh", async ({ page }) => {
  for (const path of ["/dashboard", "/profile/edit", "/onboarding"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/login$/);
    await page.reload();
    await expect(page).toHaveURL(/\/login$/);
  }
});

test("tab draft survives refresh and stays scoped to its UID", async ({
  page,
}) => {
  await page.goto("/");
  const uid = randomUUID();
  const read = () =>
    page.evaluate(async (id) => {
      const modulePath = "/src/utils/profile.ts";
      const { initialDraft } = await import(modulePath);
      return initialDraft(id, "", null);
    }, uid);
  const draft = await read();
  expect(validate(draft.fields, 0)).toBeTruthy();
  draft.fields.fullName = randomUUID();
  draft.fields.college = randomUUID();
  draft.step = 1;
  expect(validate(draft.fields, 0)).toBe("");
  expect(validate(draft.fields, 1)).toBeTruthy();
  await page.evaluate(
    async ({ draft, uid }) => {
      const modulePath = "/src/utils/profile.ts";
      const { draftKey } = await import(modulePath);
      sessionStorage.setItem(draftKey(uid), JSON.stringify(draft));
    },
    { draft, uid },
  );
  await page.reload();
  expect(await read()).toEqual(draft);
  expect(
    await page.evaluate(async () => {
      const modulePath = "/src/utils/profile.ts";
      const { initialDraft } = await import(modulePath);
      return initialDraft(crypto.randomUUID(), "", null).fields.fullName;
    }),
  ).toBe("");
  const fields = {
    ...draft.fields,
    course: "Other",
    graduationYear: String(new Date().getFullYear()),
    semester: "2",
    careerGoal: "Undecided",
  };
  expect(validate(fields, 1)).toBe("");
  expect(validate(fields, 2)).toBe("");
  expect(profileInput(fields).semester).toBe(2);
  expect(profileInput(fields)).not.toHaveProperty("uid");
});

for (const width of [375, 1280]) {
  test(
    "wizard controls, validation and refresh at " + width,
    async ({ page }) => {
      await page.setViewportSize({ width, height: 812 });
      const uid = randomUUID();
      async function mount() {
        await page.goto("/login");
        await page.getByRole("heading", { name: "Welcome back" }).waitFor();
        await page.evaluate(async (id) => {
          const path = "/tests/mountForm.tsx";
          const { mountForm } = await import(path);
          mountForm(id);
        }, uid);
      }
      await mount();
      await expect(page.getByLabel("Full name")).toHaveValue(uid);
      await expect(page.getByLabel("Verified email")).not.toBeEditable();
      await page.getByText("Next", { exact: true }).click();
      await expect(page.getByRole("alert")).toBeVisible();
      await page.getByLabel("College or university").fill(randomUUID());
      await page.getByText("Next", { exact: true }).click();
      await page.getByLabel("Course").selectOption("BCA");
      await page.getByLabel("Current semester").fill("2");
      await page
        .getByLabel("Graduation year")
        .fill(String(new Date().getFullYear() + 1));
      await page.getByText("Next", { exact: true }).click();
      await expect(page.getByRole("radio")).toHaveCount(8);
      await page.getByLabel("Undecided").check();
      await page.getByText("Back", { exact: true }).click();
      await expect(page.getByLabel("Current semester")).toHaveValue("2");
      await mount();
      await expect(page.getByLabel("Course")).toHaveValue("BCA");
      await page.getByText("Next", { exact: true }).click();
      await expect(page.getByLabel("Undecided")).toBeChecked();
      await page.evaluate(() => document.documentElement.classList.add("dark"));
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBe(width);
    },
  );
}
