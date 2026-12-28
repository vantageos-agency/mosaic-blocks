# Auth & Multi-Tenant Guide — `@vantageos/mosaic-blocks`

This document covers all authentication and multi-tenant components: installation, quick-start, Clerk integration patterns, RBAC, webhook sync, and migration notes from the `anydebate` upstream.

---

## Installation and peer dependencies

```bash
# Required for all auth components
npm install @vantageos/mosaic-blocks @clerk/nextjs @vantageos/cloud-identity

# Required ONLY when using MosaicClerkWebhookHandler
npm install svix
```

> **IMPORTANT — svix optional peer dependency**
>
> `MosaicClerkWebhookHandler` uses a literal dynamic `import("svix")` to verify Clerk webhook signatures. `svix` is declared as an **optional peer dependency** (`^1.0.0`) and is **never bundled** into `@vantageos/mosaic-blocks`.
>
> If you use `MosaicClerkWebhookHandler` without installing `svix`, the handler **throws an explicit `Error`** with install instructions at the point of the first webhook call — not a silent failure.
>
> **If you do not use `MosaicClerkWebhookHandler`, you do not need to install `svix`.**

Peer dependency matrix:

| Package | Required when | Version |
|---------|--------------|---------|
| `@clerk/nextjs` | Any auth component | `^7` |
| `@vantageos/cloud-identity` | `MosaicMultiTenantProvider`, `useEffectiveWorkspaceId` | `>=0.6.0` |
| `svix` | `MosaicClerkWebhookHandler` only | `^1.0.0` |

---

## Quick-start: multi-tenant auth in 4 steps

### Step 1 — Wrap with MosaicMultiTenantProvider

```tsx
// app/providers.tsx
"use client";

import { ClerkProvider } from "@clerk/nextjs";
import { MosaicMultiTenantProvider } from "@vantageos/mosaic-blocks";
import { resolveTenantIdOrAbsent } from "@vantageos/cloud-identity"; // >= 0.6.0

// cloud-identity exports no `resolveWorkspaceId`; adapt its typed result to the
// (orgId) => string | null shape the prop expects.
const resolveWorkspaceId = (orgId: string | null) => {
  const r = resolveTenantIdOrAbsent({ kind: "session", identity: { orgId } });
  return r.present ? r.tenantId : null;
};

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <MosaicMultiTenantProvider
      clerkProvider={ClerkProvider} // docs-typecheck: expect-error TS2322 — the prop type rejects @clerk/nextjs 7 ClerkProvider (async, children required): component type defect to fix in src, task k17cy8hdkmahb7e26m0c5yb5dn8kryew
      publishableKey={process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY}
      resolveWorkspaceId={resolveWorkspaceId}
    >
      {children}
    </MosaicMultiTenantProvider>
  );
}
```

```tsx
// app/layout.tsx
import { Providers } from "./providers";

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
```

### Step 2 — Add sign-in and sign-up pages

```tsx
// app/sign-in/[[...sign-in]]/page.tsx
import { SignIn } from "@clerk/nextjs";
import { MosaicSignInLayout } from "@vantageos/mosaic-blocks";

export default function SignInPage() {
  return (
    <MosaicSignInLayout
      clerkSignIn={SignIn} // docs-typecheck: expect-error TS2322 — the prop type rejects @clerk/nextjs 7 SignIn (path is only allowed with routing="path"): component type defect to fix in src, task k17cy8hdkmahb7e26m0c5yb5dn8kryew
      signUpUrl="/sign-up"
      afterSignInUrl="/dashboard"
      headline="Welcome back"
      subheadline="Sign in to your workspace"
    />
  );
}
```

```tsx
// app/sign-up/[[...sign-up]]/page.tsx
import { SignUp } from "@clerk/nextjs";
import { MosaicSignUpLayout } from "@vantageos/mosaic-blocks";

export default function SignUpPage() {
  return (
    <MosaicSignUpLayout
      clerkSignUp={SignUp} // docs-typecheck: expect-error TS2322 — the prop type rejects @clerk/nextjs 7 SignUp (path is only allowed with routing="path"): component type defect to fix in src, task k17cy8hdkmahb7e26m0c5yb5dn8kryew
      signInUrl="/sign-in"
      afterSignUpUrl="/onboarding"
    />
  );
}
```

### Step 3 — Add org switcher and user button

```tsx
// components/AppHeader.tsx
"use client";

import { OrganizationSwitcher, UserButton } from "@clerk/nextjs";
import { MosaicClerkOrgSwitcher, MosaicUserButton } from "@vantageos/mosaic-blocks";

export function AppHeader() {
  return (
    <header className="flex items-center justify-between p-4 border-b">
      <MosaicClerkOrgSwitcher
        clerkOrgSwitcher={OrganizationSwitcher}
        afterCreateOrganizationUrl="/dashboard"
        afterSelectOrganizationUrl="/dashboard"
        afterLeaveOrganizationUrl="/"
        hidePersonal={false}
      />
      <MosaicUserButton
        clerkUserButton={UserButton}
        afterSignOutUrl="/"
        showName={false}
      />
    </header>
  );
}
```

### Step 4 — Set up webhook sync to Convex

Install `svix` first:

```bash
npm install svix
```

```ts
// app/api/webhooks/clerk/route.ts
import { MosaicClerkWebhookHandler } from "@vantageos/mosaic-blocks";

export async function POST(req: Request) {
  return MosaicClerkWebhookHandler(req, {
    webhookSecret: process.env.CLERK_WEBHOOK_SECRET!,

    onOrganizationCreated: async (org) => {
      // Sync to Convex: await convex.mutation(api.orgs.create, { ...org })
      console.log("Org created:", org.id, org.name);
    },

    onMembershipCreated: async (data) => {
      // Sync to Convex: await convex.mutation(api.memberships.add, { ... })
      console.log("Member joined:", data.publicUserData.userId, data.organization.id);
    },

    onMembershipDeleted: async (data) => {
      // Sync to Convex: await convex.mutation(api.memberships.remove, { ... })
      console.log("Member left:", data.publicUserData.userId, data.organization.id);
    },
  });
}
```

Register the webhook in the Clerk dashboard under **Webhooks**, pointing to `https://yourdomain.com/api/webhooks/clerk`. Set the `CLERK_WEBHOOK_SECRET` environment variable.

---

## Component reference

### MosaicSignInLayout

Mobile-first sign-in page layout with OKLCH-themed Clerk `<SignIn>` widget.

```ts
interface MosaicSignInLayoutProps {
  clerkSignIn: React.ComponentType<{
    appearance?: Record<string, unknown>;
    signUpUrl?: string;
    signInUrl?: string;
    fallbackRedirectUrl?: string;
    forceRedirectUrl?: string;
    routing?: "hash" | "path" | "virtual";
    path?: string;
    [key: string]: unknown;
  }>;
  signUpUrl?: string;
  signInUrl?: string;
  afterSignInUrl?: string;
  forceRedirectUrl?: string;
  routing?: "hash" | "path" | "virtual";
  path?: string;
  headline?: string;
  subheadline?: string;
  className?: string;
}
```

Clerk is injected as a prop so `@vantageos/mosaic-blocks` does not bundle `@clerk/nextjs` directly — the consumer controls the Clerk version.

### MosaicSignUpLayout

Mobile-first sign-up page layout with OKLCH-themed Clerk `<SignUp>` widget.

```ts
interface MosaicSignUpLayoutProps {
  clerkSignUp: React.ComponentType<{
    appearance?: Record<string, unknown>;
    signInUrl?: string;
    signUpUrl?: string;
    fallbackRedirectUrl?: string;
    forceRedirectUrl?: string;
    routing?: "hash" | "path" | "virtual";
    path?: string;
    [key: string]: unknown;
  }>;
  signInUrl?: string;
  signUpUrl?: string;
  afterSignUpUrl?: string;
  forceRedirectUrl?: string;
  routing?: "hash" | "path" | "virtual";
  path?: string;
  headline?: string;
  subheadline?: string;
  className?: string;
}
```

### MosaicClerkOrgSwitcher vs MosaicOrgSwitcher

These are two distinct components with different data sources:

| | `MosaicClerkOrgSwitcher` | `MosaicOrgSwitcher` |
|---|---|---|
| **Data source** | Clerk — reads live org memberships from Clerk session | Props — caller passes `organizations[]` array |
| **Auth dependency** | Requires `@clerk/nextjs` in scope | None — purely presentational |
| **Use when** | Inside an authenticated app shell | Building custom org pickers, demos, Storybook |
| **Clerk component** | `OrganizationSwitcher` injected via `clerkOrgSwitcher` prop | N/A |

```ts
import type { MosaicOrg } from "@vantageos/mosaic-blocks";

// MosaicClerkOrgSwitcher props
interface MosaicClerkOrgSwitcherProps {
  clerkOrgSwitcher: React.ComponentType<{
    appearance?: Record<string, unknown>;
    afterCreateOrganizationUrl?: string;
    afterSelectOrganizationUrl?: string;
    afterSelectPersonalUrl?: string;
    afterLeaveOrganizationUrl?: string;
    hidePersonal?: boolean;
    [key: string]: unknown;
  }>;
  afterCreateOrganizationUrl?: string;
  afterSelectOrganizationUrl?: string;
  afterSelectPersonalUrl?: string;
  afterLeaveOrganizationUrl?: string;
  hidePersonal?: boolean;
  "data-testid"?: string;
  className?: string;
}

// MosaicOrgSwitcher props (presentational)
interface MosaicOrgSwitcherProps {
  organizations?: MosaicOrg[];    // { id, name, avatarUrl?, slug? }[]
  currentOrgId?: string;
  onSelectOrg?: (orgId: string) => void;
  onCreateOrg?: () => void;
  createOrgLabel: string;
  triggerAriaLabel: string;       // accessible name of the trigger
  noOrgSelectedLabel: string;     // shown when no organization is selected
  className?: string;
}
```

### MosaicUserButton

```ts
interface MosaicUserButtonProps {
  clerkUserButton: React.ComponentType<{
    appearance?: Record<string, unknown>;
    afterSignOutUrl?: string;
    showName?: boolean;
    [key: string]: unknown;
  }>;
  afterSignOutUrl?: string;
  showName?: boolean;
  className?: string;
}
```

### MosaicOrgProfilePage

Renders Clerk's `<OrganizationProfile>` page for team management (members, roles, settings).

```ts
interface MosaicOrgProfilePageProps {
  clerkOrgProfile: React.ComponentType<{
    appearance?: Record<string, unknown>;
    routing?: "hash" | "path" | "virtual";
    path?: string;
    [key: string]: unknown;
  }>;
  routing?: "hash" | "path" | "virtual";
  path?: string;   // required when routing="path"
  className?: string;
}
```

---

## Multi-tenant: MosaicMultiTenantProvider

### How it works

`MosaicMultiTenantProvider` composes:
1. **Clerk** (`ClerkProvider`) — handles authentication, sessions, org membership
2. **`@vantageos/cloud-identity`** — provides the tenant-resolution and scope-filter primitives; the `resolveWorkspaceId` prop maps a Clerk org ID to an internal workspace ID (build it on `resolveTenantIdOrAbsent`, available from 0.6.0)

The provider resolves the effective workspace ID and exposes it via React context.

```ts
interface MosaicWorkspaceContext {
  workspaceId: string | null;
  isLoading: boolean;
}

interface MosaicMultiTenantProviderProps {
  children: React.ReactNode;
  clerkProvider: React.ComponentType<{
    publishableKey?: string;
    appearance?: Record<string, unknown>;
    children?: React.ReactNode;
    [key: string]: unknown;
  }>;
  publishableKey?: string;
  /**
   * Workspace ID resolver, typically built on `resolveTenantIdOrAbsent` from @vantageos/cloud-identity.
   * Called with the current Clerk org ID (null = personal workspace).
   * Defaults to identity pass-through when not provided.
   */
  resolveWorkspaceId?: (orgId: string | null) => Promise<string | null> | string | null;
  initialOrgId?: string | null;
  appearance?: Record<string, unknown>;   // Clerk appearance override
}
```

### useMosaicWorkspace

Read the resolved workspace ID anywhere in the tree:

```tsx
"use client";
import { useMosaicWorkspace } from "@vantageos/mosaic-blocks";

function ConvexQueryWrapper({ children }: { children: (workspaceId: string) => React.ReactNode }) {
  const { workspaceId, isLoading } = useMosaicWorkspace();

  if (isLoading) return <p>Loading…</p>;
  if (!workspaceId) return <p>No workspace selected.</p>;

  // Use workspaceId to scope Convex queries in the children, e.g.
  // useQuery(api.items.list, { workspaceId })
  return <>{children(workspaceId)}</>;
}
```

### useEffectiveWorkspaceId

`useEffectiveWorkspaceId` is a re-export alias of `useMosaicWorkspace`. Behaviour is identical. It is not a cloud-identity symbol (cloud-identity names its equivalent `getEffectiveTenantId`).

```tsx
import { useEffectiveWorkspaceId } from "@vantageos/mosaic-blocks";

const { workspaceId } = useEffectiveWorkspaceId();
```

---

## MosaicClerkWebhookHandler

> **Requires `svix` installed in your app.** See "Installation and peer dependencies" above.

A pure async function (not a React component) for use in Next.js App Router API route handlers. Verifies Clerk webhook signatures via `svix`, then dispatches events to your callbacks.

```ts
import type { MosaicClerkMembership, MosaicClerkOrganization } from "@vantageos/mosaic-blocks";

interface MosaicClerkWebhookHandlerOptions {
  webhookSecret: string;
  onOrganizationCreated?: (org: MosaicClerkOrganization) => Promise<void> | void;
  onMembershipCreated?: (data: MosaicClerkMembership) => Promise<void> | void;
  onMembershipDeleted?: (data: MosaicClerkMembership) => Promise<void> | void;
}

// Returns Promise<Response> — compatible with Next.js App Router route handlers
declare function MosaicClerkWebhookHandler(
  req: Request,
  options: MosaicClerkWebhookHandlerOptions,
): Promise<Response>;
```

**Events handled:**

| Clerk event | Callback |
|---|---|
| `organization.created` | `onOrganizationCreated(org: MosaicClerkOrganization)` |
| `organizationMembership.created` | `onMembershipCreated(data: MosaicClerkMembership)` |
| `organizationMembership.deleted` | `onMembershipDeleted(data: MosaicClerkMembership)` |

**Error handling:** returns `HTTP 400` for missing/invalid svix headers or failed signature verification; `HTTP 500` for handler callback errors. If `svix` is not installed, the handler throws an explicit `Error` before processing the request — wire your route handler to catch it and return an appropriate response (e.g. 500).

**Implementation note:** `svix` is imported via a literal dynamic `import("svix")`. TypeScript resolves the types at build time (via `svix` in devDependencies) while keeping the package out of the bundle at runtime. Consumers declare `svix` as an optional peer dependency and install it only when using this handler.

---

## RBAC — role-based access control

Clerk handles RBAC via organization roles. Roles are available in Clerk's session claims. mosaic-blocks provides `MosaicOrgRoleBadge` (visual display) but does not implement access-control logic — use Clerk's middleware for route protection.

```tsx
// middleware.ts — Clerk route protection
import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";

const isProtectedRoute = createRouteMatcher(["/dashboard(.*)", "/settings(.*)"]);

export default clerkMiddleware(async (auth, req) => {
  if (isProtectedRoute(req)) await auth.protect();
});

export const config = {
  matcher: ["/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)"],
};
```

For displaying member roles visually:

```tsx
import { MosaicOrgRoleBadge } from "@vantageos/mosaic-blocks";

// role: "owner" | "admin" | "member"; label and description are host-owned, required
<MosaicOrgRoleBadge role="admin" label="Admin" description="Manages members and settings" />
```

---

## Clerk appearance — OKLCH tokens

All auth components inject a pre-configured OKLCH appearance object into their respective Clerk components. The appearance reads from CSS custom properties (`--primary`, `--background`, `--foreground`, etc.) so it adapts automatically to light/dark mode when used with `MosaicThemeProvider`.

You can override the appearance by passing `appearance` to `MosaicMultiTenantProvider`:

```tsx
import { ClerkProvider } from "@clerk/nextjs";
import { MosaicMultiTenantProvider } from "@vantageos/mosaic-blocks";

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <MosaicMultiTenantProvider
      clerkProvider={ClerkProvider} // docs-typecheck: expect-error TS2322 — the prop type rejects @clerk/nextjs 7 ClerkProvider (async, children required): component type defect to fix in src, task k17cy8hdkmahb7e26m0c5yb5dn8kryew
      publishableKey={process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY}
      appearance={{
        variables: {
          colorPrimary: "oklch(0.6 0.2 250)",
          borderRadius: "0.75rem",
        },
      }}
    >
      {children}
    </MosaicMultiTenantProvider>
  );
}
```

---

## Migration note: anydebate → cloud-identity scope

The auth components in `@vantageos/mosaic-blocks` were ported from the `any-debate-ai` upstream repository (`dev` branch) as part of the `mosaic-blocks-absorb-anydebate-v1` mission (T1.5).

**What changed for consumers:**

| anydebate upstream | mosaic-blocks |
|---|---|
| `DeviceProvider` (internal, debate-specific) | `MosaicDeviceProvider` (generic, exported) |
| `contexts/DeviceProvider.tsx` | `@vantageos/mosaic-blocks` (named import) |
| Hardcoded Clerk `publishableKey` | Injected via `MosaicMultiTenantProvider` props |
| Internal `workspaceId` resolution | Resolved through the `resolveWorkspaceId` prop, built on `@vantageos/cloud-identity` `resolveTenantIdOrAbsent` |
| `OrganizationSwitcher` (Clerk direct) | `MosaicClerkOrgSwitcher` (Clerk injected as prop) |
| Webhook handler in `/api/webhooks/clerk/route.ts` | `MosaicClerkWebhookHandler` (importable function) |
| `svix` bundled transitively | `svix` must be installed explicitly (optional peer dep `^1.0.0`) — throws an explicit Error with install instructions if absent |

No debate-specific business logic was ported. The UI shell, layout, and auth plumbing are fully generic.

---

## Environment variables

The following environment variables are required in your consuming app:

```bash
# .env.local

# Clerk
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_...
CLERK_SECRET_KEY=sk_...
CLERK_WEBHOOK_SECRET=whsec_...   # Required only for MosaicClerkWebhookHandler

# Sign-in / sign-up URL configuration (Clerk defaults)
NEXT_PUBLIC_CLERK_SIGN_IN_URL=/sign-in
NEXT_PUBLIC_CLERK_SIGN_UP_URL=/sign-up
NEXT_PUBLIC_CLERK_AFTER_SIGN_IN_URL=/dashboard
NEXT_PUBLIC_CLERK_AFTER_SIGN_UP_URL=/onboarding
```
