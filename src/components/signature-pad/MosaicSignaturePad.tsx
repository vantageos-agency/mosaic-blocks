/**
 * MosaicSignaturePad — freehand signature capture on a canvas
 *
 * Draws with pointer events (mouse, touch and pen through one code path) and reports
 * the signature as a PNG data URL via `onChange` when a stroke ends. `onChange(null)`
 * is emitted when the pad is cleared, so the host can always tell whether it is
 * empty; the same state is exposed as `data-empty` on the root. When the host sets
 * `showValidation` and the pad is empty, the required `emptyMessage` is shown and the
 * canvas is marked `aria-invalid`. The component stores nothing and makes no network
 * call.
 *
 * The stroke colour is the canvas's computed text colour (`color`), so it follows the
 * theme tokens — no colour literal. `width` / `height` are the canvas's intrinsic
 * resolution in pixels; the element itself scales to its container. Changing either
 * after drawing clears the canvas, so the pad resets to empty and emits `onChange(null)`.
 *
 * Pattern: MosaicDocumentUpload.tsx (data-slot, inline cn, React 19 ref prop,
 * displayName, JSDoc). No "use client" — prepend-use-client.mjs adds it to dist.
 * Every user-facing string (aria-label, clear label, empty message) is a required
 * caller-supplied prop — zero hardcoded copy.
 *
 * @example
 * <MosaicSignaturePad
 *   onChange={(png) => setSignature(png)}
 *   ariaLabel="Signature area"
 *   clearLabel="Clear"
 *   emptyMessage="A signature is required"
 *   showValidation={submitted}
 * />
 */

import type * as React from "react";
import { useEffect, useId, useRef, useState } from "react";

function cn(...classes: (string | undefined | null | false)[]): string {
  return classes.filter(Boolean).join(" ");
}

export interface MosaicSignaturePadProps {
  /** Called with the PNG data URL when a stroke ends, and with `null` when cleared. */
  onChange: (dataUrl: string | null) => void;
  /** Accessible name of the drawing canvas. Required, no default. */
  ariaLabel: string;
  /** Label of the clear button. Required, no default. */
  clearLabel: string;
  /** Message shown when validation is requested and the pad is empty. Required, no default. */
  emptyMessage: string;
  /** The host requests validation: show `emptyMessage` while the pad is empty. @default false */
  showValidation?: boolean;
  /** Blocks drawing and clearing. @default false */
  disabled?: boolean;
  /** Intrinsic canvas width in pixels. @default 600 */
  width?: number;
  /** Intrinsic canvas height in pixels. @default 200 */
  height?: number;
  /** Stroke width in canvas pixels. @default 2 */
  strokeWidth?: number;
  /** Additional Tailwind classes on the root element. */
  className?: string;
  /** React 19 ref prop — forwarded to the root element. */
  ref?: React.Ref<HTMLDivElement>;
}

interface Point {
  x: number;
  y: number;
}

/**
 * MosaicSignaturePad — production signature-capture block for @vantageos/mosaic-blocks.
 */
export function MosaicSignaturePad({
  onChange,
  ariaLabel,
  clearLabel,
  emptyMessage,
  showValidation = false,
  disabled = false,
  width = 600,
  height = 200,
  strokeWidth = 2,
  className,
  ref,
}: MosaicSignaturePadProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawingRef = useRef(false);
  const lastPointRef = useRef<Point | null>(null);
  const [isEmpty, setIsEmpty] = useState(true);
  const messageId = useId();

  const invalid = showValidation && isEmpty;

  // Changing the canvas width or height clears its bitmap, so a drawn pad becomes
  // empty: reset the state and tell the host, instead of leaving it holding a stale PNG.
  const sizeRef = useRef({ width, height });
  const isEmptyRef = useRef(isEmpty);
  isEmptyRef.current = isEmpty;
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  useEffect(() => {
    const previous = sizeRef.current;
    if (previous.width === width && previous.height === height) return;
    sizeRef.current = { width, height };
    drawingRef.current = false;
    lastPointRef.current = null;
    if (!isEmptyRef.current) {
      setIsEmpty(true);
      onChangeRef.current(null);
    }
  }, [width, height]);

  function getPoint(canvas: HTMLCanvasElement, event: React.PointerEvent<HTMLCanvasElement>) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = rect.width > 0 ? canvas.width / rect.width : 1;
    const scaleY = rect.height > 0 ? canvas.height / rect.height : 1;
    return { x: (event.clientX - rect.left) * scaleX, y: (event.clientY - rect.top) * scaleY };
  }

  function handlePointerDown(event: React.PointerEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current;
    if (disabled || !canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    try {
      canvas.setPointerCapture?.(event.pointerId);
    } catch {
      // Pointer capture is an enhancement; drawing works without it.
    }
    const color = getComputedStyle(canvas).color;
    if (color) {
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
    }
    ctx.lineWidth = strokeWidth;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    const point = getPoint(canvas, event);
    // A tap leaves a dot, so a single touch is a mark and not an empty pad.
    ctx.beginPath();
    ctx.arc(point.x, point.y, strokeWidth / 2, 0, Math.PI * 2);
    ctx.fill();
    drawingRef.current = true;
    lastPointRef.current = point;
  }

  function handlePointerMove(event: React.PointerEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current;
    const last = lastPointRef.current;
    if (!drawingRef.current || !canvas || !last) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const point = getPoint(canvas, event);
    ctx.beginPath();
    ctx.moveTo(last.x, last.y);
    ctx.lineTo(point.x, point.y);
    ctx.stroke();
    lastPointRef.current = point;
  }

  function endStroke() {
    const canvas = canvasRef.current;
    if (!drawingRef.current || !canvas) return;
    drawingRef.current = false;
    lastPointRef.current = null;
    setIsEmpty(false);
    onChange(canvas.toDataURL("image/png"));
  }

  function handleClear() {
    const canvas = canvasRef.current;
    if (disabled || !canvas) return;
    const ctx = canvas.getContext("2d");
    if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
    drawingRef.current = false;
    lastPointRef.current = null;
    setIsEmpty(true);
    onChange(null);
  }

  return (
    <div
      ref={ref}
      data-slot="signature-pad"
      data-empty={isEmpty ? "true" : "false"}
      className={cn("flex flex-col gap-2", className)}
    >
      <canvas
        ref={canvasRef}
        data-slot="signature-pad-canvas"
        role="img"
        width={width}
        height={height}
        aria-label={ariaLabel}
        aria-invalid={invalid ? true : undefined}
        aria-describedby={invalid ? messageId : undefined}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={endStroke}
        onPointerCancel={endStroke}
        style={{ aspectRatio: `${width} / ${height}` }}
        className={cn(
          "w-full touch-none rounded-md border bg-background text-foreground",
          invalid ? "border-destructive" : "border-border",
          disabled && "cursor-not-allowed opacity-50",
        )}
      />
      <div className="flex items-start justify-between gap-2">
        {invalid ? (
          <p
            id={messageId}
            role="alert"
            data-slot="signature-pad-empty-message"
            className="text-xs text-destructive"
          >
            {emptyMessage}
          </p>
        ) : (
          <span />
        )}
        <button
          type="button"
          data-slot="signature-pad-clear-button"
          disabled={disabled || isEmpty}
          onClick={handleClear}
          className="inline-flex min-h-9 shrink-0 items-center justify-center rounded-md border border-border px-3 text-sm font-medium transition-colors hover:bg-accent/50 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {clearLabel}
        </button>
      </div>
    </div>
  );
}

MosaicSignaturePad.displayName = "MosaicSignaturePad";
