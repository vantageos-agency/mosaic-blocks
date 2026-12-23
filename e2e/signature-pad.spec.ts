import { type Page, expect, test } from "@playwright/test";

// ── Real-browser canvas — MosaicSignaturePad ──────────────────────────────────
//
// jsdom has no canvas: that a drawing is really back after the pad is mounted
// again can only be read from the pixels of a real one.
const STORY_ID = "components-mosaicsignaturepad--mounted-again";

const picture = (page: Page) =>
  page.locator("canvas").evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL("image/png"));

async function draw(page: Page, from: number, to: number) {
  const box = await page.locator("canvas").boundingBox();
  if (!box) throw new Error("canvas has no box");
  await page.mouse.move(box.x + box.width * from, box.y + box.height * 0.3);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * to, box.y + box.height * 0.7, { steps: 5 });
  await page.mouse.up();
}

test("a pad mounted again shows the signature its host kept, and can still be used", async ({
  page,
}) => {
  await page.goto(`/iframe.html?id=${STORY_ID}&viewMode=story`);
  const pad = page.locator("[data-slot='signature-pad']");
  const clear = page.getByRole("button", { name: "Clear" });
  await expect(pad).toHaveAttribute("data-empty", "true");
  const blank = await picture(page);

  await draw(page, 0.2, 0.6);
  const signed = await picture(page);
  expect(signed).not.toBe(blank);

  await page.getByRole("button", { name: "Mount again" }).click();
  await expect(page.getByTestId("mount")).toHaveText("2");
  await expect.poll(() => picture(page)).toBe(signed);
  await expect(pad).toHaveAttribute("data-empty", "false");
  await expect(clear).toBeEnabled();

  await draw(page, 0.7, 0.9);
  const signedMore = await picture(page);
  expect(signedMore).not.toBe(signed);
  await page.getByRole("button", { name: "Mount again" }).click();
  await expect(page.getByTestId("mount")).toHaveText("3");
  await expect.poll(() => picture(page)).toBe(signedMore);

  await clear.click();
  await page.getByRole("button", { name: "Mount again" }).click();
  await expect(page.getByTestId("mount")).toHaveText("4");
  await expect(pad).toHaveAttribute("data-empty", "true");
  expect(await picture(page)).toBe(blank);
});
