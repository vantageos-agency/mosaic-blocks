/**
 * MosaicSignaturePad — tests
 *
 * Coverage: canvas + clear control render from required props; pointer events
 * (down / move / up / cancel) draw and emit a PNG data URL via onChange; clear
 * resets and emits null; the empty state is observable (data-empty, onChange(null))
 * and the required message is shown only when the host requests validation;
 * disabled blocks drawing; a starting image is drawn on mount without calling onChange.
 * jsdom has no canvas and loads no image, so getContext / toDataURL / Image are mocked.
 */

import { act, fireEvent, render, screen } from "@testing-library/react";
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
  drawImage: vi.fn(),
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

describe("MosaicSignaturePad — starting image", () => {
  /** Images the pad asked for, with the load or error left to the test. */
  let images: FakeImage[];

  class FakeImage {
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    naturalWidth = 600;
    naturalHeight = 200;
    src = "";
    constructor() {
      images.push(this);
    }
  }

  beforeEach(() => {
    images = [];
    for (const fn of Object.values(ctx)) if (typeof fn === "function") fn.mockClear();
    BASE_PROPS.onChange.mockClear();
    vi.stubGlobal("Image", FakeImage);
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(() => ctx as never);
    vi.spyOn(HTMLCanvasElement.prototype, "toDataURL").mockImplementation(() => DATA_URL);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  const root = (container: HTMLElement) => container.querySelector("[data-slot='signature-pad']");
  const clearButton = () => screen.getByRole("button", { name: "Effacer" }) as HTMLButtonElement;
  const load = () => act(() => images.at(-1)?.onload?.());

  it("draws the image it is given, is not empty, can be cleared, and does not call onChange", () => {
    const { container } = render(
      <MosaicSignaturePad {...BASE_PROPS} initialDataUrl={DATA_URL} showValidation />,
    );
    expect(images.map((image) => image.src)).toEqual([DATA_URL]);
    load();
    expect(ctx.drawImage).toHaveBeenCalledTimes(1);
    expect(ctx.drawImage).toHaveBeenCalledWith(images[0], 0, 0, 600, 200);
    expect(root(container)?.getAttribute("data-empty")).toBe("false");
    expect(clearButton().disabled).toBe(false);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(BASE_PROPS.onChange).not.toHaveBeenCalled();
  });

  it("keeps the proportions of an image from a pad of another size", () => {
    render(
      <MosaicSignaturePad {...BASE_PROPS} initialDataUrl={DATA_URL} width={300} height={200} />,
    );
    load();
    expect(ctx.drawImage).toHaveBeenCalledWith(images[0], 0, 50, 300, 100);
  });

  it("clears a restored signature and says so", () => {
    const { container } = render(<MosaicSignaturePad {...BASE_PROPS} initialDataUrl={DATA_URL} />);
    load();
    fireEvent.click(clearButton());
    expect(BASE_PROPS.onChange.mock.calls).toEqual([[null]]);
    expect(root(container)?.getAttribute("data-empty")).toBe("true");
  });

  it("does not bring the image back when the pad is cleared before it has loaded", () => {
    const { container } = render(<MosaicSignaturePad {...BASE_PROPS} initialDataUrl={DATA_URL} />);
    fireEvent.click(clearButton());
    load();
    expect(ctx.drawImage).not.toHaveBeenCalled();
    expect(root(container)?.getAttribute("data-empty")).toBe("true");
  });

  it("does not bring the image back when the size changes before it has loaded", () => {
    const { container, rerender } = render(
      <MosaicSignaturePad {...BASE_PROPS} initialDataUrl={DATA_URL} />,
    );
    rerender(<MosaicSignaturePad {...BASE_PROPS} initialDataUrl={DATA_URL} width={400} />);
    load();
    expect(ctx.drawImage).not.toHaveBeenCalled();
    expect(root(container)?.getAttribute("data-empty")).toBe("true");
    expect(BASE_PROPS.onChange.mock.calls).toEqual([[null]]);
  });

  it("starts no stroke before the image is drawn, so no signature is reported without it", () => {
    const { container } = render(<MosaicSignaturePad {...BASE_PROPS} initialDataUrl={DATA_URL} />);
    drawStroke(getCanvas(container));
    expect(BASE_PROPS.onChange).not.toHaveBeenCalled();
    load();
    drawStroke(getCanvas(container));
    expect(BASE_PROPS.onChange.mock.calls).toEqual([[DATA_URL]]);
  });

  it("is empty and tells the host when the image cannot be read", () => {
    const { container } = render(<MosaicSignaturePad {...BASE_PROPS} initialDataUrl={DATA_URL} />);
    act(() => images[0]?.onerror?.());
    expect(root(container)?.getAttribute("data-empty")).toBe("true");
    expect(BASE_PROPS.onChange.mock.calls).toEqual([[null]]);
    drawStroke(getCanvas(container));
    expect(BASE_PROPS.onChange).toHaveBeenLastCalledWith(DATA_URL);
  });

  it("loads nothing from the network: an address is refused like an unreadable image", () => {
    const { container } = render(
      <MosaicSignaturePad {...BASE_PROPS} initialDataUrl="https://example.com/signature.png" />,
    );
    expect(images).toEqual([]);
    expect(root(container)?.getAttribute("data-empty")).toBe("true");
    expect(BASE_PROPS.onChange.mock.calls).toEqual([[null]]);
  });

  it("reads the prop once: a later value, the pad's own report included, draws nothing", () => {
    const { rerender } = render(<MosaicSignaturePad {...BASE_PROPS} initialDataUrl={DATA_URL} />);
    load();
    rerender(<MosaicSignaturePad {...BASE_PROPS} initialDataUrl={`${DATA_URL}2`} />);
    expect(images).toHaveLength(1);
    expect(ctx.drawImage).toHaveBeenCalledTimes(1);
  });

  it.each([undefined, null])("changes nothing when it is %s", (initialDataUrl) => {
    const { container } = render(
      <MosaicSignaturePad {...BASE_PROPS} initialDataUrl={initialDataUrl} />,
    );
    expect(images).toEqual([]);
    expect(root(container)?.getAttribute("data-empty")).toBe("true");
    expect(clearButton().disabled).toBe(true);
    expect(BASE_PROPS.onChange).not.toHaveBeenCalled();
  });
});
