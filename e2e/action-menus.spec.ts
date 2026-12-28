import { type Locator, type Page, expect, test } from "@playwright/test";

// ── Real-browser keyboard — the blocks' action menus ──────────────────────────
//
// jsdom applies no stylesheet and computes no Tab destination, so "the trigger is
// visible once it has the focus" and "Tab really lands on the next control" can only
// be checked in a browser.

const story = (id: string) => `/iframe.html?id=${id}&viewMode=story`;

/** Reaches the control the way a keyboard user does, one Tab at a time. */
async function tabTo(page: Page, control: Locator) {
  await expect(control).toBeAttached();
  for (let step = 0; step < 30; step++) {
    await page.keyboard.press("Tab");
    if (await control.evaluate((el) => el === document.activeElement)) return;
  }
  throw new Error("the control was not reached with 30 presses of Tab");
}

/**
 * Tab (or Shift+Tab) from the open menu of `trigger` closes it and lands where the same
 * key goes from the closed trigger.
 */
async function expectTabToMoveOn(page: Page, trigger: Locator, key: "Tab" | "Shift+Tab") {
  await trigger.focus();
  await page.keyboard.press(key);
  const neighbour = await page.evaluateHandle(() => document.activeElement);
  expect(await neighbour.evaluate((el) => el !== document.body)).toBe(true);

  await trigger.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("menuitem").first()).toBeFocused();
  await page.keyboard.press(key);
  await expect(page.getByRole("menu")).toHaveCount(0);
  expect(await neighbour.evaluate((el) => el === document.activeElement)).toBe(true);
}

test("(a) ModuleLibrary: the trigger shows under the keyboard and the menu works", async ({
  page,
  isMobile,
}) => {
  await page.goto(story("components-mosaicmodulelibrary--default"));
  const trigger = page.getByRole("button", { name: "Item actions" });
  // A hovering pointer sees nothing at rest; a touch screen, which cannot hover, sees it.
  await expect(trigger).toHaveCSS("opacity", isMobile ? "1" : "0");

  await tabTo(page, trigger);
  await expect(trigger).toHaveCSS("opacity", "1");

  await page.keyboard.press("Enter");
  const items = page.getByRole("menuitem");
  await expect(items.first()).toBeFocused();
  await expect(trigger).toHaveCSS("opacity", "1");
  await page.keyboard.press("ArrowDown");
  await expect(items.nth(1)).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);
  await expect(trigger).toBeFocused();
  await expect(trigger).toHaveCSS("opacity", "1");
});

test("(b) AgentCard: Tab leaves the open menu for the control after the trigger", async ({
  page,
}) => {
  await page.goto(story("components-mosaicagentcard--active"));
  const trigger = page.getByRole("button", { name: "Agent actions" });
  await expectTabToMoveOn(page, trigger, "Tab");
  await expect(page.getByRole("button", { name: "Pause" })).toBeFocused();
});

test("(b) MemberList: Tab and Shift+Tab leave the open menu on both sides", async ({ page }) => {
  await page.goto(story("components-mosaicorgpanel--default"));
  await page.getByRole("button", { name: "Members", exact: true }).click();
  const triggers = page.getByRole("button", { name: "Member actions" });
  await expect(triggers).toHaveCount(3);
  await expectTabToMoveOn(page, triggers.nth(1), "Tab");
  await expectTabToMoveOn(page, triggers.nth(1), "Shift+Tab");
});

test("(c) QuickAgentSelector: the remove button shows when focused", async ({ page, isMobile }) => {
  await page.goto(story("components-mosaicquickagentselector--default"));
  const remove = page.getByRole("button", { name: "Remove Strategy Analyst" });
  await expect(remove).toHaveCSS("opacity", isMobile ? "1" : "0");
  await tabTo(page, remove);
  await expect(remove).toHaveCSS("opacity", "1");
});
