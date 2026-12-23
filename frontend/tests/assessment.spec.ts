import { test, expect } from "@playwright/test";
import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { once } from "node:events";
import { resolve } from "node:path";

test.use({ channel: "msedge", baseURL: "http://127.0.0.1:5173" });
test("assessment and report pages are protected", async ({ page }) => {
  for (const path of [
    "/assessment",
    "/reports",
    "/roadmap",
    "/practice",
    "/mistakes",
    "/progress",
  ]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/login$/);
  }
});
test("real assessment API, browser navigation, resume and report", async ({
  page,
}) => {
  test.setTimeout(60000);
  page.setDefaultTimeout(7000);
  const cwd = resolve("../backend");
  const child = spawn(
    resolve(
      cwd,
      process.platform === "win32"
        ? ".venv/Scripts/python.exe"
        : ".venv/bin/python",
    ),
    ["-m", "tests.assessment_browser"],
    { cwd, windowsHide: true, stdio: ["pipe", "pipe", "inherit"] },
  );
  const lines = createInterface({ input: child.stdout })[
    Symbol.asyncIterator
  ]();
  let requests = 0;
  await page.exposeFunction(
    "assessmentTest",
    async (path: string, body?: object) => {
      if (path === "/roadmaps" && body) requests++;
      child.stdin.write(JSON.stringify([path, body]) + "\n");
      const line = await lines.next();
      if (line.done) throw Error("Test backend exited");
      return JSON.parse(line.value);
    },
  );
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  async function mount() {
    await page.goto("/login");
    await page.getByRole("heading", { name: "Welcome back" }).waitFor();
    await page.evaluate(async () => {
      const path = "/tests/mountAssessment.tsx";
      await import(path);
    });
  }
  try {
    await page.setViewportSize({ width: 375, height: 820 });
    await mount();
    await page.getByText("Start assessment", { exact: true }).click();
    const progress = page.getByRole("progressbar");
    await expect(progress).toBeVisible();
    const limit = Number(await progress.getAttribute("max"));
    expect(limit).toBeGreaterThanOrEqual(3);
    for (let i = 0; i < limit; i++) {
      await expect(progress).toHaveAttribute("value", String(i));
      if (i === 1) {
        const before = await page.locator(".prompt").innerText();
        await mount();
        await expect(progress).toHaveAttribute("value", "1");
        expect(await page.locator(".prompt").innerText()).toBe(before);
        await page
          .getByRole("button", { name: "Question 1", exact: true })
          .click();
        await expect(page.getByRole("radio").first()).toBeDisabled();
        await page.getByText("Return to question").click();
      }
      await page.getByRole("radio").first().check();
      await page.getByText("Submit answer").click();
    }
    await page.getByText("Finish assessment").click();
    await page.getByText("View skill gap report").click();
    await expect(page.locator(".review")).toHaveCount(limit);
    await page.locator(".review summary").first().click();
    await expect(page.getByText(/Your answer/).first()).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(375);
    await page.setViewportSize({ width: 1366, height: 900 });
    await page.evaluate(() => document.documentElement.classList.add("dark"));
    await expect(page.getByText("Topic evidence")).toBeVisible();
    await page.getByText(/Open personalised roadmap/).click();
    await page.getByLabel("Minutes per day").fill("20");
    expect(requests).toBe(0);
    await page.getByRole("button", { name: "Generate roadmap" }).click();
    await expect(page.getByText("Personalised feedback")).toBeVisible();
    await page.getByRole("button", { name: /Continue learning/ }).click();
    await expect(page.locator(".studyItem").first()).toBeFocused();
    await page.getByRole("checkbox").first().click();
    await expect(page.getByRole("checkbox").first()).toBeChecked();
    await page.getByText("Show hint").first().click();
    await page.getByRole("link", { name: "Source report" }).click();
    await page.getByText(/Open personalised roadmap/).click();
    await expect(page.getByRole("checkbox").first()).toBeChecked();
    expect(requests).toBe(1);
    await page.getByRole("button", { name: "Regenerate" }).click();
    await page.getByText("Generate new version").click();
    await expect(page.getByRole("checkbox").first()).not.toBeChecked();
    await expect(
      page.getByLabel("Saved roadmaps").locator("option"),
    ).toHaveCount(2);
    expect(requests).toBe(2);
    await page.setViewportSize({ width: 375, height: 820 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(375);
    await page.getByRole("link", { name: "Source report" }).click();
    await page.getByRole("link", { name: /Practice centre/ }).click();
    await page
      .getByRole("combobox", { name: "Topic", exact: true })
      .selectOption("Joins");
    await page.getByLabel("Difficulty").selectOption("Medium");
    await page.getByRole("button", { name: "Start practice" }).click();
    await page.getByRole("radio", { name: "2", exact: true }).check();
    await page.getByText("Submit answer").click();
    await expect(page.getByText("Incorrect", { exact: true })).toBeVisible();
    await page.getByRole("link", { name: "Mistake notebook" }).click();
    await page
      .getByRole("combobox", { name: "Subject", exact: true })
      .selectOption("DBMS");
    await page
      .getByRole("combobox", { name: "Topic", exact: true })
      .selectOption("Joins");
    await page.locator(".entry summary").first().click();
    await page.getByText("Retry question").first().click();
    await page.getByRole("radio", { name: "3", exact: true }).check();
    await page.getByText("Submit answer").click();
    await expect(page.getByText("Correct", { exact: true })).toBeVisible();
    await page.getByText("Back to notebook").click();
    await expect(page.getByText(/Latest correct/).first()).toBeVisible();
    await page.getByRole("link", { name: /Progress analytics/ }).click();
    await expect(page.getByText("Topic performance")).toBeVisible();
    await page.getByRole("button", { name: "Practice", exact: true }).click();
    await expect(page.locator(".entry")).toHaveCount(2);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(375);
    expect(errors).toEqual([]);
  } finally {
    child.stdin.end();
    if (child.exitCode === null) await once(child, "exit");
  }
});
