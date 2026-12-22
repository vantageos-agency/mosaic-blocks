/**
 * MosaicHistoryTimeline — vertical, read-only list of dated events
 *
 * Presentational. Renders a semantic `<ol>` of events in the order the host gives
 * (no sorting), each with actor, label, optional description and a `<time>` formatted
 * with Intl.DateTimeFormat(locale). Mosaic has no locale provider: `locale` (BCP-47)
 * is a required prop. `timeZone` (IANA name) sets the zone the times are shown in;
 * without it they follow the machine's own zone. An `at` that cannot be parsed is
 * shown as the raw value with no `datetime` attribute rather than throwing.
 *
 * Pattern: MosaicDocumentUpload.tsx. No "use client" — prepend-use-client.mjs adds it
 * to dist. Design tokens only. Every user-facing string (heading, aria-label, empty
 * message) is a required caller-supplied prop — zero hardcoded copy.
 *
 * @example
 * <MosaicHistoryTimeline
 *   events={events}
 *   locale="fr-FR"
 *   heading="History"
 *   ariaLabel="Movement timeline"
 *   emptyMessage="No movement recorded"
 * />
 */

import type * as React from "react";
import { useId } from "react";

function cn(...classes: (string | undefined | null | false)[]): string {
  return classes.filter(Boolean).join(" ");
}

export interface MosaicHistoryTimelineEvent {
  /** Stable id — React key. */
  id: string;
  /** Who did it, displayed as-is. */
  actor: string;
  /**
   * When: epoch milliseconds, or a full ISO 8601 date-time WITH an offset
   * (`2026-12-12T09:30:00Z`). Do not pass a date-only string such as `2026-12-12`:
   * it parses as UTC midnight and displays as the previous day west of UTC.
   */
  at: string | number;
  /** What happened, host-localized. */
  label: string;
  /** Optional detail, host-localized. */
  description?: string;
}

export interface MosaicHistoryTimelineProps {
  /** Events, rendered in the order given. */
  events: MosaicHistoryTimelineEvent[];
  /** BCP-47 locale tag supplied by the host, e.g. `fr-FR`. Required, no default. */
  locale: string;
  /**
   * IANA time zone the times are shown in, e.g. `Europe/Paris`. Pass it when the
   * times belong to a place (an office) rather than to the reader. Without it they
   * follow the zone of the machine that renders. An unknown name throws a RangeError.
   */
  timeZone?: string;
  /** Visible heading. Required, no default. */
  heading: string;
  /** Accessible name of the list. Required, no default. */
  ariaLabel: string;
  /** Message shown when there are no events. Required, no default. */
  emptyMessage: string;
  /** Additional Tailwind classes on the root element. */
  className?: string;
  /** React 19 ref prop — forwarded to the root element. */
  ref?: React.Ref<HTMLDivElement>;
}

/**
 * MosaicHistoryTimeline — production history-timeline block for @vantageos/mosaic-blocks.
 */
export function MosaicHistoryTimeline({
  events,
  locale,
  timeZone,
  heading,
  ariaLabel,
  emptyMessage,
  className,
  ref,
}: MosaicHistoryTimelineProps) {
  const headingId = useId();
  const formatter = new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone,
  });

  return (
    <div ref={ref} data-slot="history-timeline" className={cn("flex flex-col gap-3", className)}>
      <p id={headingId} data-slot="history-timeline-heading" className="text-sm font-semibold">
        {heading}
      </p>
      {events.length === 0 ? (
        <p data-slot="history-timeline-empty" className="text-sm text-muted-foreground">
          {emptyMessage}
        </p>
      ) : (
        <ol
          data-slot="history-timeline-list"
          aria-label={ariaLabel}
          className="flex flex-col border-l border-border"
        >
          {events.map((event) => {
            const date = new Date(event.at);
            const valid = !Number.isNaN(date.getTime());
            return (
              <li
                key={event.id}
                data-slot="history-timeline-event"
                data-event-id={event.id}
                className="relative flex flex-col gap-0.5 pb-4 pl-4 last:pb-0"
              >
                <span
                  aria-hidden="true"
                  className="absolute -left-1 top-1.5 size-2 rounded-full bg-foreground"
                />
                <p data-slot="history-timeline-label" className="text-sm font-medium">
                  {event.label}
                </p>
                <p className="flex flex-wrap gap-x-2 text-xs text-muted-foreground">
                  <span data-slot="history-timeline-actor">{event.actor}</span>
                  <time
                    data-slot="history-timeline-time"
                    dateTime={valid ? date.toISOString() : undefined}
                  >
                    {valid ? formatter.format(date) : String(event.at)}
                  </time>
                </p>
                {event.description !== undefined && (
                  <p
                    data-slot="history-timeline-description"
                    className="text-sm text-muted-foreground"
                  >
                    {event.description}
                  </p>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}

MosaicHistoryTimeline.displayName = "MosaicHistoryTimeline";
