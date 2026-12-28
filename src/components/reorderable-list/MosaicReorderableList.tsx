"use client";

/**
 * MosaicReorderableList — a keyboard- and pointer-reorderable list, built on the
 * ui-sdk behaviours `createReorder` + `createRovingFocus` (the primitive lives in
 * `reorderable-list.primitive.ts`), with optional windowing for long lists
 * (`createVirtualizer`).
 *
 * The library ships NO words: every user-facing string (list name, role
 * descriptions, keyboard instructions, screen-reader messages) is supplied by the
 * host through `labels`.
 *
 * The order is CONTROLLED: `items` is the truth and `onReorder(orderedIds)` fires
 * once per drop (pointer or keyboard). A parent that does not apply the new order
 * keeps showing the old one.
 *
 * Virtualization: set `virtualize` and, when `items.length` exceeds
 * `virtualize.threshold`, only the rows in view (plus the SDK's overscan) are in
 * the DOM. A pointer drag then reorders among the rendered rows, and the row lands
 * where it is dropped in the whole order; a keyboard move
 * (Home / End / arrows) reaches the whole list: the picked-up row and the focused
 * row stay mounted wherever they are (the virtualizer's `keep`), and the
 * picked-up row is scrolled into view after each move. `threshold`, `rowHeight` and
 * `viewportHeight` are props — this module holds no number of its own.
 *
 * Typeahead (opt-in): pass `getTypeaheadLabel` and typing printable characters
 * moves focus to the next row whose label starts with the typed text (the SDK's
 * `createTypeahead`), wrapping past the end. It searches the whole list: in a
 * windowed list, a row out of view is scrolled in, then focused. While an item is
 * picked up, typed characters do nothing. Space picks the row up, so it is never part
 * of the typed text.
 *
 * A key pressed in a text field placed inside a row belongs to that field.
 */
import { type ReorderMessage, createVirtualizer } from "@ui-sdk/core";
import { type PartProps, createParts } from "@ui-sdk/react/primitive";
import * as React from "react";
import { reorderableList } from "./reorderable-list.primitive.js";

export interface ReorderableItem {
  id: string;
  /** Plain-text name: shown by default and read out by screen readers. */
  label: string;
}

export interface ReorderableListLabels {
  /** Accessible name of the list. */
  list: string;
  /** `aria-roledescription` of the list (e.g. "sortable list"). */
  listRoleDescription: string;
  /** `aria-roledescription` of each item (e.g. "sortable item"). */
  itemRoleDescription: string;
  /** Keyboard instructions, referenced by every item's `aria-describedby`. */
  instructions: string;
  /** The text screen readers hear for each grab / move / drop / cancel. */
  message: (message: ReorderMessage) => string;
}

export interface ReorderableVirtualize {
  /** Window the list only when it holds MORE items than this. */
  threshold: number;
  /** Height of one row, in pixels. */
  rowHeight: number;
  /** Height of the scrolling viewport, in pixels. */
  viewportHeight: number;
}

export interface MosaicReorderableListProps {
  items: readonly ReorderableItem[];
  /** Fired once per drop with the new order of ids. */
  onReorder: (orderedIds: string[]) => void;
  labels: ReorderableListLabels;
  /** Custom row content; default is `item.label`. */
  renderItem?: (item: ReorderableItem) => React.ReactNode;
  /**
   * The text keyboard typeahead matches for an item (e.g. `(item) => item.label`).
   * Without it, typed characters do nothing. Space picks the row up, so it cannot be
   * part of the typed text: "new task" is reached by typing "new".
   */
  getTypeaheadLabel?: (item: ReorderableItem) => string;
  virtualize?: ReorderableVirtualize;
  className?: string;
  itemClassName?: string;
}

const { Root: ListRoot, Item: ListItem } = createParts(reorderableList, {
  root: "div",
  item: "div",
});

type ItemElementProps = PartProps<"div"> & { value: string };

/** One row. `usePart` finds the primitive instance shared by the root above it. */
function Row({ value, ...props }: ItemElementProps) {
  return <ListItem value={value} {...props} />;
}

export function MosaicReorderableList({
  items,
  onReorder,
  labels,
  renderItem,
  getTypeaheadLabel,
  virtualize,
  className,
  itemClassName,
}: MosaicReorderableListProps) {
  const instructionsId = React.useId();
  const byId = React.useMemo(() => new Map(items.map((item) => [item.id, item])), [items]);
  const value = React.useMemo(() => items.map((item) => item.id), [items]);
  const windowed = virtualize !== undefined && items.length > virtualize.threshold;
  // Set by the windowed body: scrolls a row into the window so typeahead can focus it.
  const revealRef = React.useRef<((key: string) => void) | null>(null);
  const typeahead = getTypeaheadLabel
    ? {
        typeaheadLabel: (key: string) => {
          const item = byId.get(key);
          return item ? getTypeaheadLabel(item) : undefined;
        },
        reveal: (key: string) => revealRef.current?.(key),
      }
    : undefined;

  return (
    <>
      <span id={instructionsId} hidden>
        {labels.instructions}
      </span>
      <ListRoot
        value={value}
        onValueChange={(next: string[]) => onReorder(next)}
        label={(key: string) => byId.get(key)?.label}
        message={labels.message}
        {...typeahead}
        aria-label={labels.list}
        aria-roledescription={labels.listRoleDescription}
        className={className}
        style={windowed ? { overflowY: "auto", height: virtualize.viewportHeight } : undefined}
      >
        {(state) => {
          const order = state.order;
          const rows = windowed ? (
            <WindowedRows
              order={order}
              moving={state.moving}
              focused={state.focused}
              byId={byId}
              rowHeight={virtualize.rowHeight}
              revealRef={revealRef}
              labels={labels}
              instructionsId={instructionsId}
              renderItem={renderItem}
              itemClassName={itemClassName}
            />
          ) : (
            order.map((id, index) => (
              <Row
                key={id}
                value={id}
                {...rowProps(byId.get(id), index, order.length, labels, instructionsId)}
                className={itemClassName}
              >
                {renderRow(byId.get(id), renderItem)}
              </Row>
            ))
          );
          return rows;
        }}
      </ListRoot>
    </>
  );
}

MosaicReorderableList.displayName = "MosaicReorderableList";

function renderRow(
  item: ReorderableItem | undefined,
  renderItem: MosaicReorderableListProps["renderItem"],
) {
  if (!item) return null;
  return renderItem ? renderItem(item) : item.label;
}

function rowProps(
  item: ReorderableItem | undefined,
  index: number,
  total: number,
  labels: ReorderableListLabels,
  instructionsId: string,
) {
  return {
    "data-id": item?.id,
    "aria-roledescription": labels.itemRoleDescription,
    "aria-describedby": instructionsId,
    "aria-setsize": total,
    "aria-posinset": index + 1,
  };
}

interface WindowedRowsProps {
  order: string[];
  /** The picked-up row: kept mounted and scrolled into view as it moves. */
  moving: string | null;
  /** The row holding the Tab stop: kept mounted so scrolling it away keeps focus. */
  focused: string | null;
  byId: Map<string, ReorderableItem>;
  rowHeight: number;
  revealRef: React.RefObject<((key: string) => void) | null>;
  labels: ReorderableListLabels;
  instructionsId: string;
  renderItem: MosaicReorderableListProps["renderItem"];
  itemClassName: string | undefined;
}

/**
 * The windowed body: a spacer as tall as the whole list, with only the rows in view
 * positioned inside it. The scroller is the listbox itself (found through the
 * spacer's offsetParent-free parent element).
 */
function WindowedRows({
  order,
  moving,
  focused,
  byId,
  rowHeight,
  revealRef,
  labels,
  instructionsId,
  renderItem,
  itemClassName,
}: WindowedRowsProps) {
  const orderRef = React.useRef(order);
  orderRef.current = order;
  const rowHeightRef = React.useRef(rowHeight);
  rowHeightRef.current = rowHeight;
  const pinnedRef = React.useRef<(string | null)[]>([]);
  pinnedRef.current = [moving, focused];

  const virtualizer = React.useMemo(
    () =>
      createVirtualizer({
        count: () => orderRef.current.length,
        estimate: () => rowHeightRef.current,
        key: (index) => orderRef.current[index] ?? String(index),
        keep: () =>
          pinnedRef.current.flatMap((id) => (id === null ? [] : [orderRef.current.indexOf(id)])),
      }),
    [],
  );

  const spacerRef = React.useRef<HTMLDivElement | null>(null);
  React.useEffect(() => {
    const scroller = spacerRef.current?.parentElement;
    if (!scroller) return;
    const disconnect = virtualizer.connect(scroller);
    return disconnect;
  }, [virtualizer]);

  React.useEffect(() => {
    revealRef.current = (key) => virtualizer.scrollToIndex(orderRef.current.indexOf(key));
    return () => {
      revealRef.current = null;
    };
  }, [virtualizer, revealRef]);

  // The row count can change under a mounted list (items added / removed).
  const count = order.length;
  // biome-ignore lint/correctness/useExhaustiveDependencies: `count` is the trigger, `refresh` reads the ref
  React.useEffect(() => {
    virtualizer.refresh();
  }, [virtualizer, count]);

  // The picked-up row follows its moves into view (End / Home / arrows past the window).
  const movingIndex = moving === null ? -1 : order.indexOf(moving);
  React.useEffect(() => {
    if (movingIndex !== -1) virtualizer.scrollToIndex(movingIndex);
  }, [virtualizer, movingIndex]);

  const visible = React.useSyncExternalStore(
    virtualizer.subscribe,
    virtualizer.items,
    virtualizer.items,
  );

  return (
    <div
      ref={spacerRef}
      role="presentation"
      style={{ position: "relative", height: virtualizer.size(), width: "100%" }}
    >
      {visible.map((row) => {
        const id = order[row.index];
        if (id === undefined) return null;
        return (
          <Row
            key={id}
            value={id}
            {...rowProps(byId.get(id), row.index, order.length, labels, instructionsId)}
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
            {renderRow(byId.get(id), renderItem)}
          </Row>
        );
      })}
    </div>
  );
}
