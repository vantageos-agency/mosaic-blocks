import { type Page, expect, test } from "@playwright/test";

// ── Real-browser hit testing — MosaicToastProvider ────────────────────────────
//
// jsdom does no hit testing: which element takes a click can only be read from a
// real browser with the Tailwind classes compiled. No forced or synthetic click.
const STORY_ID = "components-mosaictoast--pointer-events";

async function open(page: Page) {
  await page.goto(`/iframe.html?id=${STORY_ID}&viewMode=story`);
  await expect(page.locator("[data-slot='toast']")).toBeVisible();
}

async function box(page: Page, selector: string) {
  const found = await page.locator(selector).boundingBox();
  if (!found) throw new Error(`${selector} has no box`);
  return found;
}

test("a real click on the dismiss button dismisses the toast", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: "Dismiss notification" }).click({ timeout: 5_000 });
  await expect(page.getByTestId("dismissals")).toHaveText("1");
  await expect(page.locator("[data-slot='toast']")).toHaveCount(0);
});

test("a real click reaches a direct child that is not a Mosaic toast", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: "Plain child action" }).click({ timeout: 5_000 });
  await expect(page.getByTestId("child-clicks")).toHaveText("1");
});

test("a real click in the container's own padding still reaches the page", async ({ page }) => {
  await open(page);
  const container = await box(page, "[data-slot='toast-provider']");
  const toast = await box(page, "[data-slot='toast']");
  const target = await box(page, "[aria-label='Page button']");

  // The button lies inside the container's box, above the toast: under its padding.
  expect(target.x).toBeGreaterThanOrEqual(container.x);
  expect(target.y).toBeGreaterThanOrEqual(container.y);
  expect(target.x + target.width).toBeLessThanOrEqual(container.x + container.width);
  expect(target.y + target.height).toBeLessThanOrEqual(toast.y);

  await page.getByRole("button", { name: "Page button" }).click({ timeout: 5_000 });
  await expect(page.getByTestId("page-clicks")).toHaveText("1");
});
