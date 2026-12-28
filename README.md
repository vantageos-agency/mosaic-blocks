# @vantageos/mosaic-blocks

[![npm version](https://img.shields.io/npm/v/@vantageos/mosaic-blocks)](https://www.npmjs.com/package/@vantageos/mosaic-blocks)
[![Gate: pnpm gate:local](https://img.shields.io/badge/gate-pnpm%20gate%3Alocal-blue)](docs/CONTRIBUTING.md#delivering-a-pr-with-actions-off)
[![License: FSL-1.1-Apache-2.0](https://img.shields.io/badge/license-FSL--1.1--Apache--2.0-blue)](LICENSE)

**Production-ready composed UI blocks for VantageOS products.** Built on React 19 + Tailwind v4 + `@base-ui/react`. Ships mobile-first, multi-tenant auth, OKLCH theming, and full bilingual (FR+EN) out of the box.

---

## 1. Hero & Positioning

`@vantageos/mosaic-blocks` is the **React composed-block layer** of the VantageOS Mosaic design system. It provides 202 opinionated, fully-typed UI components that integrate natively with:

- **Clerk** — auth sign-in/up flows, org switcher, RBAC, webhook sync
- **Convex** — real-time data binding ready
- **Tailwind v4** — OKLCH semantic color tokens, dark mode, mobile-first breakpoints
- **Next.js 15+** — App Router, Server Components compatible

This is not a headless utility library. Components are composed, styled, and production-tested. Import and use — no assembly required.

> Absorbed from **anydebate** (production SaaS) — these blocks ran in a live multi-tenant debate platform before extraction. See [Section 17 — Credits](#17-credits).

---

## 2. Why This Package (vs shadcn raw / MUI / headless)

| | mosaic-blocks | shadcn raw | MUI | headless-ui |
|---|---|---|---|---|
| Composed blocks (Dashboard, OrgPanel, AgentComposer) | Yes | No | Partial | No |
| OKLCH dark mode out of the box | Yes | Manual | No | No |
| Clerk multi-tenant auth wired in | Yes | DIY | DIY | DIY |
| Mobile-first adaptive system (DeviceProvider) | Yes | No | No | No |
| FR+EN bilingual locale | Yes | No | No | No |
| React 19 / Tailwind v4 native | Yes | Partial | No | Partial |
| Zero config (CSS tokens auto-injected) | Yes | No | No | No |

shadcn/ui is the underlying primitive layer — mosaic-blocks sits on top and composes it with auth, layout, and multi-tenant concerns so you do not have to.

---

## 3. Install

```bash
pnpm add @vantageos/mosaic-blocks
```

### Peer dependencies (required)

| Package | Min version | Required when |
|---|---|---|
| `react` | `^19.0.0` | Always |
| `react-dom` | `^19.0.0` | Always |
| `tailwindcss` | `^4.3.1` | Always |
| `@base-ui/react` | `^1.5.0` | Auto-installed (direct dep) |
| `@clerk/nextjs` | `^7` | Using any auth component |
| `@vantageos/cloud-identity` | `>=0.6.0` | `MosaicMultiTenantProvider` |
| `svix` | `^1.0.0` | `MosaicClerkWebhookHandler` only |
| `@heroui/react` | `^3.2.5` | Optional — only for the registry-screen entry `@vantageos/mosaic-blocks/registre` (with HeroUI's styles) |
| `lucide-react` | `^0.511.0 \|\| ^1.0.0` | Optional — only for the registry-screen entry `@vantageos/mosaic-blocks/registre` |
| `ag-grid-community` | `^36.1.0` | Optional — only for the AG Grid entry `@vantageos/mosaic-blocks/grid` |
| `ag-grid-react` | `^36.1.0` | Optional — only for the AG Grid entry `@vantageos/mosaic-blocks/grid` |

```bash
# Minimal — no auth
pnpm add @vantageos/mosaic-blocks react react-dom tailwindcss

# Full — with Clerk auth
pnpm add @vantageos/mosaic-blocks react react-dom tailwindcss @clerk/nextjs @vantageos/cloud-identity

# Registry-screen blocks (@vantageos/mosaic-blocks/registre)
pnpm add @heroui/react lucide-react

# AG Grid components (@vantageos/mosaic-blocks/grid)
pnpm add ag-grid-community ag-grid-react
```

---

## svix — webhook signature verification

`MosaicClerkWebhookHandler` dynamically imports `svix` at runtime (not at module load) to verify Clerk webhook signatures, and throws an explicit `Error` with installation instructions if it cannot be resolved — it never silently fails.

`svix` is an **optional peer dependency**: `package.json` declares `peerDependencies.svix: "^1.0.0"` with `peerDependenciesMeta.svix.optional: true`, and it is not in `dependencies` (its `devDependencies` entry serves this repository's own tests and is never installed for consumers). Installing `@vantageos/mosaic-blocks` does not install `svix`: install it yourself only if you use `MosaicClerkWebhookHandler`. The range stays `^1.0.0` on purpose — svix 2.x `Webhook.verify()` returns `undefined` instead of the parsed event the handler reads.

```bash
npm install svix
# or
pnpm add svix
```

---

## 4. Quick Start (30 seconds)

```tsx
// app/layout.tsx
import "@vantageos/mosaic-blocks/styles.css";
import { MosaicDeviceProvider } from "@vantageos/mosaic-blocks";

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <MosaicDeviceProvider>{children}</MosaicDeviceProvider>
      </body>
    </html>
  );
}
```

```tsx
// app/dashboard/page.tsx
import { MosaicDashboardLayout } from "@vantageos/mosaic-blocks";
import Link from "next/link";

export default function DashboardPage() {
  return (
    <MosaicDashboardLayout
      title="My App"
      breadcrumbs={[{ label: "Dashboard" }]}
      sidebarProps={{
        navItems: [{ id: "home", label: "Home", href: "/", icon: null }],
        quickActions: [],
        // Host-owned accessible names and headings: required, no default.
        sidebarAriaLabel: "Sidebar",
        mainNavAriaLabel: "Main navigation",
        quickActionsHeading: "Quick actions",
        recentHeading: "Recent",
        collapseSidebarAriaLabel: "Collapse sidebar",
        expandSidebarAriaLabel: "Expand sidebar",
      }}
      mobileSidebarTitle="Menu"
      headerAriaLabel="Page header"
      openNavigationAriaLabel="Open navigation"
      breadcrumbAriaLabel="Breadcrumb"
      mobileSidebarCloseAriaLabel="Close navigation"
      renderLink={(href, children) => <Link href={href}>{children}</Link>}
    >
      <p>Hello from mosaic-blocks.</p>
    </MosaicDashboardLayout>
  );
}
```

---

## 5. Configuration

### Tailwind v4 — `@source` directive (REQUIRED)

mosaic-blocks ships compiled JS that references Tailwind utility classes. Your Tailwind build must scan the package's `dist/` or classes will be purged:

```css
/* app/globals.css */
@import "tailwindcss";

/* Scan mosaic-blocks dist for utility classes */
@source "../node_modules/@vantageos/mosaic-blocks/dist";

/* Import OKLCH semantic token variables */
@import "@vantageos/mosaic-blocks/styles.css";
```

### Tailwind v3 — `content` path

```js
// tailwind.config.js
module.exports = {
  content: [
    "./src/**/*.{tsx,ts}",
    "./node_modules/@vantageos/mosaic-blocks/dist/**/*.{js,cjs}",
  ],
};
```

### Provider wrap

Wrap your application root with `MosaicDeviceProvider` for the full adaptive system:

```tsx
import { MosaicDeviceProvider } from "@vantageos/mosaic-blocks";

// Wrap once at app root — all adaptive components require this ancestor
export function Providers({ children }: { children: React.ReactNode }) {
  return <MosaicDeviceProvider>{children}</MosaicDeviceProvider>;
}
```

For OKLCH design tokens, pair with `@vantageos/mosaic-tokens` — see [Section 10 — Theming](#10-theming).

---

## 6. Component Catalogue Summary

202 exported `Mosaic*` components across 9 sections (335 total named exports including hooks, variant helpers, and unprefixed aliases such as `Tooltip`/`Accordion`). This count is enforced by `src/__tests__/readme-matches-exports.test.ts` — it fails CI if this README drifts from the package's component entries (`src/index.ts`, plus `src/grid.ts` for the AG Grid components and `src/registre.ts` for the registry-screen blocks) again. Full reference: [docs/components-catalog.md](docs/components-catalog.md).

> There is **no "Debate" section**. No `Mosaic*` debate component (room/timer/participant) is exported by this package — despite the "absorbed from anydebate" origin story below, the debate UI was never ported. If you need debate-room UI, it does not exist here yet.

| Section | Top components | Count |
|---|---|---|
| Layout & navigation | `MosaicDashboardLayout`, `MosaicAppSidebar`, `MosaicDashboardHeader` | 9 |
| Device / Adaptive | `MosaicDeviceProvider`, `MosaicAdaptiveGrid`, `MosaicAdaptiveModal`, `MosaicAdaptiveNavigation` | 4 |
| Auth / Multi-tenant | `MosaicMultiTenantProvider`, `MosaicSignInLayout`, `MosaicOrgPanel`, `MosaicClerkWebhookHandler` | 14 |
| Agents & messaging | `MosaicAgentComposer`, `MosaicAgentCard`, `MosaicAgentList`, `MosaicMessageList`, `MosaicMarketplaceList` | 28 |
| Data display | `MosaicDataTable`, `MosaicKanbanBoard`, `MosaicStepPipeline`, `MosaicActivityFeed`, `MosaicDocumentUpload`, `MosaicUrlScraper`, `MosaicMarkdown`, `MosaicApprovalPrompt` | 10 |
| Forms & inputs | `MosaicInput`, `MosaicSelect`, `MosaicField`, `MosaicCombobox`, `MosaicFilterBar`, `MosaicSignaturePad` | 17 |
| Primitives (incl. base-ui atoms) | `MosaicButton`, `MosaicBadge`, `MosaicCard`, `MosaicTabs`, `MosaicTooltip`, `MosaicAccordion` | 30 |
| Landing & utility blocks | `MosaicHeroSplit`, `MosaicStatsGrid`, `MosaicPricingCard`, `MosaicCounter`, `MosaicThemeToggle` | 13 |
| Theming | `MosaicThemeProvider` | 1 |

All exports: `import { ComponentName } from "@vantageos/mosaic-blocks"`, except the AG Grid components and the registry-screen blocks, which come from their own entries (below) so the root never needs their peers.

**`MosaicStepPipeline`** — horizontally, each label is centred under its circle, the first and the last included. **`MosaicSignaturePad`** — pass the PNG kept from `onChange` as `initialDataUrl` and a pad that is mounted again draws it.

**AG Grid entry** — `@vantageos/mosaic-blocks/grid`: `GrilleRegistre` (AG Grid Community grid, every column sortable/filterable/resizable, stable row id), its theme helpers `registreGridTheme`, `fitGridWidthStrategy` and `refitColumns`, and `MosaicDocumentTable` (rendered through `GrilleRegistre`). The root entry never imports an AG Grid package, so a host that renders none of these installs neither `ag-grid-community` nor `ag-grid-react` (both optional peers). A host that renders one installs both and imports from the subpath:

```tsx
import { GrilleRegistre, MosaicDocumentTable } from "@vantageos/mosaic-blocks/grid";
```

**Registry-screen entry** — `@vantageos/mosaic-blocks/registre`: `RegistreEcran` (fullscreen section + toolbar: global search, column chooser, fullscreen toggle), `PanneauRegistreShell` (resizable HeroUI drawer with ArrowUp/ArrowDown row navigation) and `RegistreLigneDetail` (declaration-driven per-field detail and edit), plus `ChoixColonnes`, `estVisible` and the `ColonneRegistre` declaration types; the grid they frame is `GrilleRegistre` from the AG Grid entry. Columns, row shape, labels and formatters are props. They need the optional peers `@heroui/react` (with its styles) and `lucide-react`; the root entry never imports either.

```tsx
import { RegistreEcran, PanneauRegistreShell } from "@vantageos/mosaic-blocks/registre";
```

---

## Agent tool roles (admin blocks)

`MosaicAgentRoleEditor` (list, create, edit, delete) and `MosaicAgentRolePicker` (exactly one role per agent) are UI only. Roles, domains and tools are your data, every string is a required `labels` entry, and you wire the callbacks to your own backend.

- `onCreate` / `onUpdate` / `onDelete` return a promise. A rejection is shown through `describeRefusal(error)` and the draft is kept.
- Pass `loadRefusal` when reading the roles failed: it replaces the list, so a refusal never looks like an organisation without roles.
- A stored domain or tool that is missing from `domains` / `tools` is marked, saved as it was, and removable by the user.

```tsx
import {
  MosaicAgentRoleEditor,
  type MosaicAgentRoleEditorProps,
  MosaicAgentRolePicker,
  type MosaicAgentRolePickerProps,
} from "@vantageos/mosaic-blocks";

export function RolesAdmin(props: MosaicAgentRoleEditorProps) {
  return <MosaicAgentRoleEditor {...props} />;
}

export function AgentRoleField(props: MosaicAgentRolePickerProps) {
  return <MosaicAgentRolePicker {...props} name="roleId" required />;
}
```

## ui-sdk behaviours (reorder, selection, windowing)

Some interactions are built on [`@ui-sdk/core`](https://www.npmjs.com/package/@ui-sdk/core) behaviours (`createReorder`, `createRovingFocus`, `createSelection`, `createVirtualizer`) through `@ui-sdk/react`. Both are regular `dependencies`, **pinned exact** — no `^`, no `~` — because ui-sdk is a pre-1.0 beta whose API can change between releases. Read the pinned version with `node -p "require('@vantageos/mosaic-blocks/package.json').dependencies['@ui-sdk/core']"`; a bump ships as its own change.

- **`MosaicReorderableList`** — pointer drag and keyboard reorder (Space/Enter pick up and drop, arrows/Home/End move, Escape cancels), one Tab stop, `onReorder(orderedIds)` once per drop. All text comes from your `labels` (bilingual by design — pass FR or EN). Long lists: `virtualize={{ threshold, rowHeight, viewportHeight }}` renders only the rows in view once the list is longer than `threshold`. Keyboard typeahead is opt-in: pass `getTypeaheadLabel={(item) => item.label}` and typing moves focus to the next row whose label starts with the typed text, rows out of view included.
- **`GrilleRegistre` selection** (`@vantageos/mosaic-blocks/grid`) — pass `selectedIds` and/or `onSelectionChanged` to turn on row selection: click = one row, Ctrl/Cmd-click = add/remove, Shift-click = range, Ctrl/Cmd+A = all. Without those props the grid selects nothing, as before.
- **Styles** — `styles.css` pulls in only `@ui-sdk/core/layer.css`. Import `@ui-sdk/core/layer.css` first in your global stylesheet if you want its layer declared before Tailwind's. `@ui-sdk/core/web.css` is not used here (it restyles links and the colour scheme globally).

```tsx
import {
  MosaicReorderableList,
  type ReorderableItem,
  type ReorderableListLabels,
} from "@vantageos/mosaic-blocks";

const labels: ReorderableListLabels = {
  list: "Tasks",
  listRoleDescription: "sortable list",
  itemRoleDescription: "sortable item",
  instructions: "Press Space to pick up, arrows to move, Space to drop, Escape to cancel.",
  message: (m) => `${m.label}: position ${m.position} of ${m.total}`,
};

export function TaskOrder({ tasks, save }: { tasks: ReorderableItem[]; save: (ids: string[]) => void }) {
  return (
    <MosaicReorderableList
      items={tasks}                      // { id, label }[]
      onReorder={(ids) => save(ids)}
      labels={labels}
      virtualize={{ threshold: 200, rowHeight: 40, viewportHeight: 480 }}
    />
  );
}
```

## 7. Auth Integration

mosaic-blocks includes production-ready Clerk auth components with multi-tenant support. Full guide: [docs/auth.md](docs/auth.md).

```tsx
// app/layout.tsx — Clerk + multi-tenant setup (the provider renders the ClerkProvider you inject)
import { ClerkProvider } from "@clerk/nextjs";
import { MosaicMultiTenantProvider } from "@vantageos/mosaic-blocks";

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <MosaicMultiTenantProvider
      clerkProvider={ClerkProvider} // docs-typecheck: expect-error TS2322 — the prop type rejects @clerk/nextjs 7 ClerkProvider (async, children required): component type defect to fix in src, task k17cy8hdkmahb7e26m0c5yb5dn8kryew
      publishableKey={process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY}
    >
      {children}
    </MosaicMultiTenantProvider>
  );
}
```

Key auth components:

- `MosaicSignInLayout` / `MosaicSignUpLayout` — styled Clerk auth flows
- `MosaicOrgSwitcher` — organization switcher with avatar, plan badge
- `MosaicOrgPanel` — full org management (members, roles, invitations)
- `MosaicClerkWebhookHandler` — Next.js route handler for Clerk webhook sync (requires `svix`)
- `useEffectiveWorkspaceId` — hook to read active workspace from context

RBAC is handled through Clerk's `has()` helper — see [docs/auth.md](docs/auth.md) for role guard patterns.

---

## 8. Mobile-First

Every component is built mobile-first. Full guide: [docs/mobile-first.md](docs/mobile-first.md).

### DeviceProvider + adaptive primitives

```tsx
import {
  MosaicDeviceProvider,
  MosaicAdaptiveGrid,
  MosaicCard,
} from "@vantageos/mosaic-blocks";

// useDevice() is read BELOW MosaicDeviceProvider (it throws without one);
// MosaicAdaptiveGrid reads it for you.
function MyPage({ items }: { items: { id: string; title: string }[] }) {
  return (
    <MosaicDeviceProvider>
      <MosaicAdaptiveGrid
        mobileColumns={1}
        tabletColumns={2}
        desktopColumns={3}
      >
        {items.map((item) => <MosaicCard key={item.id}>{item.title}</MosaicCard>)}
      </MosaicAdaptiveGrid>
    </MosaicDeviceProvider>
  );
}
```

Breakpoints follow Tailwind v4 defaults: `sm` 640px / `md` 768px / `lg` 1024px / `xl` 1280px.

Adaptive components: `MosaicAdaptiveGrid`, `MosaicAdaptiveModal`, `MosaicAdaptiveNavigation`, `MosaicAgentComposer`. All require `MosaicDeviceProvider` in their ancestor tree.

---

## 9. i18n

mosaic-blocks ships bilingual (FR+EN) out of the box via `@vantageos/mosaic-i18n`.

```bash
pnpm add @vantageos/mosaic-i18n react-i18next i18next
```

```tsx
// docs-typecheck: skip — imports @vantageos/mosaic-i18n, a separate package this repository does not depend on
import { initMosaicI18n } from "@vantageos/mosaic-i18n";

// Initialize once at app root
initMosaicI18n({ defaultLanguage: "fr" }); // or "en"
```

Override individual strings:

```tsx
// docs-typecheck: skip — imports @vantageos/mosaic-i18n, a separate package this repository does not depend on
import { mergeMosaicTranslations } from "@vantageos/mosaic-i18n";

mergeMosaicTranslations("fr", {
  "mosaic.button.confirm": "Valider",
  "mosaic.agentComposer.launch": "Lancer l'agent",
});
```

Locale files (JSON): `@vantageos/mosaic-i18n/locales/en.json` and `@vantageos/mosaic-i18n/locales/fr.json`.

### Which props carry text — `MOSAIC_TEXT_PROPS`

Every user-facing word is a prop the host supplies. `MOSAIC_TEXT_PROPS` (root entry, with its type `MosaicTextProp`) is the sorted, readonly list of those prop names (`title`, `emptyMessage`, `aria-label`, `placeholder`, the `*Label` and `*AriaLabel` props, ...). A host's no-literal-strings guard reads it instead of typing its own list. It is derived from the components' prop types and a test (`src/__tests__/text-props.test.ts`) fails when a text prop is added without being listed, or an entry is declared by no component.

---

## 10. Theming

mosaic-blocks uses OKLCH semantic CSS variables provided by `@vantageos/mosaic-tokens`.

```bash
pnpm add @vantageos/mosaic-tokens
```

```css
/* app/globals.css */
@import "@vantageos/mosaic-tokens/css"; /* declares --mosaic-color-*, --mosaic-space-*, etc. */
@import "@vantageos/mosaic-blocks/styles.css"; /* maps tokens to Tailwind utility classes */
```

### Dark mode

```css
/* Automatic via Tailwind v4 dark: prefix — tokens handle the rest */
@import "tailwindcss";
@import "@vantageos/mosaic-tokens/css";
@import "@vantageos/mosaic-blocks/styles.css";
```

Components use semantic tokens (`--mosaic-color-neutral-50`, `--mosaic-color-danger-500`, etc.) — swap the token set at `:root` to rebrand entirely. 58 tokens across colors, spacing, typography, shadows, radii, and motion.

---

## 11. TypeScript

mosaic-blocks is written in strict TypeScript. All props are fully typed with no `any`.

```bash
# tsconfig.json requirement
{
  "compilerOptions": {
    "strict": true,
    "moduleResolution": "bundler"   // or "node16"
  }
}
```

Named exports only — tree-shakeable. Types are co-located with each component in `dist/index.d.ts`.

---

## 12. Examples

### Basic — Dashboard layout with sidebar

```tsx
import {
  MosaicDashboardLayout,
  MosaicDeviceProvider,
  MosaicActivityFeed,
} from "@vantageos/mosaic-blocks";
import Link from "next/link";

export default function DashboardPage() {
  return (
    <MosaicDeviceProvider>
      <MosaicDashboardLayout
        title="Analytics"
        breadcrumbs={[{ label: "Dashboard" }]}
        sidebarProps={{
          navItems: [
            { id: "overview", label: "Overview", href: "/", icon: null },
            { id: "agents", label: "Agents", href: "/agents", icon: null },
          ],
          quickActions: [],
          // Host-owned accessible names and headings: required, no default.
          sidebarAriaLabel: "Sidebar",
          mainNavAriaLabel: "Main navigation",
          quickActionsHeading: "Quick actions",
          recentHeading: "Recent",
          collapseSidebarAriaLabel: "Collapse sidebar",
          expandSidebarAriaLabel: "Expand sidebar",
        }}
        mobileSidebarTitle="Menu"
        headerAriaLabel="Page header"
        openNavigationAriaLabel="Open navigation"
        breadcrumbAriaLabel="Breadcrumb"
        mobileSidebarCloseAriaLabel="Close navigation"
        renderLink={(href, children) => <Link href={href}>{children}</Link>}
      >
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <MosaicActivityFeed
            activities={[]}
            heading="Recent activity"
            viewAllLabel="View all"
            emptyMessage="No activity yet"
            formatMessageCount={(count) => `${count} messages`}
          />
        </div>
      </MosaicDashboardLayout>
    </MosaicDeviceProvider>
  );
}
```

### Mobile-first — Adaptive grid with device detection

```tsx
import {
  MosaicDeviceProvider,
  MosaicAdaptiveGrid,
  MosaicAgentCard,
  useDevice,
  type MosaicAgentData,
} from "@vantageos/mosaic-blocks";

function AgentsList({ agents }: { agents: MosaicAgentData[] }) {
  const { isMobile } = useDevice();

  return (
    <MosaicAdaptiveGrid
      mobileColumns={1}
      tabletColumns={2}
      desktopColumns={3}
      gap={isMobile ? "gap-2" : "gap-4"} // a Tailwind gap class
    >
      {agents.map((agent) => (
        <MosaicAgentCard
          key={agent.id}
          agent={agent}
          // Host-owned strings: required, no default.
          activeBadgeLabel="Active"
          agentActionsAriaLabel="Agent actions"
          deactivateLabel="Deactivate"
          activateLabel="Activate"
          editLabel="Edit"
          deleteLabel="Delete"
          pauseLabel="Pause"
          startLabel="Start"
          createdLabel={(date) => `Created ${date}`}
        />
      ))}
    </MosaicAdaptiveGrid>
  );
}

export default function AgentsPage({ agents }: { agents: MosaicAgentData[] }) {
  return (
    <MosaicDeviceProvider>
      <AgentsList agents={agents} />
    </MosaicDeviceProvider>
  );
}
```

### Auth — Multi-tenant sign-in with Clerk

```tsx
// app/auth-layout.tsx
import { ClerkProvider } from "@clerk/nextjs";
import { MosaicMultiTenantProvider } from "@vantageos/mosaic-blocks";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <MosaicMultiTenantProvider
      clerkProvider={ClerkProvider} // docs-typecheck: expect-error TS2322 — the prop type rejects @clerk/nextjs 7 ClerkProvider (async, children required): component type defect to fix in src, task k17cy8hdkmahb7e26m0c5yb5dn8kryew
    >
      {children}
    </MosaicMultiTenantProvider>
  );
}
```

```tsx
// app/sign-in/page.tsx
// clerkSignIn is injected by the caller so mosaic-blocks never bundles Clerk directly.
import { SignIn } from "@clerk/nextjs";
import { MosaicSignInLayout } from "@vantageos/mosaic-blocks";

export default function SignInPage() {
  return (
    <div className="min-h-screen flex items-center justify-center">
      <MosaicSignInLayout
        clerkSignIn={SignIn} // docs-typecheck: expect-error TS2322 — the prop type rejects @clerk/nextjs 7 SignIn (path is only allowed with routing="path"): component type defect to fix in src, task k17cy8hdkmahb7e26m0c5yb5dn8kryew
        path="/sign-in"
        routing="path"
        afterSignInUrl="/dashboard"
      />
    </div>
  );
}
```

---

## 13. Browser Support

| Browser | Min version |
|---|---|
| Chrome / Edge | 111+ (OKLCH support) |
| Firefox | 113+ |
| Safari | 15.4+ |
| Mobile Safari | iOS 15.4+ |
| Mobile Chrome | Android 111+ |

OKLCH color space requires modern browsers. IE is not supported. For older browser support, provide fallback CSS variables.

---

## 14. Versioning & Changelog

This package follows [Semantic Versioning](https://semver.org/). While in alpha (`0.x.y`), minor versions may contain breaking changes.

| Version | Status | Notes |
|---|---|---|
| `0.5.17-alpha` | Current | 202 exported `Mosaic*` components — adds `MosaicResizableSplitPane` (presentational resizable two-pane content layout: drag or arrow-key resize, host-controlled width and collapsed state; forms a pair with `MosaicPdfViewer` for side-by-side document preview + edit panel) — superseded row below kept for history |
| `0.5.16-alpha` | Historical | 136 exported `Mosaic*` components — adds `MosaicPdfViewer` (presentational inline PDF preview via the browser's native PDF renderer: host-controlled page navigation + zoom, local loading/error status, no PDF library, no network call by the component itself) — superseded by the Current row above |
| `0.5.15-alpha` | Historical | 135 exported `Mosaic*` components — adds `MosaicToast` + `MosaicToastProvider` (presentational ephemeral notification: 4 variants, optional `durationMs` auto-dismiss, host-controlled action node; provider positions the stack top-right/top-center/bottom-right/bottom-center) — superseded by the Current row above |
| `0.5.14-alpha` | Historical | 133 exported `Mosaic*` components — no new component: adds `scripts/docs-counts.mjs`, a generator that derives every README.md / docs/components-catalog.md component/export count from `src/index.ts` (`pnpm docs:counts` writes, `pnpm docs:counts --check` verifies without writing, wired into CI's Gates job) — closes the class of defect where a count goes stale only AFTER two branches compose, invisible to any per-branch CI run — superseded by the Current row above |
| `0.5.13-alpha` | Historical | 133 exported `Mosaic*` components — adds `MosaicAgentChat` (presentational session harness: send a turn, resume a session, forward approval responses to the agent runtime) — superseded by the Current row above |
| `0.5.12-alpha` | Historical | 132 exported `Mosaic*` components — adds `MosaicApiKeyPanel` (presentational BYOK panel: idle/validating/valid/invalid, no storage, no network) — superseded by the Current row above |
| `0.5.11-alpha` | Historical | 131 exported `Mosaic*` components — guard fix only, no new component: `readme-matches-exports.test.ts` now exempts Historical rows by their Status column (structural), not by wording — superseded by the Current row above |
| `0.5.10-alpha` | Historical | 131 exported `Mosaic*` components, adds `MosaicToolToggleList` (per-tool switch + approval-level selector) — superseded by the Current row above |
| `0.5.9-alpha` | Historical | 130 exported `Mosaic*` components — adds `MosaicApprovalPrompt` (tool-call approve/deny) — superseded by the Current row above |
| `0.5.8-alpha` | Historical | 129 exported `Mosaic*` components — adds `MosaicChatMessage` (chat message: role + text/reasoning/tool-call parts) — superseded by the Current row above |
| `0.5.7-alpha` | Historical | 128 exported `Mosaic*` components, adds `MosaicChatThread` (presentational auto-scrolling chat thread), `MosaicChatComposer` (chat input + send/stop button), and `MosaicMarkdown` (dependency-free markdown renderer), Clerk auth, mobile-first, Storybook 10, 30 stories — superseded by the Current row above |
| `0.5.6-alpha` | Historical | 127 exported `Mosaic*` components, adds `MosaicChatThread` (presentational auto-scrolling chat thread) and `MosaicChatComposer` (chat input + send/stop button), Clerk auth, mobile-first, Storybook 10, 30 stories — superseded by the Current row above |
| `0.5.1-alpha` | Historical | 126 exported `Mosaic*` components, adds `MosaicChatThread` (presentational auto-scrolling chat thread) — superseded by the Current row above |
| `0.4.8-alpha` | Historical | 125 exported `Mosaic*` components, Clerk auth, mobile-first, Storybook 10, 30 stories — superseded by the Current row above |
| `0.4.7-alpha` | Historical | 124 exported `Mosaic*` components — superseded by the Current row above |
| `0.2.0-alpha` | Historical | anydebate absorb (partial) — counts quoted for this release are historical and superseded by the Current row above; see [CHANGELOG.md](CHANGELOG.md) |
| `0.1.0-alpha.1` | Historical | Initial alpha publish |

Full release history: [CHANGELOG.md](CHANGELOG.md)

Pre-stable: we will follow `0.x.y-alpha` until API surface stabilizes. Subscribe to GitHub releases for breaking change notices.

---

## 15. Contributing

See [docs/CONTRIBUTING.md](docs/CONTRIBUTING.md) for the full workflow.

Quick summary:

1. Fork and clone the repo
2. `pnpm install` at repo root
3. `pnpm build` — compiles the package
4. `pnpm test` — runs vitest suite (557+ tests; exact count grows with every PR, run `pnpm test` for the live count)
5. `pnpm lint` — biome check
6. `pnpm storybook` — component sandbox at localhost:6006
7. Run `pnpm gate:local` (it runs every step of `.github/workflows/ci.yml` locally and prints an `N run / M total` summary), then open a PR with that summary line in the body

GitHub Actions is off on this repository: a PR is gated by the author's `pnpm gate:local` run plus the reviewer's fresh-clone rerun (see [docs/CONTRIBUTING.md](docs/CONTRIBUTING.md#delivering-a-pr-with-actions-off)), never by a CI status. See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for system design and [docs/adr/](docs/adr/) for architecture decisions.

---

## 16. License

`@vantageos/mosaic-blocks` is licensed under the **Functional Source License, Version 1.1, Apache 2.0 Future License** (`FSL-1.1-Apache-2.0`).

- Free for non-production use, research, and evaluation
- Commercial use requires a valid VantageOS license
- Converts to Apache 2.0 after 2 years from each release

Full license: [LICENSE](LICENSE)

---

## 17. Credits

**Origin**: these components were extracted from **anydebate**, a production multi-tenant debate SaaS. The absorb mission (gamma/anydebate-absorb) ported the shell, auth, mobile-first system, and all wave-1 + wave-2 components into this library under FSL.

**Upstream dependencies**:

- [`@base-ui/react`](https://base-ui.com/) — headless primitives foundation (ADR: [docs/adr/0001-base-ui-vs-radix.md](docs/adr/0001-base-ui-vs-radix.md))
- [`@clerk/nextjs`](https://clerk.com/) — authentication and organization management
- [Convex](https://convex.dev/) — real-time backend (binding patterns in [docs/auth.md](docs/auth.md))
- [Tailwind CSS](https://tailwindcss.com/) — utility-first CSS v4
- [VantageOS](https://vantageos.com/) — parent design system (mosaic-tokens, mosaic-i18n)

**Design system packages**:

- [`@vantageos/mosaic-tokens`](https://www.npmjs.com/package/@vantageos/mosaic-tokens) — OKLCH design tokens (colors, spacing, typography, motion)
- [`@vantageos/mosaic-i18n`](https://www.npmjs.com/package/@vantageos/mosaic-i18n) — FR+EN locale resources

---

*Orchestrator: Gamma — VantageOS Team | 2026-06-27*
