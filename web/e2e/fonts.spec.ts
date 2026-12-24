import { expect, test } from "@playwright/test";

// WebKit follows the font's hhea table to the letter, where the other engines correct it.
test("the title font has the same baseline in every browser", async ({ page }) => {
  await page.goto("/en");

  const baseline = await page.evaluate(async () => {
    await document.fonts.load("100px Coiny");
    const line = document.createElement("div");
    line.style.font = "100px / 120px Coiny";
    const mark = document.createElement("span");
    mark.style.display = "inline-block";
    line.append("A", mark);
    document.body.append(line);
    return mark.getBoundingClientRect().bottom - line.getBoundingClientRect().top;
  });

  expect(Math.abs(baseline - 85)).toBeLessThanOrEqual(1);
});
