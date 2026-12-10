"use client";

/**
 * MosaicVirtualList — a long list that keeps only the rows in view in the DOM.
 *
 * Built on @ui-sdk/core's `createVirtualizer` (bound in `use-virtual-rows.ts`): the
 * list is a scroller `height` pixels tall holding a box as tall as every row
 * together, and only the rows in view, plus the SDK's overscan, are rendered inside
 * it, each absolutely placed at its offset. Scrolling moves that window. Each row
 * keeps `aria-setsize` / `aria-posinset` true to the full list, so a screen reader
 * announces "row 2501 of 5000" even though most rows are not mounted.
 *
 * Rows are fixed height (`rowHeight`). The library ships no words: the list's
 * accessible name is the host's `aria-label`, and row content is `renderItem`.
 */
import * as React from "react";
import { useVirtualRows } from "./use-virtual-rows.js";

function cn(...classes: (string | undefined | null | false)[]): string {
  return classes.filter(Boolean).join(" ");
}

export interface MosaicVirtualListProps<T> {
  /** Every row of the list. Only the ones in view are rendered. */
  items: readonly T[];
  /** Stable key of a row (an id), used as the React key and to follow rows across sorts. */
  getKey: (item: T, index: number) => string;
  /** Content of one row. */
  renderItem: (item: T, index: number) => React.ReactNode;
  /** Height of one row, in pixels. */
  rowHeight: number;
  /** Height of the scrolling viewport, in pixels. */
  height: number;
  /** Rows rendered past each edge of the viewport. Defaults to the UI SDK's. */
  overscan?: number;
  /** Called when the rendered rows come near the end of the list, once per row count. */
  onEndReached?: () => void;
  /** Accessible name of the list. Host-supplied: the library ships no words. */
  "aria-label": string;
  className?: string;
  itemClassName?: string;
}

export function MosaicVirtualList<T>({
  items,
  getKey,
  renderItem,
  rowHeight,
  height,
  overscan,
  onEndReached,
  "aria-label": ariaLabel,
  className,
  itemClassName,
}: MosaicVirtualListProps<T>) {
  const itemsRef = React.useRef(items);
  itemsRef.current = items;
  const getKeyRef = React.useRef(getKey);
  getKeyRef.current = getKey;
  const keyAt = React.useCallback((index: number) => {
    const item = itemsRef.current[index];
    return item === undefined ? String(index) : getKeyRef.current(item, index);
  }, []);

  const { rows, size, scrollerRef } = useVirtualRows({
    count: items.length,
    rowHeight,
    getKey: keyAt,
    overscan,
    onEndReached,
  });

  return (
    <div
      ref={scrollerRef}
      // biome-ignore lint/a11y/useSemanticElements: the scroller holds a positioned box between the list and its rows, and a <ul> may only contain <li>
      role="list"
      aria-label={ariaLabel}
      data-slot="virtual-list"
      className={cn("relative overflow-y-auto", className)}
      style={{ height }}
    >
      <div role="presentation" style={{ position: "relative", width: "100%", height: size }}>
        {rows.map((row) => {
          const item = items[row.index];
          if (item === undefined) return null;
          return (
            <div
              key={row.key}
              // biome-ignore lint/a11y/useSemanticElements: an <li> needs a <ul> parent, and the row's parent is the positioned box
              role="listitem"
              aria-setsize={items.length}
              aria-posinset={row.index + 1}
              data-index={row.index}
              className={itemClassName}
              style={{
                position: "absolute",
                top: 0,
                left: 0,
                width: "100%",
                height: rowHeight,
                transform: `translateY(${row.start}px)`,
              }}
            >
              {renderItem(item, row.index)}
            </div>
          );
        })}
      </div>
    </div>
  );
}

MosaicVirtualList.displayName = "MosaicVirtualList";
