/**
 * MosaicDateTimeField — labelled native date-time input with a locale-formatted readout
 *
 * Wraps a native `<input type="datetime-local">` styled like MosaicInput. The value
 * goes in and out as a local ISO date-time without offset (`YYYY-MM-DDTHH:mm`), the
 * native input's own format; the host converts to an instant if it needs one.
 * Mosaic has no locale provider: `locale` (BCP-47) is a required prop, sets the
 * input's `lang`, and drives the formatted readout through
 * Intl.DateTimeFormat(locale) — there is no hardcoded format string.
 *
 * Pattern: MosaicDocumentUpload.tsx. No "use client" — prepend-use-client.mjs adds
 * it to dist. Every user-facing string is a caller-supplied prop.
 *
 * @example
 * <MosaicDateTimeField
 *   label="Return date and time"
 *   locale="fr-FR"
 *   value={value}
 *   onChange={setValue}
 * />
 */

import type * as React from "react";
import { DateFieldBase } from "../date-field/date-field-base.js";

export interface MosaicDateTimeFieldProps {
  /** Visible label, wired to the input. Required, no default. */
  label: string;
  /** BCP-47 locale tag supplied by the host, e.g. `fr-FR`. Required, no default. */
  locale: string;
  /** Local ISO date-time `YYYY-MM-DDTHH:mm`, or an empty string for no value. */
  value: string;
  /** Called with the local ISO date-time, or an empty string when cleared. */
  onChange: (value: string) => void;
  /** Earliest accepted date-time, `YYYY-MM-DDTHH:mm`. */
  min?: string;
  /** Latest accepted date-time, `YYYY-MM-DDTHH:mm`. */
  max?: string;
  /** Marks the input as required. */
  required?: boolean;
  /** Disables the input. */
  disabled?: boolean;
  /** Host-localized error message; when set the input is marked invalid. */
  errorMessage?: string;
  /** Additional Tailwind classes on the root element. */
  className?: string;
  /** React 19 ref prop — forwarded to the root element. */
  ref?: React.Ref<HTMLDivElement>;
}

const ISO_DATE_TIME = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/;

function formatDateTime(value: string, locale: string): string | null {
  const match = ISO_DATE_TIME.exec(value);
  if (!match) return null;
  const [year, month, day, hour, minute] = match.slice(1).map(Number);
  const date = new Date(year, month - 1, day, hour, minute);
  // Reject overflow (month 13, hour 25, minute 99 ...) that Date would silently roll over.
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day ||
    date.getHours() !== hour ||
    date.getMinutes() !== minute
  ) {
    return null;
  }
  return new Intl.DateTimeFormat(locale, { dateStyle: "long", timeStyle: "short" }).format(date);
}

/**
 * MosaicDateTimeField — native date-time input, MosaicInput styling, Intl-formatted readout.
 */
export function MosaicDateTimeField({ label, onChange, ...rest }: MosaicDateTimeFieldProps) {
  return (
    <DateFieldBase
      {...rest}
      label={label}
      onChange={onChange}
      inputType="datetime-local"
      slot="date-time-field"
      format={formatDateTime}
    />
  );
}

MosaicDateTimeField.displayName = "MosaicDateTimeField";
