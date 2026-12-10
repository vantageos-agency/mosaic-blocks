/**
 * useVirtualRows — React binding of @ui-sdk/core's `createVirtualizer` for MosaicVirtualList.
 *
 * One virtualizer per mounted list. It reads the latest options through a ref, so a
 * host passing new `items` or callbacks every render keeps the same instance (and
 * its scroll position). `scrollerRef` connects it to the scrolling element; `rows`
 * is the snapshot to render, and `size` the height of every row together.
 */
import { type VirtualItem, createVirtualizer } from "@ui-sdk/core";
import * as React from "react";

export interface VirtualRowsOptions {
  /** How many rows the list has. */
  count: number;
  /** Height of one row, in pixels. */
  rowHeight: number;
  /** Stable key of the row at an index, so the window follows rows when the list sorts or filters. */
  getKey: (index: number) => string;
  /** Rows rendered past each edge of the viewport. Left to the SDK's default when undefined. */
  overscan?: number;
  /** Called when the rendered rows come near the end, once per row count (load more). */
  onEndReached?: () => void;
}

export interface VirtualRows {
  rows: VirtualItem[];
  size: number;
  scrollerRef: (el: HTMLElement | null) => (() => void) | undefined;
}

export function useVirtualRows(options: VirtualRowsOptions): VirtualRows {
  const latest = React.useRef(options);
  latest.current = options;
  const { overscan } = options;

  const virtualizer = React.useMemo(
    () =>
      createVirtualizer({
        count: () => latest.current.count,
        estimate: () => latest.current.rowHeight,
        key: (index) => latest.current.getKey(index),
        overscan,
        onEnd: () => latest.current.onEndReached?.(),
      }),
    [overscan],
  );

  const scrollerRef = React.useCallback(
    (el: HTMLElement | null) => (el ? virtualizer.connect(el) : undefined),
    [virtualizer],
  );

  // Rows added or removed under a mounted list: read the list again.
  const { count, rowHeight } = options;
  // biome-ignore lint/correctness/useExhaustiveDependencies: `count` is the trigger, `refresh` reads the ref
  React.useEffect(() => {
    virtualizer.refresh();
  }, [virtualizer, count]);

  // A new row height invalidates every size the virtualizer has.
  // biome-ignore lint/correctness/useExhaustiveDependencies: `rowHeight` is the trigger, `reset` reads the ref
  React.useEffect(() => {
    virtualizer.reset();
  }, [virtualizer, rowHeight]);

  const rows = React.useSyncExternalStore(
    virtualizer.subscribe,
    virtualizer.items,
    virtualizer.items,
  );
  return { rows, size: virtualizer.size(), scrollerRef };
}
