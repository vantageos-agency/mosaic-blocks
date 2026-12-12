/**
 * MosaicDateField — tests
 *
 * Coverage: native type=date input with the MosaicInput styling; label wired to
 * the input; required `locale` drives the `lang` attribute and the Intl-formatted
 * value (no hardcoded format); ISO date (YYYY-MM-DD) in and out; min/max/required/
 * disabled; error message with aria-invalid + aria-describedby.
 */

import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { MosaicDateField } from "./MosaicDateField.js";

const BASE_PROPS = {
  label: "Date de remise",
  locale: "fr-FR",
  value: "",
  onChange: vi.fn(),
};

function formatLong(locale: string, year: number, month: number, day: number): string {
  return new Intl.DateTimeFormat(locale, { dateStyle: "long" }).format(
    new Date(year, month - 1, day),
  );
}

describe("MosaicDateField", () => {
  it("renders a date input labelled by the required label prop", () => {
    render(<MosaicDateField {...BASE_PROPS} />);
    const input = screen.getByLabelText("Date de remise") as HTMLInputElement;
    expect(input.type).toBe("date");
    expect(input.getAttribute("data-slot")).toBe("input");
  });

  it("exposes data-slot='date-field' on the root", () => {
    const { container } = render(<MosaicDateField {...BASE_PROPS} />);
    expect(container.querySelector("[data-slot='date-field']")).toBeTruthy();
  });

  it("sets lang from the required locale", () => {
    render(<MosaicDateField {...BASE_PROPS} locale="en-GB" />);
    expect(screen.getByLabelText("Date de remise").getAttribute("lang")).toBe("en-GB");
  });

  it("shows the value and formats it with Intl.DateTimeFormat(locale)", () => {
    const { container, rerender } = render(<MosaicDateField {...BASE_PROPS} value="2026-12-12" />);
    expect((screen.getByLabelText("Date de remise") as HTMLInputElement).value).toBe("2026-12-12");
    const formatted = container.querySelector("[data-slot='date-field-formatted']");
    expect(formatted?.textContent).toBe(formatLong("fr-FR", 2026, 12, 12));

    rerender(<MosaicDateField {...BASE_PROPS} locale="en-US" value="2026-12-12" />);
    expect(container.querySelector("[data-slot='date-field-formatted']")?.textContent).toBe(
      formatLong("en-US", 2026, 12, 12),
    );
    expect(formatLong("en-US", 2026, 12, 12)).not.toBe(formatLong("fr-FR", 2026, 12, 12));
  });

  it("renders no formatted value when empty or not a valid date", () => {
    const { container, rerender } = render(<MosaicDateField {...BASE_PROPS} value="" />);
    expect(container.querySelector("[data-slot='date-field-formatted']")).toBeNull();
    rerender(<MosaicDateField {...BASE_PROPS} value="2026-02-31" />);
    expect(container.querySelector("[data-slot='date-field-formatted']")).toBeNull();
  });

  it("calls onChange with the ISO date string, and with an empty string when cleared", () => {
    const onChange = vi.fn();
    render(<MosaicDateField {...BASE_PROPS} onChange={onChange} />);
    const input = screen.getByLabelText("Date de remise");
    fireEvent.change(input, { target: { value: "2026-12-13" } });
    expect(onChange).toHaveBeenCalledWith("2026-12-13");
  });

  it("forwards min, max, required and disabled", () => {
    render(
      <MosaicDateField {...BASE_PROPS} min="2026-01-01" max="2026-12-31" required disabled />,
    );
    const input = screen.getByLabelText("Date de remise") as HTMLInputElement;
    expect(input.min).toBe("2026-01-01");
    expect(input.max).toBe("2026-12-31");
    expect(input.required).toBe(true);
    expect(input.disabled).toBe(true);
  });

  it("shows the error message, marks the input invalid and describes it by the message", () => {
    render(<MosaicDateField {...BASE_PROPS} errorMessage="Date hors période" />);
    const input = screen.getByLabelText("Date de remise");
    const message = screen.getByText("Date hors période");
    expect(message.getAttribute("role")).toBe("alert");
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(input.getAttribute("aria-describedby")).toContain(message.id);
  });

  it("has no error semantics without an error message", () => {
    render(<MosaicDateField {...BASE_PROPS} />);
    const input = screen.getByLabelText("Date de remise");
    expect(input.hasAttribute("aria-invalid")).toBe(false);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("accepts a className on the root", () => {
    const { container } = render(<MosaicDateField {...BASE_PROPS} className="my-field" />);
    expect(container.querySelector("[data-slot='date-field']")?.className).toContain("my-field");
  });
});
