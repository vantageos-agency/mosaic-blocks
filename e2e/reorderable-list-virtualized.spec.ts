import { type Page, expect, test } from "@playwright/test";

// ── Real-browser test — MosaicReorderableList under `virtualize` ──────────────
//
// jsdom and happy-dom lay nothing out and do not scroll, so they cannot show
// whether a picked-up row stays mounted and focused when a keyboard move carries
// it outside the rendered window. This drives the Storybook story (1000 rows,
// windowed, controlled host) in real Chromium and reads, after every move, the
// element that holds focus, and after the drop, the order `onReorder` received
// (printed by the story in `[data-testid="last-reorder"]`).
const STORY_ID = "components-mosaicreorderablelist--virtualized-with-typeahead";

async function open(page: Page) {
  await page.goto(`/iframe.html?id=${STORY_ID}&viewMode=story`);
  const first = page.locator('[role="option"][data-id="r0"]');
  await expect(first).toBeVisible();
  await first.focus();
  await expect(first).toBeFocused();
}

/** The focused element's row id, whether it is connected, whether it is held, its position. */
function focused(page: Page) {
  return page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null;
    return {
      id: el?.getAttribute("data-id") ?? el?.tagName ?? null,
      connected: !!el?.isConnected,
      held: el?.getAttribute("aria-selected") ?? null,
      posinset: el?.getAttribute("aria-posinset") ?? null,
    };
  });
}

function lastReorder(page: Page) {
  return page.getByTestId("last-reorder");
}

test.describe("MosaicReorderableList — grabbed row under virtualize (real browser)", () => {
  test("End carries the grabbed row to the bottom; it stays focused and the drop fires onReorder", async ({
    page,
  }) => {
    await open(page);
    await page.keyboard.press("Space");
    await page.keyboard.press("End");
    expect(await focused(page)).toEqual({
      id: "r0",
      connected: true,
      held: "true",
      posinset: "1000",
    });
    await page.keyboard.press("Space");
    await expect(lastReorder(page)).toHaveText('{"n":1000,"first":"r1","last":"r0","r0":999}');
  });

  test("Home carries a grabbed bottom row back to the top; the drop fires onReorder", async ({
    page,
  }) => {
    await open(page);
    await page.keyboard.press("Space");
    await page.keyboard.press("End");
    await page.keyboard.press("Space");
    await expect(lastReorder(page)).toHaveText('{"n":1000,"first":"r1","last":"r0","r0":999}');
    // Picked up again where it landed, then sent home.
    await page.keyboard.press("Space");
    await page.keyboard.press("Home");
    expect(await focused(page)).toEqual({ id: "r0", connected: true, held: "true", posinset: "1" });
    await page.keyboard.press("Space");
    await expect(lastReorder(page)).toHaveText('{"n":1000,"first":"r0","last":"r999","r0":0}');
  });

  test("30 ArrowDown moves carry the grabbed row far past the window; the drop fires onReorder", async ({
    page,
  }) => {
    await open(page);
    await page.keyboard.press("Space");
    for (let i = 0; i < 30; i++) await page.keyboard.press("ArrowDown");
    expect(await focused(page)).toEqual({
      id: "r0",
      connected: true,
      held: "true",
      posinset: "31",
    });
    await page.keyboard.press("Space");
    await expect(lastReorder(page)).toHaveText('{"n":1000,"first":"r1","last":"r999","r0":30}');
  });

  test("typeahead reaches an unmounted row: typing 'z' scrolls 'Zulu target' in and focuses it", async ({
    page,
  }) => {
    await open(page);
    await expect(page.locator('[role="option"][data-id="r450"]')).toHaveCount(0);
    await page.keyboard.press("z");
    await expect(page.locator('[role="option"][data-id="r450"]')).toBeFocused();
  });
});

/** Drags a row by `dy` pixels from its middle with real mouse moves, then releases. */
async function drag(page: Page, id: string, dy: number) {
  const box = await page.locator(`[role="option"][data-id="${id}"]`).boundingBox();
  if (!box) throw new Error(`${id} is not mounted`);
  const x = box.x + 40;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y + dy / 2, { steps: 4 });
  await page.mouse.move(x, y + dy, { steps: 4 });
  // The SDK applies pointer moves once per frame.
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => done(null))));
  const shown = await page.locator(`[data-id="${id}"]`).getAttribute("aria-posinset");
  await page.mouse.up();
  return shown;
}

async function scrollList(page: Page, top: number) {
  const list = page.getByRole("listbox");
  await list.evaluate((el, y) => el.scrollTo({ top: y }), top);
  await expect.poll(() => list.evaluate((el) => el.scrollTop)).toBe(top);
}

test.describe("MosaicReorderableList — pointer drag under virtualize (real browser)", () => {
  // Rows are 32 px high; two more pixels carry the pointer past the neighbour's middle.
  for (const [top, id, dy, position] of [
    [0, "r2", 34, "4"],
    [320, "r12", 34, "14"],
    [3216, "r104", 34, "106"],
    [3216, "r104", -66, "103"],
  ] as const) {
    test(`scrolled to ${top}, ${id} dragged by ${dy}px is saved at position ${position}`, async ({
      page,
    }) => {
      await open(page);
      await scrollList(page, top);
      await expect(page.locator(`[role="option"][data-id="${id}"]`)).toBeVisible();
      expect(await drag(page, id, dy)).toBe(position);
      await expect(lastReorder(page)).not.toHaveText("none");
      // The host applied the order it received, so the row's position is the saved one.
      await expect(page.locator(`[role="option"][data-id="${id}"]`)).toHaveAttribute(
        "aria-posinset",
        position,
      );
    });
  }

  test("a drag that stays inside its own row saves nothing", async ({ page }) => {
    await open(page);
    await scrollList(page, 3216);
    expect(await drag(page, "r104", 12)).toBe("105");
    await expect(lastReorder(page)).toHaveText("none");
  });
});
