/**
 * MosaicDateTimeField — tests
 *
 * Coverage: native type=datetime-local input with the MosaicInput styling; label
 * wired to the input; required `locale` drives `lang` and the Intl-formatted value;
 * local ISO date-time (YYYY-MM-DDTHH:mm) in and out; min/max/required/disabled;
 * error message with aria-invalid + aria-describedby.
 */

import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { MosaicDateTimeField } from "./MosaicDateTimeField.js";

const BASE_PROPS = {
  label: "Date et heure de remise",
  locale: "fr-FR",
  value: "",
  onChange: vi.fn(),
};

function formatLongShort(locale: string, date: Date): string {
  return new Intl.DateTimeFormat(locale, { dateStyle: "long", timeStyle: "short" }).format(date);
}

describe("MosaicDateTimeField", () => {
  it("renders a datetime-local input labelled by the required label prop", () => {
    render(<MosaicDateTimeField {...BASE_PROPS} />);
    const input = screen.getByLabelText("Date et heure de remise") as HTMLInputElement;
    expect(input.type).toBe("datetime-local");
    expect(input.getAttribute("data-slot")).toBe("input");
  });

  it("exposes data-slot='date-time-field' on the root", () => {
    const { container } = render(<MosaicDateTimeField {...BASE_PROPS} />);
    expect(container.querySelector("[data-slot='date-time-field']")).toBeTruthy();
  });

  it("sets lang from the required locale", () => {
    render(<MosaicDateTimeField {...BASE_PROPS} locale="de-DE" />);
    expect(screen.getByLabelText("Date et heure de remise").getAttribute("lang")).toBe("de-DE");
  });

  it("shows the value and formats it with Intl.DateTimeFormat(locale)", () => {
    const { container, rerender } = render(
      <MosaicDateTimeField {...BASE_PROPS} value="2026-12-12T14:30" />,
    );
    expect((screen.getByLabelText("Date et heure de remise") as HTMLInputElement).value).toBe(
      "2026-12-12T14:30",
    );
    const expectedFr = formatLongShort("fr-FR", new Date(2026, 11, 12, 14, 30));
    expect(container.querySelector("[data-slot='date-time-field-formatted']")?.textContent).toBe(
      expectedFr,
    );

    rerender(<MosaicDateTimeField {...BASE_PROPS} locale="en-US" value="2026-12-12T14:30" />);
    const expectedUs = formatLongShort("en-US", new Date(2026, 11, 12, 14, 30));
    expect(container.querySelector("[data-slot='date-time-field-formatted']")?.textContent).toBe(
      expectedUs,
    );
    expect(expectedUs).not.toBe(expectedFr);
  });

  it("renders no formatted value when empty or not a valid date-time", () => {
    const { container, rerender } = render(<MosaicDateTimeField {...BASE_PROPS} value="" />);
    expect(container.querySelector("[data-slot='date-time-field-formatted']")).toBeNull();
    rerender(<MosaicDateTimeField {...BASE_PROPS} value="2026-12-12T25:99" />);
    expect(container.querySelector("[data-slot='date-time-field-formatted']")).toBeNull();
  });

  it("calls onChange with the local ISO date-time string", () => {
    const onChange = vi.fn();
    render(<MosaicDateTimeField {...BASE_PROPS} onChange={onChange} />);
    fireEvent.change(screen.getByLabelText("Date et heure de remise"), {
      target: { value: "2026-12-13T09:15" },
    });
    expect(onChange).toHaveBeenCalledWith("2026-12-13T09:15");
  });

  it("forwards min, max, required and disabled", () => {
    render(
      <MosaicDateTimeField
        {...BASE_PROPS}
        min="2026-01-01T00:00"
        max="2026-12-31T23:59"
        required
        disabled
      />,
    );
    const input = screen.getByLabelText("Date et heure de remise") as HTMLInputElement;
    expect(input.min).toBe("2026-01-01T00:00");
    expect(input.max).toBe("2026-12-31T23:59");
    expect(input.required).toBe(true);
    expect(input.disabled).toBe(true);
  });

  it("shows the error message, marks the input invalid and describes it by the message", () => {
    render(<MosaicDateTimeField {...BASE_PROPS} errorMessage="Horaire invalide" />);
    const input = screen.getByLabelText("Date et heure de remise");
    const message = screen.getByText("Horaire invalide");
    expect(message.getAttribute("role")).toBe("alert");
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(input.getAttribute("aria-describedby")).toContain(message.id);
  });

  it("has no error semantics without an error message", () => {
    render(<MosaicDateTimeField {...BASE_PROPS} />);
    expect(screen.getByLabelText("Date et heure de remise").hasAttribute("aria-invalid")).toBe(
      false,
    );
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
