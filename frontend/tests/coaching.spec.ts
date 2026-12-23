import { test, expect } from "@playwright/test";
test.use({ channel: "msedge", baseURL: "http://127.0.0.1:5173" });
test("AI drill adapts and tutor handles keyboard and Hinglish", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  let count = 0;
  await page.exposeFunction(
    "assessmentTest",
    (path: string, body?: { language: string; difficulty: string }) => {
      if (path === "") return { limit: 9, reports: [], role: "Java Developer" };
      if (path === "/practice")
        return {
          topics: { Arrays: "DSA" },
          levels: ["Foundational", "Medium", "Advanced"],
          recommendations: [],
          tasks: [],
        };
      if (path === "/practice/ai")
        return {
          id: String(++count),
          prompt: "First index?",
          topic: "Arrays",
          subject: "DSA",
          kind: "Concept",
          choices: ["0", "1", "2"],
          difficulty: body?.difficulty,
        };
      if (path === "/practice/answer")
        return { correct: true, answer: "0", explanation: "Zero based." };
      if (path === "/tutor") return { reply: body?.language + " example" };
    },
  );
  await page.goto("/login");
  await page.getByRole("heading", { name: "Welcome back" }).waitFor();
  await page.evaluate(async () => {
    const path = "/tests/mountAssessment.tsx";
    await import(path);
  });
  await page.getByText("Try an ungraded AI assessment").click();
  await page.getByText("Generate question").click();
  await page.getByRole("radio").first().check();
  await page.getByText("Submit answer").click();
  await page.getByText("Next question").click();
  await expect(page.locator(".tags")).toContainText("Advanced");
  await page.evaluate(() => document.documentElement.classList.add("dark"));
  await page.getByRole("button", { name: "AI tutor" }).click();
  await page.getByLabel("Reply in").selectOption("Hinglish");
  await page.getByLabel("Your question").fill("Arrays?");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByRole("log")).toContainText("Hinglish example");
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(375);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

