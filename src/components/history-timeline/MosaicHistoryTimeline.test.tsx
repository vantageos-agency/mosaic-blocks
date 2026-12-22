/**
 * MosaicHistoryTimeline — tests
 *
 * Coverage: semantic <ol> in the order given; each event shows actor, label,
 * optional description and a <time> formatted with Intl.DateTimeFormat(locale)
 * (ISO string or epoch ms); required heading and aria-label; required empty-state
 * message when there are no events; no hardcoded wording.
 */

import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { MosaicHistoryTimeline } from "./MosaicHistoryTimeline.js";
import type { MosaicHistoryTimelineEvent } from "./MosaicHistoryTimeline.js";

const EVENTS: MosaicHistoryTimelineEvent[] = [
  {
    id: "e1",
    actor: "Camille",
    at: "2026-12-10T08:00:00.000Z",
    label: "Clé remise",
    description: "Remise en main propre",
  },
  { id: "e2", actor: "Dominique", at: Date.UTC(2026, 11, 11, 9, 30), label: "Clé restituée" },
  { id: "e3", actor: "Camille", at: "2026-12-09T08:00:00.000Z", label: "Clé enregistrée" },
];

const BASE_PROPS = {
  events: EVENTS,
  locale: "fr-FR",
  heading: "Historique du trousseau",
  ariaLabel: "Chronologie des mouvements",
  emptyMessage: "Aucun mouvement enregistré",
};

function fmt(locale: string, at: string | number): string {
  return new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }).format(
    new Date(at),
  );
}

describe("MosaicHistoryTimeline", () => {
  it("renders an ordered list named by the required ariaLabel", () => {
    render(<MosaicHistoryTimeline {...BASE_PROPS} />);
    const list = screen.getByRole("list", { name: "Chronologie des mouvements" });
    expect(list.tagName).toBe("OL");
  });

  it("renders the required heading", () => {
    render(<MosaicHistoryTimeline {...BASE_PROPS} />);
    expect(screen.getByText("Historique du trousseau")).toBeTruthy();
  });

  it("keeps the order given by the host, without sorting", () => {
    render(<MosaicHistoryTimeline {...BASE_PROPS} />);
    const items = screen.getAllByRole("listitem");
    expect(items.map((li) => li.getAttribute("data-event-id"))).toEqual(["e1", "e2", "e3"]);
  });

  it("shows actor, label and description for each event", () => {
    render(<MosaicHistoryTimeline {...BASE_PROPS} />);
    const first = screen.getAllByRole("listitem")[0];
    expect(within(first).getByText("Camille")).toBeTruthy();
    expect(within(first).getByText("Clé remise")).toBeTruthy();
    expect(within(first).getByText("Remise en main propre")).toBeTruthy();
  });

  it("omits the description element when there is none", () => {
    const { container } = render(<MosaicHistoryTimeline {...BASE_PROPS} />);
    const second = container.querySelectorAll("[data-slot='history-timeline-event']")[1];
    expect(second.querySelector("[data-slot='history-timeline-description']")).toBeNull();
  });

  it("formats ISO-string and epoch-ms times with Intl.DateTimeFormat(locale) in a <time>", () => {
    render(<MosaicHistoryTimeline {...BASE_PROPS} />);
    const items = screen.getAllByRole("listitem");
    const t1 = items[0].querySelector("time");
    const t2 = items[1].querySelector("time");
    expect(t1?.textContent).toBe(fmt("fr-FR", "2026-12-10T08:00:00.000Z"));
    expect(t1?.getAttribute("datetime")).toBe("2026-12-10T08:00:00.000Z");
    expect(t2?.textContent).toBe(fmt("fr-FR", Date.UTC(2026, 11, 11, 9, 30)));
    expect(t2?.getAttribute("datetime")).toBe(
      new Date(Date.UTC(2026, 11, 11, 9, 30)).toISOString(),
    );
  });

  it("formats with the locale the host supplies", () => {
    const { container } = render(<MosaicHistoryTimeline {...BASE_PROPS} locale="en-US" />);
    expect(container.querySelector("time")?.textContent).toBe(
      fmt("en-US", "2026-12-10T08:00:00.000Z"),
    );
    expect(fmt("en-US", "2026-12-10T08:00:00.000Z")).not.toBe(
      fmt("fr-FR", "2026-12-10T08:00:00.000Z"),
    );
  });

  it("shows every time in the timeZone the host supplies, whatever the machine's own zone", () => {
    const at = Date.UTC(2026, 11, 22, 14, 40);
    const events = [{ id: "z", actor: "A", at, label: "L" }];
    const { container, rerender } = render(
      <MosaicHistoryTimeline {...BASE_PROPS} events={events} timeZone="Europe/Paris" />,
    );
    expect(container.querySelector("time")?.textContent).toMatch(/15:40$/);
    // The machine-readable instant does not move with the zone.
    expect(container.querySelector("time")?.getAttribute("datetime")).toBe(
      "2026-12-22T14:40:00.000Z",
    );
    // A second zone, so a machine that happens to run in the first one cannot pass by luck.
    rerender(<MosaicHistoryTimeline {...BASE_PROPS} events={events} timeZone="Asia/Tokyo" />);
    expect(container.querySelector("time")?.textContent).toMatch(/23:40$/);
  });

  it("renders an unparseable time as the raw value, without a datetime attribute", () => {
    const { container } = render(
      <MosaicHistoryTimeline
        {...BASE_PROPS}
        events={[{ id: "x", actor: "A", at: "not-a-date", label: "L" }]}
      />,
    );
    const time = container.querySelector("time");
    expect(time?.textContent).toBe("not-a-date");
    expect(time?.hasAttribute("datetime")).toBe(false);
  });

  it("renders the required empty-state message and no list when there are no events", () => {
    render(<MosaicHistoryTimeline {...BASE_PROPS} events={[]} />);
    expect(screen.getByText("Aucun mouvement enregistré")).toBeTruthy();
    expect(screen.queryByRole("list")).toBeNull();
    expect(screen.getByText("Historique du trousseau")).toBeTruthy();
  });

  it("exposes data-slot attributes and accepts className", () => {
    const { container } = render(<MosaicHistoryTimeline {...BASE_PROPS} className="my-timeline" />);
    const root = container.querySelector("[data-slot='history-timeline']");
    expect(root?.className).toContain("my-timeline");
    expect(container.querySelectorAll("[data-slot='history-timeline-event']").length).toBe(3);
  });
});
