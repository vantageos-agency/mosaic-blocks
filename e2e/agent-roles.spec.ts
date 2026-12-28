import { type Page, expect, test } from "@playwright/test";

// ── Real browser — MosaicAgentRoleEditor / MosaicAgentRolePicker ──────────────
//
// Layout (320 px), real checkbox clicks through their labels and focus after the
// confirmation dialog are not readable from jsdom.
const story = (id: string) => `/iframe.html?id=components-mosaicagent${id}&viewMode=story`;

const noHorizontalOverflow = (page: Page) =>
  expect
    .poll(() =>
      page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      ),
    )
    .toBeLessThanOrEqual(0);

test("a read-only tick is saved and read back from the host callback", async ({ page }) => {
  await page.goto(story("roleeditor--default"));
  await page.getByRole("button", { name: "New role" }).click();
  await page.getByRole("textbox", { name: "Role name" }).fill("Reader");
  await page.getByRole("checkbox", { name: "Billing Read" }).click();
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByTestId("payload")).toHaveText(
    JSON.stringify({
      name: "Reader",
      domains: [{ domain: "billing", read: true, write: false }],
      add: [],
      remove: [],
    }),
  );
});

test("after a confirmed delete the focus is on the create button", async ({ page }) => {
  await page.goto(story("roleeditor--default"));
  await page.getByRole("button", { name: "Delete role Accountant" }).click();
  await page.getByRole("button", { name: "Delete for good" }).click();
  await expect(page.getByRole("button", { name: "Delete role Accountant" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "New role" })).toBeFocused();
});

test("a refused read shows the refusal, not an empty list", async ({ page }) => {
  await page.goto(story("roleeditor--load-refused"));
  await expect(page.getByRole("alert")).toContainText("role-not-admin");
  await expect(page.getByText("No role yet")).toHaveCount(0);
});

test("a refused save keeps the draft and shows the refusal", async ({ page }) => {
  await page.goto(story("roleeditor--write-refused"));
  await page.getByRole("button", { name: "New role" }).click();
  await page.getByRole("textbox", { name: "Role name" }).fill("Boss");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("alert")).toContainText("role-not-admin");
  await expect(page.getByRole("textbox", { name: "Role name" })).toHaveValue("Boss");
});

test("one role is picked", async ({ page }) => {
  await page.goto(story("rolepicker--default"));
  await page.getByRole("radio", { name: "Accountant" }).click();
  await page.getByRole("radio", { name: "Support desk" }).click();
  await expect(page.getByRole("radio", { checked: true })).toHaveCount(1);
  await expect(page.getByTestId("picked")).toHaveText("support");
});

test("nothing overflows a 320 px screen", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto(story("roleeditor--default"));
  await page.getByRole("button", { name: /^Edit role AnExtremely/ }).click();
  await expect(page.getByRole("textbox", { name: "Role name" })).toBeVisible();
  await noHorizontalOverflow(page);
  await page.goto(story("rolepicker--default"));
  await expect(page.getByRole("radiogroup")).toBeVisible();
  await noHorizontalOverflow(page);
});
