import { expect, test } from "@playwright/test";

// ── Real-browser geometry — MosaicStepPipeline, horizontal ────────────────────
//
// jsdom lays nothing out, so "the label is under its circle" and "the line joins
// the circles" can only be measured in a browser. Every step is measured, the
// first and the last included, at the width of a phone and wide.
const STORIES = [
  [2, "components-mosaicsteppipeline--two-steps"],
  [3, "components-mosaicsteppipeline--three-steps"],
  [4, "components-mosaicsteppipeline--four-steps"],
  [5, "components-mosaicsteppipeline--five-steps"],
] as const;

for (const width of [390, 672, 1280]) {
  for (const [count, storyId] of STORIES) {
    test(`${count} steps at ${width} px: labels under their circles, circles joined`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.goto(`/iframe.html?id=${storyId}&viewMode=story`);
      await expect(page.locator("[data-slot='step']")).toHaveCount(count);

      const measured = await page.locator("[data-slot='step-pipeline']").evaluate((root) => {
        const box = (el: Element) => {
          const { left, right } = el.getBoundingClientRect();
          return { left, right, centre: (left + right) / 2 };
        };
        const all = (slot: string) => [...root.querySelectorAll(`[data-slot='${slot}']`)].map(box);
        return {
          circles: all("step-indicator"),
          labels: all("step-label"),
          lines: all("step-connector"),
          overflow: root.scrollWidth - root.clientWidth,
        };
      });

      expect(measured.circles).toHaveLength(count);
      for (const [index, circle] of measured.circles.entries()) {
        const offset = Math.abs(circle.centre - (measured.labels[index]?.centre ?? Number.NaN));
        expect(offset, `step ${index + 1}: label centre to circle centre`).toBeLessThan(2);
      }

      // Two half lines per gap: circle -> half -> half -> next circle, no hole.
      expect(measured.lines).toHaveLength(2 * (count - 1));
      for (let gap = 0; gap < count - 1; gap++) {
        const chain = [
          measured.circles[gap],
          measured.lines[2 * gap],
          measured.lines[2 * gap + 1],
          measured.circles[gap + 1],
        ];
        for (let i = 0; i < chain.length - 1; i++) {
          const hole = Math.abs(
            (chain[i + 1]?.left ?? Number.NaN) - (chain[i]?.right ?? Number.NaN),
          );
          expect(hole, `gap ${gap + 1}, joint ${i + 1}`).toBeLessThan(1);
        }
      }

      expect(measured.overflow).toBeLessThanOrEqual(0);
    });
  }
}

// The narrowest phones. The cells have to shrink with the room they are given, or
// the last name goes past the edge of the dialog that holds the pipeline.
for (const width of [320, 340, 360, 390]) {
  test(`4 steps in a dialog at ${width} px: every name is whole and inside`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto(
      "/iframe.html?id=components-mosaicsteppipeline--four-steps-in-dialog&viewMode=story",
    );
    await expect(page.locator("[data-slot='step']")).toHaveCount(4);

    const measured = await page.locator("[data-slot='step-pipeline']").evaluate((root) => {
      const box = (el: Element) => {
        const { left, right, height } = el.getBoundingClientRect();
        return { left, right, height, centre: (left + right) / 2 };
      };
      const all = (slot: string) => [...root.querySelectorAll(`[data-slot='${slot}']`)].map(box);
      return {
        root: box(root),
        labels: all("step-label"),
        circles: all("step-indicator"),
        overflow: root.scrollWidth - root.clientWidth,
        pageOverflow: document.documentElement.scrollWidth - window.innerWidth,
      };
    });

    expect(measured.root.right - measured.root.left).toBeCloseTo(width - 48, 0);
    expect(measured.overflow).toBeLessThanOrEqual(0);
    expect(measured.pageOverflow).toBeLessThanOrEqual(0);
    expect(measured.labels).toHaveLength(4);
    for (const [index, label] of measured.labels.entries()) {
      const name = `step ${index + 1}`;
      expect(label.left, `${name}: left edge`).toBeGreaterThanOrEqual(measured.root.left);
      expect(label.right, `${name}: right edge`).toBeLessThanOrEqual(measured.root.right);
      expect(label.left, `${name}: clear of the previous name`).toBeGreaterThan(
        measured.labels[index - 1]?.right ?? Number.NEGATIVE_INFINITY,
      );
      expect(label.height, `${name}: on one line`).toBeLessThan(24);
      const offset = Math.abs(label.centre - (measured.circles[index]?.centre ?? Number.NaN));
      expect(offset, `${name}: label centre to circle centre`).toBeLessThan(2);
    }
  });
}
