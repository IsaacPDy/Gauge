# Limit Gauge design system: phone support

Phone support is built into the system's tokens and primitives, not applied page by page.
Below `md` (768px) controls get thumb-sized targets and navigation moves to a bottom tab bar.
From `md` up, the original compact desktop density and side nav are unchanged.

## Tokens (`src/app/globals.css`)

| Token / utility | Value | Use |
|---|---|---|
| `--touch` / `min-h-touch` | 2.75rem (44px) | Minimum hit area for any tappable row or control on phones (Apple HIG, WCAG 2.5.5) |
| `--tabbar-h` | 3.5rem | Bottom tab bar height |
| `pb-tabbar` | `--tabbar-h` + safe-area + 1.5rem | Content bottom padding so nothing hides under the tab bar. Reset on desktop with `md:pb-6` |
| `pb-safe` | `env(safe-area-inset-bottom)` | Fixed bottom chrome clears the iOS home indicator |
| `animate-sheet-in`, `animate-scrim-in` | 180ms | Sheet entrance. Disabled under `prefers-reduced-motion` |

All of these are Tailwind `@utility` rules (utilities layer), so responsive variants such as `md:pb-6` override them.
Do not add unlayered overrides, which beat Tailwind utilities and break `md:` variants.

## Primitives (`src/components/ui.tsx`)

| Primitive | Phone | Desktop (`md+`) | Notes |
|---|---|---|---|
| `Button` / `LinkButton` `size="md"` | h-11, 14px | h-9 | default |
| `Button` / `LinkButton` `size="sm"` | h-10, 12px | h-7 | inline actions |
| `Input` / `Select` `size="md"` | h-11, **16px** | h-9, 14px | 16px prevents iOS zoom-on-focus |
| `Input` / `Select` `size="sm"` | h-10, **16px** | h-8, 12px | inline filters, table cells |
| `Textarea` | 16px | 14px | |
| `iconButtonClass` | 44px square | 32px square | header toggles, inbox, sign out |
| `fieldClass(size)` | | | for raw `<select>`/`<input>` where the components do not fit |

Use the `size` prop. Do **not** hand-write `h-7`/`h-8`/`text-xs` on fields. They defeat the phone sizing.

## Patterns

### Bottom tab bar (`MobileTabBar`, `src/components/nav.tsx`)
- Phone only (`md:hidden`), fixed, `z-50`. Five destinations: Home, Apps, Providers, Usage, Alerts (with open-alert badge) plus **More**.
- **More** opens a `BottomSheet` with the less-used destinations (Simulator, Settings), the workspace and email, and **Sign out**.
- Active tab: accent colour plus a soft pill behind the icon, and `aria-current="page"`. **More** shows active when a destination inside it is current.
- Adding a destination: put it in `ITEMS`. It appears in the side nav automatically. Decide whether it belongs in `TABS` (max 5 including Alerts) or `MORE`.

### Bottom sheet (`BottomSheet`, `src/components/sheet.tsx`)
- Modal: scrim, Escape and scrim-tap close, body scroll locked, `role="dialog"` with `aria-modal`, labelled by `title`.
- Sits at `z-40`, below the tab bar (`z-50`), with `pb-tabbar` padding so its last row is never covered.
- Use it for short secondary menus and forms on phones. For long flows, navigate to a page.

### Page shell (`src/app/(app)/layout.tsx`)
- Phone header is sticky (logo, currency, theme, inbox). Side nav is `hidden md:block`.
- `<main>` uses `pb-tabbar md:pb-6`.
- `viewportFit: "cover"` in the root viewport lets safe-area insets apply.

## Accessibility
- Targets are at least 44px on phones. Tab bar items are 56px tall.
- Tab bar is a labelled `nav`. Sheet traps scroll, closes on Escape, and the trigger exposes `aria-expanded` and `aria-haspopup`.
- Motion respects `prefers-reduced-motion`.

## Checklist for new screens
1. No horizontal page scroll at 375px (wide tables go in `overflow-x-auto`).
2. Fields use `Input`/`Select`/`Textarea` (or `fieldClass`), never ad-hoc heights or sub-16px text.
3. Tappable rows and controls are at least `min-h-touch` on phones.
4. Content bottom padding comes from `<main>`. Don't add fixed bottom UI without `pb-safe`.
