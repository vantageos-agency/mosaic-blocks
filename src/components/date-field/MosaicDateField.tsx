/**
 * MosaicDateField — labelled native date input with a locale-formatted readout
 *
 * Wraps a native `<input type="date">` styled like MosaicInput. The value goes in
 * and out as an ISO calendar date (`YYYY-MM-DD`), the native input's own format.
 * Mosaic has no locale provider: `locale` (BCP-47) is a required prop, sets the
 * input's `lang`, and drives the formatted readout through
 * Intl.DateTimeFormat(locale) — there is no hardcoded format string.
 *
 * Pattern: MosaicDocumentUpload.tsx (data-slot, inline cn, React 19 ref prop,
 * displayName, JSDoc). No "use client" — prepend-use-client.mjs adds it to dist.
 * Design tokens only. Every user-facing string (label, error message) is a
 * caller-supplied prop — zero hardcoded copy.
 *
 * @example
 * <MosaicDateField
 *   label="Return date"
 *   locale="fr-FR"
 *   value={value}
 *   onChange={setValue}
 *   errorMessage={error}
 * />
 */

import type * as React from "react";
import { DateFieldBase } from "./date-field-base.js";

export interface MosaicDateFieldProps {
  /** Visible label, wired to the input. Required, no default. */
  label: string;
  /** BCP-47 locale tag supplied by the host, e.g. `fr-FR`. Required, no default. */
  locale: string;
  /** ISO calendar date `YYYY-MM-DD`, or an empty string for no value. */
  value: string;
  /** Called with the ISO calendar date, or an empty string when cleared. */
  onChange: (value: string) => void;
  /** Earliest accepted date, `YYYY-MM-DD`. */
  min?: string;
  /** Latest accepted date, `YYYY-MM-DD`. */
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

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

function formatDate(value: string, locale: string): string | null {
  const match = ISO_DATE.exec(value);
  if (!match) return null;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(year, month - 1, day);
  // Reject overflow such as 2026-02-31, which Date would silently roll into March.
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
    return null;
  }
  return new Intl.DateTimeFormat(locale, { dateStyle: "long" }).format(date);
}

/**
 * MosaicDateField — native date input, MosaicInput styling, Intl-formatted readout.
 */
export function MosaicDateField({ label, onChange, ...rest }: MosaicDateFieldProps) {
  return (
    <DateFieldBase
      {...rest}
      label={label}
      onChange={onChange}
      inputType="date"
      slot="date-field"
      format={formatDate}
    />
  );
}

MosaicDateField.displayName = "MosaicDateField";
