/**
 * MosaicCard — RED-first TDD
 *
 * Run 1: RED (no impl yet)
 * Run 2: GREEN (after MosaicCard.tsx exists)
 */

import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import {
  MosaicCard,
  MosaicCardContent,
  MosaicCardDescription,
  MosaicCardFooter,
  MosaicCardHeader,
  MosaicCardTitle,
} from "./MosaicCard.js";

describe("MosaicCard", () => {
  it("renders a div with data-slot='card'", () => {
    render(<MosaicCard data-testid="card">content</MosaicCard>);
    const el = screen.getByTestId("card");
    expect(el.getAttribute("data-slot")).toBe("card");
  });

  it("accepts and applies additional className", () => {
    render(
      <MosaicCard data-testid="card" className="custom-class">
        content
      </MosaicCard>,
    );
    expect(screen.getByTestId("card").className).toContain("custom-class");
  });

  it("renders children", () => {
    render(<MosaicCard data-testid="card">Hello Card</MosaicCard>);
    expect(screen.getByText("Hello Card")).toBeTruthy();
  });
});

describe("MosaicCardHeader", () => {
  it("renders with data-slot='card-header'", () => {
    render(<MosaicCardHeader data-testid="header">header</MosaicCardHeader>);
    expect(screen.getByTestId("header").getAttribute("data-slot")).toBe("card-header");
  });
});

describe("MosaicCardTitle", () => {
  it("renders with data-slot='card-title'", () => {
    render(<MosaicCardTitle data-testid="title">My Title</MosaicCardTitle>);
    expect(screen.getByTestId("title").getAttribute("data-slot")).toBe("card-title");
  });

  it("renders children text", () => {
    render(<MosaicCardTitle data-testid="title">Title text</MosaicCardTitle>);
    expect(screen.getByText("Title text")).toBeTruthy();
  });

  it("renders an h3 by default", () => {
    render(<MosaicCardTitle data-testid="title">T</MosaicCardTitle>);
    expect(screen.getByTestId("title").tagName).toBe("H3");
  });

  it.each(["h1", "h2", "h4", "h5", "h6"] as const)("renders an %s when as is given", (level) => {
    render(
      <MosaicCardTitle as={level} data-testid="title">
        T
      </MosaicCardTitle>,
    );
    expect(screen.getByTestId("title").tagName).toBe(level.toUpperCase());
  });

  it("keeps data-slot and classes whatever the level", () => {
    render(
      <MosaicCardTitle as="h2" className="extra" data-testid="title">
        T
      </MosaicCardTitle>,
    );
    const el = screen.getByTestId("title");
    expect(el.getAttribute("data-slot")).toBe("card-title");
    expect(el.className).toContain("text-lg font-semibold leading-none tracking-tight");
    expect(el.className).toContain("extra");
  });

  it("does not forward as to the DOM", () => {
    render(
      <MosaicCardTitle as="h2" data-testid="title">
        T
      </MosaicCardTitle>,
    );
    expect(screen.getByTestId("title").hasAttribute("as")).toBe(false);
  });

  it("never puts a render attribute on the DOM, even when a caller casts it in", () => {
    const smuggled = { render: { not: "a DOM attribute" } } as unknown as Record<string, never>;
    render(
      <MosaicCardTitle data-testid="title" {...smuggled}>
        T
      </MosaicCardTitle>,
    );
    expect(screen.getByTestId("title").hasAttribute("render")).toBe(false);
  });

  it("rejects render and any non-HTML prop at type level", () => {
    // @ts-expect-error render is not a heading prop
    const a = <MosaicCardTitle render={() => null}>T</MosaicCardTitle>;
    // @ts-expect-error only h1..h6 are valid levels
    const b = <MosaicCardTitle as="div">T</MosaicCardTitle>;
    // @ts-expect-error unknown props are not part of the contract
    const c = <MosaicCardTitle notAnHtmlProp="x">T</MosaicCardTitle>;
    expect([a, b, c]).toHaveLength(3);
  });
});

describe("MosaicCardDescription", () => {
  it("renders with data-slot='card-description'", () => {
    render(<MosaicCardDescription data-testid="desc">desc</MosaicCardDescription>);
    expect(screen.getByTestId("desc").getAttribute("data-slot")).toBe("card-description");
  });
});

describe("MosaicCardContent", () => {
  it("renders with data-slot='card-content'", () => {
    render(<MosaicCardContent data-testid="content">content</MosaicCardContent>);
    expect(screen.getByTestId("content").getAttribute("data-slot")).toBe("card-content");
  });
});

describe("MosaicCardFooter", () => {
  it("renders with data-slot='card-footer'", () => {
    render(<MosaicCardFooter data-testid="footer">footer</MosaicCardFooter>);
    expect(screen.getByTestId("footer").getAttribute("data-slot")).toBe("card-footer");
  });
});

describe("MosaicCard composition", () => {
  it("composes all sub-parts", () => {
    render(
      <MosaicCard data-testid="card">
        <MosaicCardHeader data-testid="header">
          <MosaicCardTitle data-testid="title">Title</MosaicCardTitle>
          <MosaicCardDescription data-testid="desc">Description</MosaicCardDescription>
        </MosaicCardHeader>
        <MosaicCardContent data-testid="content">Body</MosaicCardContent>
        <MosaicCardFooter data-testid="footer">Footer</MosaicCardFooter>
      </MosaicCard>,
    );
    expect(screen.getByTestId("card").getAttribute("data-slot")).toBe("card");
    expect(screen.getByText("Title")).toBeTruthy();
    expect(screen.getByText("Description")).toBeTruthy();
    expect(screen.getByText("Body")).toBeTruthy();
    expect(screen.getByText("Footer")).toBeTruthy();
  });
});
