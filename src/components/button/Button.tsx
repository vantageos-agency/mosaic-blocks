/**
 * MosaicButton — @base-ui/react Button primitive
 *
 * Ported from heyfabrika/styleui (MIT) with namespace and import adaptations.
 * Source: https://github.com/heyfabrika/styleui/blob/main/components/ui/button.tsx
 *
 * Uses @base-ui/react/button as the headless base per ADR-0001.
 * Styling: Tailwind v4 + cva variants. A consumer `className` is merged with
 * tailwind-merge: a consumer class wins over the base class it conflicts with,
 * without `!`. With no `className`, the class string is the cva output unchanged.
 * API: data-slot="button" attribution, ref as regular prop (React 19).
 */

import { Button as ButtonPrimitive } from "@base-ui/react/button";
import type { VariantProps } from "class-variance-authority";
import type * as React from "react";
import { twMerge } from "tailwind-merge";
import { buttonVariants } from "./button-variants.js";

// ── Utility ──────────────────────────────────────────────────────────────────

/**
 * Appends the consumer `className` to the base classes, dropping every base class
 * the consumer overrides (tailwind-merge decides the conflict). Base classes are
 * never merged among themselves, so a render with no conflicting consumer class
 * is byte-identical to a plain concatenation.
 */
function mergeClassName(base: string, consumer: string | undefined): string {
  if (!consumer) return base;
  const kept = base
    .split(/\s+/)
    .filter((token) => token && twMerge(token, consumer).split(" ").includes(token));
  return [...kept, consumer].join(" ");
}

// ── Component ─────────────────────────────────────────────────────────────────

export interface MosaicButtonProps
  extends Omit<ButtonPrimitive.Props, "ref">,
    VariantProps<typeof buttonVariants> {
  className?: string;
  /** ref is typed as HTMLElement to preserve the original public API surface */
  ref?: React.Ref<HTMLElement>;
}

/**
 * MosaicButton — production Button atom for @vantageos/mosaic-blocks.
 *
 * Built on @base-ui/react/button (ADR-0001). Headless, accessible by default.
 * Accepts all native button props + variant/size from cva.
 *
 * @example
 * <MosaicButton variant="secondary" size="lg">Save</MosaicButton>
 * <MosaicButton variant="destructive" disabled>Delete</MosaicButton>
 */
export function MosaicButton({ className, variant, size, ref, ...props }: MosaicButtonProps) {
  return (
    <ButtonPrimitive
      ref={ref as React.Ref<HTMLButtonElement>}
      data-slot="button"
      className={mergeClassName(buttonVariants({ variant, size }), className)}
      {...props}
    />
  );
}

MosaicButton.displayName = "MosaicButton";

export { buttonVariants };
