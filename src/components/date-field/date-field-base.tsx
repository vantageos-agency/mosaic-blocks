/**
 * DateFieldBase — internal shell shared by MosaicDateField and MosaicDateTimeField.
 *
 * Not exported from the package entry. Renders a label, a MosaicInput of the
 * given native type, the Intl-formatted value and the error message. Mosaic has no
 * locale provider, so the host supplies `locale` (BCP-47); the formatted value is
 * produced by Intl.DateTimeFormat(locale), never by a hardcoded format string.
 * No "use client" — prepend-use-client.mjs adds it to dist.
 */

import type * as React from "react";
import { useId } from "react";
import { MosaicInput } from "../input/MosaicInput.js";

function cn(...classes: (string | undefined | null | false)[]): string {
  return classes.filter(Boolean).join(" ");
}

export interface DateFieldBaseProps {
  /** Native input type. */
  inputType: "date" | "datetime-local";
  /** `data-slot` of the root; the formatted-value slot is `<slot>-formatted`. */
  slot: string;
  label: string;
  locale: string;
  value: string;
  onChange: (value: string) => void;
  /** Returns the display text for the value, or null when the value is not a valid date. */
  format: (value: string, locale: string) => string | null;
  min?: string;
  max?: string;
  required?: boolean;
  disabled?: boolean;
  errorMessage?: string;
  className?: string;
  ref?: React.Ref<HTMLDivElement>;
}

export function DateFieldBase({
  inputType,
  slot,
  label,
  locale,
  value,
  onChange,
  format,
  min,
  max,
  required,
  disabled,
  errorMessage,
  className,
  ref,
}: DateFieldBaseProps) {
  const inputId = useId();
  const errorId = useId();
  const formattedId = useId();
  const formatted = value === "" ? null : format(value, locale);
  const describedBy =
    [formatted !== null ? formattedId : null, errorMessage !== undefined ? errorId : null]
      .filter(Boolean)
      .join(" ") || undefined;

  return (
    <div ref={ref} data-slot={slot} className={cn("flex flex-col gap-1.5", className)}>
      <label htmlFor={inputId} className="text-sm font-medium text-foreground">
        {label}
      </label>
      <MosaicInput
        id={inputId}
        type={inputType}
        lang={locale}
        value={value}
        min={min}
        max={max}
        required={required}
        disabled={disabled}
        aria-invalid={errorMessage !== undefined ? true : undefined}
        aria-describedby={describedBy}
        onChange={(event: React.ChangeEvent<HTMLInputElement>) => onChange(event.target.value)}
      />
      {formatted !== null && (
        <p
          id={formattedId}
          data-slot={`${slot}-formatted`}
          className="text-xs text-muted-foreground"
        >
          {formatted}
        </p>
      )}
      {errorMessage !== undefined && (
        <p
          id={errorId}
          role="alert"
          data-slot={`${slot}-error`}
          className="text-xs text-destructive"
        >
          {errorMessage}
        </p>
      )}
    </div>
  );
}
