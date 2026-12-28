import { type Page, expect, test } from "@playwright/test";

// ── Real-browser check — GrilleRegistre, `suppressCellFocus` with `pagination` ─
//
// jsdom has no keyboard focus order: that Tab leaves the grid, through the rows and
// then the paging panel, can only be seen in a browser.

/** Presses `key` until the button `end` of the page, and returns where the focus went. */
async function walk(page: Page, key: "Tab" | "Shift+Tab", end: string): Promise<string[]> {
  const stops: string[] = [];
  for (let i = 0; i < 40 && stops.at(-1) !== end; i++) {
    await page.keyboard.press(key);
    stops.push(
      await page.evaluate(() => {
        const el = document.activeElement;
        if (el?.closest(".ag-paging-panel")) return "panel";
        if (el?.closest(".ag-header")) return "header";
        return el?.textContent?.trim() ?? "";
      }),
    );
  }
  return stops;
}

/** The stops without the grid's own edges, repeats joined. */
const parts = (stops: string[]) => stops.filter((stop, i) => stop !== "" && stop !== stops[i - 1]);

const cases = [
  { story: "paginated-buttons", rows: [1, 2, 3, 4, 5].map((n) => `Contract ${n}`) },
  { story: "paginated-text", rows: [] },
  { story: "paginated-empty", rows: [] },
];

for (const { story, rows } of cases) {
  test(`${story}: Tab goes through the headers, the rows and the paging panel, then out; and back`, async ({
    page,
  }) => {
    await page.goto(`/iframe.html?id=components-grilleregistre--${story}&viewMode=story`);
    await expect(page.locator(".ag-paging-panel")).toBeVisible();
    if (rows.length > 0)
      await expect(page.getByRole("button", { name: "Contract" })).toHaveCount(5);

    await page.getByRole("button", { name: "Before" }).focus();
    expect(parts(await walk(page, "Tab", "After"))).toEqual(["header", ...rows, "panel", "After"]);

    expect(parts(await walk(page, "Shift+Tab", "Before"))).toEqual([
      "panel",
      ...[...rows].reverse(),
      "header",
      "Before",
    ]);
  });
}
