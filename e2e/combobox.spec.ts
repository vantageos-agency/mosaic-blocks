import { expect, test } from "@playwright/test";

// ── Real-browser keyboard navigation — MosaicCombobox ─────────────────────────
//
// Several keystrokes whose filtered list does not change between them ("a" then
// "l" both match Alpha and Alpine), then ArrowDown, then Enter: the SECOND item
// must be selected. Driven through the Storybook build in real Chromium, with
// real key events — no jsdom, no user-event.
const STORIES = [
  ["default mode", "components-mosaiccombobox--default"],
  ["host-filtered mode", "components-mosaiccombobox--host-filtered"],
] as const;

for (const [mode, storyId] of STORIES) {
  test.describe(`MosaicCombobox — real browser — ${mode}`, () => {
    test("type 'al', ArrowDown, Enter selects Alpine, not Alpha", async ({ page }) => {
      await page.goto(`/iframe.html?id=${storyId}&viewMode=story`);

      const input = page.getByRole("combobox");
      await input.click();
      await input.pressSequentially("al");

      const options = page.getByRole("option");
      await expect(options).toHaveText(["Alpha", "Alpine"]);
      await expect(options.first()).toHaveAttribute("data-highlighted", "");

      await page.keyboard.press("ArrowDown");
      await expect(options.nth(1)).toHaveAttribute("data-highlighted", "");
      await expect(options.first()).not.toHaveAttribute("data-highlighted", "");

      await page.keyboard.press("Enter");
      await expect(page.getByTestId("selected")).toHaveText("Selected: alpine");
    });
  });
}
