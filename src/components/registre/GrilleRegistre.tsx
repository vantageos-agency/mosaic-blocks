/**
 * GrilleRegistre — the shared AG Grid of a registry screen: AG Grid Community, a
 * stable row identity, and every column sortable, filterable (with a floating
 * filter) and resizable.
 *
 * THIS MODULE DECIDES NOTHING ABOUT COLUMNS. The caller passes its own
 * `columnDefs`. The grid-level behaviours a registry screen may need — in-grid
 * edit, a selected-row style, cell tooltips — are forwarded as optional props,
 * never wired in here.
 */
import { usePrimitive } from "@ui-sdk/react/primitive";
import type {
  CellClickedEvent,
  CellValueChangedEvent,
  ColDef,
  FocusGridInnerElementParams,
  GridApi,
  GridReadyEvent,
  GridSizeChangedEvent,
  ProcessRowParams,
  RowClassParams,
  RowClickedEvent,
  RowStyle,
  Theme,
} from "ag-grid-community";
import { AllCommunityModule, ModuleRegistry } from "ag-grid-community";
import { AgGridReact } from "ag-grid-react";
import * as React from "react";
import { fitGridWidthStrategy, registreGridTheme } from "./grid-theme.js";
import { rowSelection } from "./selection.primitive.js";

// Registered on first render, not at import: a host importing the package
// without rendering a grid gets no global AG Grid side effect.
let modulesRegistered = false;
function ensureModules(): void {
  if (modulesRegistered) return;
  ModuleRegistry.registerModules([AllCommunityModule]);
  modulesRegistered = true;
}

/** Every column sorts, filters (with a floating filter) and resizes. */
const DEFAUTS: ColDef = {
  resizable: true,
  sortable: true,
  filter: true,
  floatingFilter: true,
};

/**
 * When cells take no focus. AG Grid's own Tab looks for the next focusable CELL, finds
 * none, and keeps the focus on the current button: a keyboard trap. From a column header
 * it looks for a cell to enter, finds none either, and goes round the headers.
 */
const DEFAUTS_SANS_FOCUS: ColDef = {
  ...DEFAUTS,
  suppressKeyboardEvent: ({ event, editing }) => event.key === "Tab" && !editing,
  suppressHeaderKeyboardEvent: ({ event }) => event.key === "Tab",
};

/** AG Grid still makes each row a Tab stop, one that does nothing. */
function sansArretLigne({ eRow }: ProcessRowParams): void {
  eRow.removeAttribute("tabindex");
}

/** The elements of `selecteur` that Tab can reach, in the order shown. */
function atteignables(racine: Element, selecteur: string): HTMLElement[] {
  return [...racine.querySelectorAll<HTMLElement>(selecteur)].filter(
    (e) => e.tabIndex >= 0 && e.offsetParent !== null && !e.classList.contains("ag-tab-guard"),
  );
}

const lignesAtteignables = (racine: Element) =>
  atteignables(racine, `.ag-cell :is(${CONTROLE_INTERNE})`);
const paginationAtteignable = (racine: Element) =>
  atteignables(racine, ".ag-paging-panel :is(input, [tabindex='0'])");

/**
 * Shift+Tab from after the grid: AG Grid enters by the headers and skips every row. Enters by
 * the last button or link of the rows instead. A paging panel comes after the rows, and AG Grid
 * already enters by it.
 */
function entreeParLeBas({ fromBottom }: FocusGridInnerElementParams, racine: Element | null) {
  if (!fromBottom || !racine || paginationAtteignable(racine).length > 0) return false;
  const dernier = lignesAtteignables(racine).at(-1);
  dernier?.focus();
  return dernier !== undefined;
}

/**
 * Tab between the rows and the paging panel, both ways. The edge AG Grid puts after the rows
 * sends the browser's own Tab back to the headers, and never to the panel.
 */
function tabVersPagination(event: React.KeyboardEvent, racine: Element | null): void {
  if (event.key !== "Tab" || !racine) return;
  // Rows with no control, or no row: the panel follows the headers.
  const dernier =
    lignesAtteignables(racine).at(-1) ??
    atteignables(racine, ".ag-header :is(input, button, [tabindex='0'])").at(-1);
  const premier = paginationAtteignable(racine)[0];
  if (!dernier || !premier) return;
  const [depart, arrivee] = event.shiftKey ? [premier, dernier] : [dernier, premier];
  if (event.target !== depart) return;
  event.preventDefault();
  event.stopPropagation();
  arrivee.focus();
}

export interface GrilleRegistreProps<T> {
  lignes: readonly T[];
  columnDefs: readonly ColDef<T>[];
  /** Stable row identity: a correction after a sort reaches its row. */
  getRowId: (ligne: T) => string;
  /** Global search, applied by the grid across every visible column. */
  filtreGlobal?: string;
  /** AG Grid theme; defaults to `registreGridTheme` (HeroUI variables). */
  theme?: Theme;
  onGridReady?: (e: GridReadyEvent<T>) => void;
  /** Fired when a grid cell has just been validated (in-grid edit). */
  onCelluleEditee?: (e: CellValueChangedEvent<T>) => void;
  /** Per-row style, e.g. the selected-row highlight. */
  getRowStyle?: (p: RowClassParams<T>) => RowStyle | undefined;
  /** ms before a cell tooltip shows; set when columns carry tooltips. */
  tooltipShowDelay?: number;
  /**
   * false lets a cell take keyboard focus (needed for in-grid edit). true leaves Tab to
   * the browser: it goes through the buttons and links inside the cells, in the order
   * shown, and stops neither on a cell nor on a row. The column headers come first, the
   * paging panel last.
   */
  suppressCellFocus?: boolean;
  /** A cell click, e.g. to open a row's detail panel. */
  onCellClicked?: (e: CellClickedEvent<T>) => void;
  /** Fixed row height; set when a cell carries a tall control (a row action). */
  rowHeight?: number;
  /** AG Grid layout; `"autoHeight"` grows the grid to its rows (no inner scroll). */
  domLayout?: "normal" | "autoHeight" | "print";
  /** Refit columns on a size change — `refitColumns` on an autoHeight grid. */
  onGridSizeChanged?: (e: GridSizeChangedEvent<T>) => void;
  /**
   * Text of the grid's no-rows overlay, shown when `lignes` is empty. The host
   * owns the language; omitted, AG Grid shows its own default overlay text.
   */
  messageVide?: string;
  /** AG Grid pagination; omitted, the grid shows every row (no paging panel). */
  pagination?: boolean;
  /** Rows per page when `pagination` is on; omitted, AG Grid's default. */
  paginationPageSize?: number;
  /** Page-size choices offered in the paging panel, or false to hide the picker. */
  paginationPageSizeSelector?: number[] | boolean;
  /**
   * Grid UI text keyed by AG Grid locale key. The host owns the language;
   * omitted, AG Grid shows its own default text.
   */
  localeText?: Record<string, string>;
  /**
   * Selected row ids (controlled). Giving `selectedIds` and/or `onSelectionChanged`
   * turns row selection on, driven by the ui-sdk `createSelection` rules: a click
   * selects one row, Ctrl/Cmd-click adds or removes one, Shift-click selects the range
   * from the anchor (in the grid's sorted/filtered order), Ctrl/Cmd+A selects all, then
   * clears. With `selectedIds` the host owns the selection: the grid shows exactly these
   * rows and a parent that ignores `onSelectionChanged` keeps its own. Omitted, the
   * grid keeps its own selection. Neither prop: no row selection (the previous behaviour).
   */
  selectedIds?: readonly string[];
  /** Fired with the next selection (row ids, in the grid's row order). */
  onSelectionChanged?: (selectedIds: string[]) => void;
}

/** A click on one of these inside a cell belongs to that control, not to row selection. */
export const CONTROLE_INTERNE = "button, a, input, textarea, select, [role='button']";

export function GrilleRegistre<T>({
  lignes,
  columnDefs,
  getRowId,
  filtreGlobal,
  theme = registreGridTheme,
  onGridReady,
  onCelluleEditee,
  getRowStyle,
  tooltipShowDelay,
  suppressCellFocus,
  onCellClicked,
  rowHeight,
  domLayout,
  onGridSizeChanged,
  messageVide,
  pagination,
  paginationPageSize,
  paginationPageSizeSelector,
  localeText,
  selectedIds,
  onSelectionChanged,
}: GrilleRegistreProps<T>) {
  ensureModules();
  const selectionOn = selectedIds !== undefined || onSelectionChanged !== undefined;
  const apiRef = React.useRef<GridApi<T> | null>(null);
  const racineRef = React.useRef<HTMLDivElement | null>(null);
  const [gridVersion, setGridVersion] = React.useState(0);
  const rowOrder = React.useCallback((): string[] => {
    const api = apiRef.current;
    if (!api) return lignes.map(getRowId);
    const ids: string[] = [];
    api.forEachNodeAfterFilterAndSort((node) => {
      if (node.data !== undefined) ids.push(getRowId(node.data));
    });
    return ids;
  }, [lignes, getRowId]);
  const selection = usePrimitive(rowSelection, {
    value: selectedIds === undefined ? undefined : [...selectedIds],
    onValueChange: onSelectionChanged ? (next: string[]) => onSelectionChanged(next) : undefined,
    order: rowOrder,
  });
  const current = React.useSyncExternalStore(
    selection.instance.subscribe,
    () => (selection.instance.get() as { value: string[] }).value,
    () => (selection.instance.get() as { value: string[] }).value,
  );

  // Mirror the selection into AG Grid so selected rows get its own selected styling.
  // biome-ignore lint/correctness/useExhaustiveDependencies: gridVersion re-runs it when the grid or its rows change
  React.useEffect(() => {
    const api = apiRef.current;
    if (!selectionOn || !api) return;
    const wanted = new Set(current);
    api.forEachNode((node) => {
      if (node.data === undefined) return;
      const should = wanted.has(getRowId(node.data));
      if (node.isSelected() !== should) node.setSelected(should, false, "api");
    });
  }, [selectionOn, current, getRowId, gridVersion]);

  const detailsOf = (event: Event | null | undefined) => ({
    reason: "item-press" as const,
    event: event ?? undefined,
  });

  const onRowClicked = (e: RowClickedEvent<T>) => {
    const event = e.event as MouseEvent | null | undefined;
    if (!selectionOn || e.data === undefined) return;
    if ((event?.target as Element | null)?.closest?.(CONTROLE_INTERNE)) return;
    const id = getRowId(e.data);
    const model = (selection.api as { selection: SelectionApi }).selection;
    if (event?.shiftKey) {
      model.extend(id, { ...detailsOf(event), from: model.anchor() ?? id });
    } else if (event?.ctrlKey || event?.metaKey) {
      model.toggle(id, detailsOf(event));
    } else {
      model.choose(id, detailsOf(event));
    }
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (!selectionOn) return;
    const target = event.target as Element;
    if (target.closest?.("input, textarea, select, [contenteditable='true']")) return;
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "a") {
      event.preventDefault();
      const model = (selection.api as { selection: SelectionApi }).selection;
      model.toggleAll(detailsOf(event.nativeEvent));
    }
  };
  // The parent sets the height unless the caller asks for autoHeight.
  return (
    <div
      ref={racineRef}
      className="isolate h-full min-h-0 w-full"
      onKeyDownCapture={
        suppressCellFocus ? (e) => tabVersPagination(e, racineRef.current) : undefined
      }
      onKeyDown={selectionOn ? onKeyDown : undefined}
    >
      <AgGridReact<T>
        theme={theme}
        autoSizeStrategy={fitGridWidthStrategy}
        rowData={lignes as T[]}
        columnDefs={columnDefs as ColDef<T>[]}
        defaultColDef={suppressCellFocus ? DEFAUTS_SANS_FOCUS : DEFAUTS}
        quickFilterText={filtreGlobal}
        getRowId={(p) => getRowId(p.data)}
        onGridReady={(e) => {
          apiRef.current = e.api;
          setGridVersion((v) => v + 1);
          onGridReady?.(e);
        }}
        onModelUpdated={selectionOn ? () => setGridVersion((v) => v + 1) : undefined}
        onRowClicked={selectionOn ? onRowClicked : undefined}
        rowSelection={
          selectionOn
            ? {
                mode: "multiRow",
                checkboxes: false,
                headerCheckbox: false,
                enableClickSelection: false,
              }
            : undefined
        }
        onCellValueChanged={onCelluleEditee}
        onCellClicked={onCellClicked}
        getRowStyle={getRowStyle}
        tooltipShowDelay={tooltipShowDelay}
        suppressCellFocus={suppressCellFocus}
        ensureDomOrder={suppressCellFocus}
        focusGridInnerElement={
          suppressCellFocus ? (p) => entreeParLeBas(p, racineRef.current) : undefined
        }
        processRowPostCreate={suppressCellFocus ? sansArretLigne : undefined}
        rowHeight={rowHeight}
        domLayout={domLayout}
        onGridSizeChanged={onGridSizeChanged}
        overlayComponentParams={
          messageVide === undefined ? undefined : { noRows: { overlayText: messageVide } }
        }
        pagination={pagination}
        paginationPageSize={paginationPageSize}
        paginationPageSizeSelector={paginationPageSizeSelector}
        localeText={localeText}
        animateRows
      />
    </div>
  );
}

/** The slice of `createSelection`'s model GrilleRegistre calls. */
interface SelectionApi {
  choose(key: string, why: { reason: "item-press"; event?: Event }): void;
  toggle(key: string, why: { reason: "item-press"; event?: Event }): void;
  extend(
    key: string,
    why: { reason: "item-press"; event?: Event; from?: string | null; additive?: boolean },
  ): void;
  toggleAll(why: { reason: "item-press"; event?: Event }): void;
  anchor(): string | null;
}
