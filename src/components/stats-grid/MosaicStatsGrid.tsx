/**
 * MosaicStatsGrid — statistics grid section
 *
 * Ported from heyfabrika/styleui components/templates/axis/stats.tsx (MIT).
 * Adapted: props-driven stats array (label + value as strings — no animated counter
 * dependency for portability; consumers may wrap value in their own counter component).
 * Grid layout: border-grid pattern for visual rhythm.
 * Card layout (opt-in, `variant="cards"`): one rounded tile per stat, each with an
 * optional coloured corner accent. The accent colour is a CSS value supplied per
 * item (a theme token such as `var(--color-chart-1)`), or `true` for the
 * `--mosaic-stats-grid-accent` theme token (falling back to `--color-primary`).
 * The library carries no colour of its own.
 */

import type * as React from "react";

// ── Types ─────────────────────────────────────────────────────────────────────

export interface StatItem {
  /** Stat numeric or string value, e.g. "10K+" or "99.9%" */
  value: string;
  /** Human-readable label, e.g. "Active users" */
  label: string;
  /**
   * Corner accent of the tile, rendered by `variant="cards"` only. A CSS colour
   * value, preferably a theme token (`"var(--color-chart-1)"`); `true` uses the
   * `--mosaic-stats-grid-accent` theme token, falling back to `--color-primary`.
   * Omitted: no accent.
   */
  accent?: string | true;
}

/** Theme token an `accent: true` item resolves to. */
const THEME_ACCENT = "var(--mosaic-stats-grid-accent, var(--color-primary))";

export interface MosaicStatsGridProps {
  /** Array of stats to display */
  stats: StatItem[];
  /** Optional section heading */
  heading?: React.ReactNode;
  /** Optional section subtext */
  subtext?: React.ReactNode;
  /**
   * Layout of the stats. `"grid"` (default): the bordered grid. `"cards"`: one
   * rounded tile per stat, with each item's optional corner `accent`.
   * @default "grid"
   */
  variant?: "grid" | "cards";
  className?: string;
  ref?: React.Ref<HTMLElement>;
}

// ── Utility ──────────────────────────────────────────────────────────────────

function cn(...classes: (string | undefined | null | false)[]): string {
  return classes.filter(Boolean).join(" ");
}

// ── Component ─────────────────────────────────────────────────────────────────

/**
 * MosaicStatsGrid — border-grid layout for 2–6 stats. Values are plain strings;
 * wrap in an animated counter component at the consumer level if needed.
 *
 * @example
 * <MosaicStatsGrid
 *   heading="Trusted by thousands"
 *   stats={[
 *     { value: "10K+", label: "Active users" },
 *     { value: "99.9%", label: "Uptime" },
 *     { value: "50+", label: "Countries" },
 *   ]}
 * />
 */
export function MosaicStatsGrid({
  stats,
  heading,
  subtext,
  variant = "grid",
  className,
  ref,
}: MosaicStatsGridProps) {
  return (
    <section ref={ref} className={cn("w-full py-16", className)}>
      {(heading ?? subtext) && (
        <div className="mb-16 flex flex-col items-center gap-3 px-4 text-center">
          {heading && (
            <h2 className="text-3xl font-medium tracking-tight text-foreground sm:text-4xl">
              {heading}
            </h2>
          )}
          {subtext && (
            <p className="max-w-md text-sm text-muted-foreground sm:text-base">{subtext}</p>
          )}
        </div>
      )}

      <div className="mx-auto max-w-5xl px-4">
        {variant === "cards" ? (
          <div
            data-slot="stats-grid-cards"
            className="grid grid-cols-1 gap-4 sm:grid-cols-[repeat(var(--mosaic-stats-grid-columns),minmax(0,1fr))]"
            style={
              {
                "--mosaic-stats-grid-columns": String(Math.min(stats.length, 3)),
              } as React.CSSProperties
            }
          >
            {stats.map((stat) => (
              <div
                key={stat.label}
                data-slot="stats-grid-card"
                className="relative flex flex-col overflow-hidden rounded-xl border border-border bg-card px-6 py-5"
              >
                {stat.accent !== undefined && (
                  <span
                    data-slot="stats-grid-accent"
                    aria-hidden="true"
                    className="pointer-events-none absolute right-0 top-0 size-10 rounded-bl-[2rem] bg-[var(--mosaic-stats-grid-item-accent)]"
                    style={
                      {
                        "--mosaic-stats-grid-item-accent":
                          stat.accent === true ? THEME_ACCENT : stat.accent,
                      } as React.CSSProperties
                    }
                  />
                )}
                <span className="text-3xl font-semibold tracking-tight text-card-foreground tabular-nums">
                  {stat.value}
                </span>
                <p className="mt-1 text-sm text-muted-foreground">{stat.label}</p>
              </div>
            ))}
          </div>
        ) : (
          <div
            className="grid grid-cols-1 border-l border-t border-border"
            style={{
              gridTemplateColumns: `repeat(${Math.min(stats.length, 3)}, minmax(0, 1fr))`,
            }}
          >
            {stats.map((stat) => (
              <div
                key={stat.label}
                className="flex flex-col items-center justify-center border-b border-r border-border py-12 px-6 text-center"
              >
                <span className="text-3xl font-semibold tracking-tight text-foreground md:text-4xl tabular-nums">
                  {stat.value}
                </span>
                <p className="mt-2 text-sm text-muted-foreground">{stat.label}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

MosaicStatsGrid.displayName = "MosaicStatsGrid";
