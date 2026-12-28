import { expect, test } from "@playwright/test";

// ── Real-browser check — MosaicDocumentTable, cells drawn by the host ─────────
//
// jsdom has no layout and no keyboard focus order: that a badge fits its row, and
// that Tab and Enter reach a link inside a grid cell, can only be seen in a browser.
test.beforeEach(async ({ page }) => {
  await page.goto("/iframe.html?id=components-mosaicdocumenttable--rich-cells&viewMode=story");
  await expect(page.locator("[data-slot='document-table-cell']")).toHaveCount(6);
});

test("badges and links fit inside their cells", async ({ page }) => {
  const outside = await page.locator("[data-slot='document-table-cell']").evaluateAll((cells) =>
    cells.flatMap((cell) => {
      const box = cell.closest(".ag-cell")?.getBoundingClientRect();
      return [...cell.children].flatMap((child) => {
        const c = child.getBoundingClientRect();
        const fits = box && c.height > 0 && c.top >= box.top - 0.5 && c.bottom <= box.bottom + 0.5;
        return fits
          ? []
          : [`${child.textContent}: ${c.top}-${c.bottom} in ${box?.top}-${box?.bottom}`];
      });
    }),
  );
  expect(outside).toEqual([]);
});

test("Tab goes from the row's button to its link; Enter follows it and opens no row", async ({
  page,
}) => {
  await page.getByRole("button", { name: "Invoice 1" }).focus();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "invoice-1.pdf" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/#invoice-1\.pdf$/);
  await expect(page.locator("[data-slot='story-panel']")).toHaveCount(0);
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Invoice 2" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("[data-slot='story-panel']")).toHaveText("Open: Invoice 2");
});

test("Tab goes through every row and out of the table, and back", async ({ page }) => {
  const focused = () => page.evaluate(() => document.activeElement?.textContent ?? "");
  const inTable = () =>
    page.evaluate(() => document.activeElement?.closest("[data-slot='document-table']") != null);
  await page.getByRole("button", { name: "Invoice 1" }).focus();
  for (const stop of [
    "invoice-1.pdf",
    "Invoice 2",
    "invoice-2.pdf",
    "Invoice 3",
    "invoice-3.pdf",
  ]) {
    await page.keyboard.press("Tab");
    expect(await focused()).toBe(stop);
  }
  for (const stop of ["Invoice 3", "invoice-2.pdf"]) {
    await page.keyboard.press("Shift+Tab");
    expect(await focused()).toBe(stop);
  }
  await page.getByRole("link", { name: "invoice-3.pdf" }).focus();
  // One stop at most on the grid's own edge, then the page.
  await page.keyboard.press("Tab");
  if (await inTable()) await page.keyboard.press("Tab");
  expect(await inTable()).toBe(false);
});

test("a click on a badge opens its row, a click on a link does not", async ({ page }) => {
  await page.getByRole("link", { name: "invoice-3.pdf" }).click();
  await expect(page).toHaveURL(/#invoice-3\.pdf$/);
  await expect(page.locator("[data-slot='story-panel']")).toHaveCount(0);
  await page.getByText("To check").click();
  await expect(page.locator("[data-slot='story-panel']")).toHaveText("Open: Invoice 2");
});

test("Tab from the page goes through the headers, every row, and out; Shift+Tab comes back by the last row", async ({
  page,
}) => {
  const focused = () => page.evaluate(() => document.activeElement?.textContent?.trim() ?? "");
  const rows = [
    "Invoice 1",
    "invoice-1.pdf",
    "Invoice 2",
    "invoice-2.pdf",
    "Invoice 3",
    "invoice-3.pdf",
  ];
  await page.getByRole("button", { name: "Before" }).focus();
  const stops: string[] = [];
  for (let i = 0; i < 14 && stops.at(-1) !== "After"; i++) {
    await page.keyboard.press("Tab");
    stops.push(await focused());
  }
  expect(stops.at(-1)).toBe("After");
  expect(stops.filter((stop) => rows.includes(stop))).toEqual(rows);

  await page.keyboard.press("Shift+Tab");
  expect(await focused()).toBe("invoice-3.pdf");
  await page.keyboard.press("Shift+Tab");
  expect(await focused()).toBe("Invoice 3");
});
