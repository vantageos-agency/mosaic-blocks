/**
 * MosaicSignaturePad — tests
 *
 * Coverage: canvas + clear control render from required props; pointer events
 * (down / move / up / cancel) draw and emit a PNG data URL via onChange; clear
 * resets and emits null; the empty state is observable (data-empty, onChange(null))
 * and the required message is shown only when the host requests validation;
 * disabled blocks drawing. jsdom has no canvas, so getContext / toDataURL are mocked.
 */

import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MosaicSignaturePad } from "./MosaicSignaturePad.js";

const DATA_URL = "data:image/png;base64,SIGNATURE";

const ctx = {
  beginPath: vi.fn(),
  moveTo: vi.fn(),
  lineTo: vi.fn(),
  stroke: vi.fn(),
  arc: vi.fn(),
  fill: vi.fn(),
  clearRect: vi.fn(),
  lineWidth: 0,
  lineCap: "",
  lineJoin: "",
  strokeStyle: "",
  fillStyle: "",
};

const BASE_PROPS = {
  onChange: vi.fn(),
  ariaLabel: "Zone de signature",
  clearLabel: "Effacer",
  emptyMessage: "Une signature est requise",
};

function getCanvas(container: HTMLElement): HTMLCanvasElement {
  const canvas = container.querySelector("canvas");
  if (!canvas) throw new Error("canvas not found");
  return canvas;
}

function drawStroke(canvas: HTMLElement) {
  fireEvent.pointerDown(canvas, { pointerId: 1, clientX: 10, clientY: 10 });
  fireEvent.pointerMove(canvas, { pointerId: 1, clientX: 40, clientY: 30 });
  fireEvent.pointerUp(canvas, { pointerId: 1, clientX: 40, clientY: 30 });
}

describe("MosaicSignaturePad", () => {
  let toDataURL: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    for (const fn of Object.values(ctx)) if (typeof fn === "function") fn.mockClear();
    BASE_PROPS.onChange.mockClear();
    toDataURL = vi.fn(() => DATA_URL);
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(() => ctx as never);
    vi.spyOn(HTMLCanvasElement.prototype, "toDataURL").mockImplementation(toDataURL as never);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renders a canvas named by the required ariaLabel and a clear button", () => {
    const { container } = render(<MosaicSignaturePad {...BASE_PROPS} />);
    expect(getCanvas(container).getAttribute("aria-label")).toBe("Zone de signature");
    expect(screen.getByRole("button", { name: "Effacer" })).toBeTruthy();
    expect(container.querySelector("[data-slot='signature-pad']")).toBeTruthy();
  });

  it("starts empty and does not call onChange on mount", () => {
    const { container } = render(<MosaicSignaturePad {...BASE_PROPS} />);
    expect(container.querySelector("[data-slot='signature-pad']")?.getAttribute("data-empty")).toBe(
      "true",
    );
    expect(BASE_PROPS.onChange).not.toHaveBeenCalled();
  });

  it("draws with pointer events and emits the PNG data URL when the stroke ends", () => {
    const { container } = render(<MosaicSignaturePad {...BASE_PROPS} />);
    const canvas = getCanvas(container);
    fireEvent.pointerDown(canvas, { pointerId: 1, clientX: 10, clientY: 10 });
    fireEvent.pointerMove(canvas, { pointerId: 1, clientX: 40, clientY: 30 });
    expect(ctx.lineTo).toHaveBeenCalled();
    expect(BASE_PROPS.onChange).not.toHaveBeenCalled();
    fireEvent.pointerUp(canvas, { pointerId: 1 });
    expect(toDataURL).toHaveBeenCalledWith("image/png");
    expect(BASE_PROPS.onChange).toHaveBeenCalledTimes(1);
    expect(BASE_PROPS.onChange).toHaveBeenCalledWith(DATA_URL);
    expect(container.querySelector("[data-slot='signature-pad']")?.getAttribute("data-empty")).toBe(
      "false",
    );
  });

  it("does not draw on pointer move when no stroke is in progress", () => {
    const { container } = render(<MosaicSignaturePad {...BASE_PROPS} />);
    fireEvent.pointerMove(getCanvas(container), { pointerId: 1, clientX: 5, clientY: 5 });
    expect(ctx.lineTo).not.toHaveBeenCalled();
    expect(BASE_PROPS.onChange).not.toHaveBeenCalled();
  });

  it("ends the stroke on pointer cancel and still emits what was drawn", () => {
    const { container } = render(<MosaicSignaturePad {...BASE_PROPS} />);
    const canvas = getCanvas(container);
    fireEvent.pointerDown(canvas, { pointerId: 1, clientX: 1, clientY: 1 });
    fireEvent.pointerMove(canvas, { pointerId: 1, clientX: 9, clientY: 9 });
    fireEvent.pointerCancel(canvas, { pointerId: 1 });
    expect(BASE_PROPS.onChange).toHaveBeenCalledWith(DATA_URL);
  });

  it("clears the canvas and emits null", () => {
    const { container } = render(<MosaicSignaturePad {...BASE_PROPS} />);
    drawStroke(getCanvas(container));
    BASE_PROPS.onChange.mockClear();
    fireEvent.click(screen.getByRole("button", { name: "Effacer" }));
    expect(ctx.clearRect).toHaveBeenCalled();
    expect(BASE_PROPS.onChange).toHaveBeenCalledTimes(1);
    expect(BASE_PROPS.onChange).toHaveBeenCalledWith(null);
    expect(container.querySelector("[data-slot='signature-pad']")?.getAttribute("data-empty")).toBe(
      "true",
    );
  });

  it("disables the clear button while the pad is empty", () => {
    render(<MosaicSignaturePad {...BASE_PROPS} />);
    expect((screen.getByRole("button", { name: "Effacer" }) as HTMLButtonElement).disabled).toBe(
      true,
    );
  });

  it("shows the required message only when validation is requested and the pad is empty", () => {
    const { container, rerender } = render(<MosaicSignaturePad {...BASE_PROPS} />);
    expect(screen.queryByText("Une signature est requise")).toBeNull();

    rerender(<MosaicSignaturePad {...BASE_PROPS} showValidation />);
    const message = screen.getByText("Une signature est requise");
    expect(message.getAttribute("role")).toBe("alert");
    expect(getCanvas(container).getAttribute("aria-invalid")).toBe("true");

    drawStroke(getCanvas(container));
    expect(screen.queryByText("Une signature est requise")).toBeNull();
    expect(getCanvas(container).hasAttribute("aria-invalid")).toBe(false);
  });

  it("does not draw or emit when disabled", () => {
    const { container } = render(<MosaicSignaturePad {...BASE_PROPS} disabled />);
    drawStroke(getCanvas(container));
    expect(ctx.lineTo).not.toHaveBeenCalled();
    expect(BASE_PROPS.onChange).not.toHaveBeenCalled();
  });

  it("takes the stroke colour from the computed text colour, not a literal", () => {
    const { container } = render(
      <MosaicSignaturePad {...BASE_PROPS} className="text-foreground" />,
    );
    const canvas = getCanvas(container);
    vi.spyOn(window, "getComputedStyle").mockReturnValue({ color: "rgb(1, 2, 3)" } as never);
    drawStroke(canvas);
    expect(ctx.strokeStyle).toBe("rgb(1, 2, 3)");
  });

  it("applies the intrinsic width and height to the canvas", () => {
    const { container } = render(<MosaicSignaturePad {...BASE_PROPS} width={500} height={150} />);
    const canvas = getCanvas(container);
    expect(canvas.width).toBe(500);
    expect(canvas.height).toBe(150);
  });

  it("gives the canvas the img role so its accessible name is exposed", () => {
    render(<MosaicSignaturePad {...BASE_PROPS} />);
    expect(screen.getByRole("img", { name: "Zone de signature" }).tagName).toBe("CANVAS");
  });

  it("resets to empty and emits null when the size changes after drawing", () => {
    const { container, rerender } = render(<MosaicSignaturePad {...BASE_PROPS} width={500} />);
    drawStroke(getCanvas(container));
    BASE_PROPS.onChange.mockClear();
    rerender(<MosaicSignaturePad {...BASE_PROPS} width={400} />);
    expect(BASE_PROPS.onChange).toHaveBeenCalledTimes(1);
    expect(BASE_PROPS.onChange).toHaveBeenCalledWith(null);
    expect(container.querySelector("[data-slot='signature-pad']")?.getAttribute("data-empty")).toBe(
      "true",
    );
  });

  it("emits nothing on a size change while the pad is empty", () => {
    const { rerender } = render(<MosaicSignaturePad {...BASE_PROPS} height={150} />);
    rerender(<MosaicSignaturePad {...BASE_PROPS} height={120} />);
    expect(BASE_PROPS.onChange).not.toHaveBeenCalled();
  });
});
