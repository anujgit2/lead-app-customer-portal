# Customer Portal Design

How the Loantris Customer Portal (`lead-app-customer-portal`) looks and is built. It covers everything behind sign-in: auth, My Profile, applications, leads, documents, invitations and legal pages. The public landing page (`src/features/landing/`) is marketing and keeps its own look.

This document describes the intended design system and where the code currently follows it. The implementation rules live in `.claude/skills/customer-portal-ui/SKILL.md`. Read that before restyling any screen.

---

## 1. Principles

1. **Compact, banking-grade.** Light, dense and calm. Users are filling long forms and checking money, so the layout favours scanning over decoration.
2. **One design system, two portals.** The customer portal uses the same component classes and `--ap-*` tokens as the Partner Portal (`lead-app-agent-portal`). A form or status pill must look identical in both.
3. **Tokens, not values.** Colours, radii and shadows come from CSS variables. Components never hard-code hex or `rgba()`.
4. **Quiet motion.** Hover and focus change colour only. No lift, no press scale, no glow. Decorative animation belongs to the landing page.
5. **Every state is designed.** Loading, error and empty states exist for every list and form, not just the happy path.
6. **Don't break the tests.** `data-testid`, `aria-label`s, button and link names, field `id`s, validation messages and API calls are part of the contract with `e2e/`. Restyle around them.

---

## 2. Foundations

### 2.1 Colour

Defined in `src/app/globals.css` as HSL triplets on `:root`, with a `.dark` override block.

| Role | Token | Light value (HSL) | Used for |
|---|---|---|---|
| Page background | `--background` | `200 18% 97%` | `body`, behind cards |
| Surface | `--card` / `--ap-surface` | `0 0% 100%` | cards, inputs, panels |
| Text | `--foreground` / `--ap-text` | `200 28% 10%` | headings, body |
| Secondary text | `--ap-text-2` | foreground at 80% | supporting copy |
| Muted text | `--muted-foreground` / `--ap-muted` | `200 12% 34%` | helper text, descriptions |
| Subtle fill | `--muted` / `--ap-subtle`, `--ap-hover` | `200 16% 94%` | hover and pressed backgrounds |
| Border | `--border` / `--ap-border` | `200 14% 88%` | card edges, dividers |
| Input edge | `--input` / `--ap-border-strong` | `205 9% 50%` | input and button edges on hover |
| Focus ring | `--ring` / `--ap-focus` | `187 75% 38%` | `:focus-visible` outline |
| Primary (CTA) | `--primary` / `--ap-primary` | `199 47% 35%` | primary buttons, links |
| Primary hover | `--ap-primary-hover` | `197 47% 28%` | primary hover |
| Primary soft | `--primary-soft` / `--ap-primary-soft` | `205 40% 94%` | soft buttons, brand tone |
| Destructive | `--destructive`, `--danger-soft`, `--danger-strong` | `0 72% 46%` | errors, delete actions |
| Success | `--success-soft`, `--success-strong` | `150 50% 94%` / `152 80% 20%` | approved, complete |
| Warning | `--warning-soft`, `--warning-strong` | `40 90% 93%` / `28 90% 24%` | pending input, attention |
| Info | `--info-soft`, `--info-strong` | `214 85% 95%` / `214 80% 30%` | in review, informational |
| Neutral | `--neutral-soft`, `--neutral-strong` | `200 14% 93%` / `200 14% 28%` | draft, inactive |

**Brand palette.** `--brand-deep`, `--brand-mid` and `--brand-glow` carry the Loantris teal-blue identity. They are used for the logo and the marketing surfaces, not for general UI.

**Dark mode.** The `.dark` class swaps every token. Components must use tokens so both modes work without extra code. Dark status colours are lighter (`--success-strong` becomes `150 60% 76%`, for example) so text stays legible on the dark soft fills.

**Money.** `.money-amount` renders amounts in the teal accent (`#087f8c` light, `#7be0d5` dark). Use it for loan and payment figures only.

### 2.2 Typography

| Use | Font | Size / weight |
|---|---|---|
| Body and UI | DM Sans (`--font-sans`) | 14px base, `line-height: 1.5`; forms and tables use 13px |
| Page title (`.head h1`) | Manrope (`--font-display`) via `font-display` | 20px / 600, `letter-spacing: -0.015em` |
| Page description (`.head p`) | DM Sans | 13px, `--ap-muted` |
| Buttons | DM Sans | 13px / 600 (`.btn.lg` 14px) |
| Labels | DM Sans | 13px |
| Status pill | DM Sans | 11px / 600 |
| Numbers | any | `.num` turns on tabular figures for amounts and counts |

Headings get `letter-spacing: -0.02em` from the base layer. Use the `h1` inside `.head`; do not size headings with `text-2xl` or `text-3xl` on app screens.

### 2.3 Spacing, radius and elevation

| Item | Value |
|---|---|
| Page padding | `p-6 sm:p-8` (`.portal-page`: `max-w-7xl`, `space-y-6`) |
| Card padding | `14px 16px` (`.card`) |
| Stack gaps | 12–16px between fields and sections |
| Control height | 36px (`h-9`) for buttons and inputs in the same row |
| Large control height | 40px (`h-10`), sign-in and sign-up only |
| Button / input radius | 7px (`--r-md` is 8px for shadcn surfaces; the `.btn` class uses 7px) |
| Card radius | 10px (`.card`) |
| Pill radius | 5px |
| Shadows | `--shadow-1` (cards, buttons), `--shadow-2` (menus), `--shadow-3` (dialogs, toasts) |

The app header is 60px tall (`AppLayout`, `h-[60px]`, with a bottom border).

### 2.4 Motion

- Allowed: colour and border transitions at `150ms ease-out` (`transition-colors duration-150`), the auth card settling in on load (`auth-card-in`, skipped under `prefers-reduced-motion`), and Radix open and close animations.
- Not allowed on app screens: `hover:-translate-*`, `active:scale-*`, `active:translate-*`, glow shadows on controls, and looping decorative animation.
- The `lp-*` keyframes (`lp-rise`, `lp-float`, `lp-drift`, and others) are for the landing page only.

### 2.5 Icons

`lucide-react` only, sized 14–17px (`.btn svg` is 16px). Icons next to visible text are `aria-hidden="true"`. Icon-only buttons need an `aria-label`. Never use emoji or text symbols as icons.

---

## 3. Components

### 3.1 Shared classes (`src/app/globals.css`, `@layer components`)

| Class | Purpose | Notes |
|---|---|---|
| `.portal-page` | Outer page wrapper | `max-w-7xl`, `space-y-6`, `p-6 sm:p-8` |
| `.head` | Page header | Title and description on the left, actions on the right; wraps on narrow screens |
| `.btn` | Secondary button | Resting border `hsl(var(--border) / 0.6)`; hover uses `--ap-hover` and a darker edge |
| `.btn.p` | Primary button | `--ap-primary`; hover `--ap-primary-hover` |
| `.btn.soft` | Soft inline action | `--ap-primary-soft` background, no border |
| `.btn.sm`, `.btn.lg`, `.btn.full` | Size and width modifiers | `sm` stays 36px; `lg` is 40px; `full` is 100% width |
| `.card` | White surface | 10px radius, `--ap-border`, `--ap-shadow-sm` |
| `.pill.ok \| warn \| bad \| info \| neu` | Status tag with a dot | One tone per status; see 4.1 |
| `.muted` | Helper text | `--ap-muted` |
| `.field` | Form field wrapper | Contains `label`, the control and `.err` |
| `.field .err` | Field error text | Linked with `aria-describedby` |
| `.ap-input` | Input with leading icon | Holds an `input` and optional `.ap-input-btn` (show or hide) |
| `.ap-check` | Checkbox with label | e.g. "Remember me" |
| `.ap-link-btn` | Quiet text button with icon | e.g. "Back to sign in" |
| `.ap-notice.info \| ok \| warn \| bad` | Inline notice box | Use the `Notice` component |
| `.tone-brand \| success \| warning \| danger \| info` | Tinted surface for panels and tiles | Soft background, strong text |
| `.num` | Tabular figures | For amounts, counts and dates in tables |

### 3.2 Application components

| Component | Path | Use |
|---|---|---|
| `Button` | `src/components/ui/button.tsx` | shadcn primitive with the same look as `.btn`. Variants: `default`, `destructive`, `outline`, `secondary`, `ghost`, `link`. Sizes: `sm`, `default` (36px), `lg` (40px), `xl`, `icon`. `loading` shows a spinner and disables the button |
| `Input` | `src/components/ui/input.tsx` | 36px. `startAdornment` and `endAdornment` for icons; `error` for the red edge |
| `Select`, `Textarea`, `Checkbox`, `Switch`, `RadioGroup`, `Label` | `src/components/ui/` | Radix-based. Use inside `.field` |
| `Card` family | `src/components/ui/card.tsx` | Shadcn wrapper; matches `.card` |
| `Badge` | `src/components/ui/badge.tsx` | Variants: `default`, `secondary`, `destructive`, `outline`, `success`, `warning`, `info`, `draft`, `brand`. Sizes `sm`, `default`, `xs` |
| `Tabs` | `src/components/ui/tabs.tsx` | Radix; used for form sections and profile tabs |
| `Dialog`, `DropdownMenu`, `Popover`, `Tooltip` | `src/components/ui/` | Radix overlays. Tooltips need `TooltipProvider` |
| `Progress`, `Separator`, `Avatar`, `Table`, `Alert` | `src/components/ui/` | Supporting primitives |
| `Notice` | `src/components/portal/Notice.tsx` | Inline message above a form: `tone` (`info`, `ok`, `warn`, `bad`), `title`, `testId`. `warn` and `bad` use `role="alert"` |
| `AuthHeading` | `src/components/portal/AuthHeading.tsx` | Title and description at the top of sign-in and sign-up forms |
| `FieldError` | `src/features/auth/AuthScreen.tsx` | Error text with icon and `id` for `aria-describedby` |
| `DynamicField` | `src/components/forms/DynamicField.tsx` | Form engine for loan applications and profile. Styling comes from `Input`, `Select` and `Textarea` |
| `AppLayout` | `src/layouts/AppLayout.tsx` | Sticky 60px header, mobile drawer, profile dropdown. Every signed-in page uses it |
| `EmptyState`, `ErrorState`, `TableSkeleton`, `SortableTableHead` | `src/components/` | Shared list states and table header |

### 3.3 Toasts

Sonner, mounted once in `src/app/providers.tsx`. Call `toast.success`, `toast.error` or `toast.info` from client components. Toasts are styled to the design system: popover surface, a 4px tone bar on the left, and `--shadow-3`. A toast is never the only feedback for a sign-in redirect or a blocked action. Use a `Notice` for that.

---

## 4. Patterns

### 4.1 Status

Every status maps to one tone through a single helper per feature. Do not map statuses inline in JSX.

| Tone | Pill | Typical statuses |
|---|---|---|
| `ok` | green | approved, completed, verified, submitted and accepted |
| `info` | blue | in review, processing, sent |
| `warn` | amber | action required, draft awaiting input, expiring |
| `bad` | red | rejected, failed, expired, overdue |
| `neu` | grey | draft, inactive, not started |

Status text is always shown with the pill. Colour is never the only signal.

### 4.2 Forms

```tsx
<div className="field">
  <label htmlFor="identifier">Email or mobile</label>
  <div className="ap-input"><Mail aria-hidden="true" /><input id="identifier" aria-invalid={!!err} /></div>
  {err && <span className="err">{err}</span>}
</div>
```

- Labels are always visible. Placeholders are examples, not labels.
- Errors sit under the field with `.err`, and the field gets `aria-invalid`. Page-level problems use `Notice tone="bad"`.
- Submit buttons are full width on mobile sign-in forms (`btn p full lg`, or `Button size="lg" className="h-10 w-full"`).
- One primary action per region. Everything else is `.btn`, `.btn.soft` or a link.
- Keep validation messages and `id`s unchanged when restyling. The e2e specs read them.

### 4.3 Lists and detail pages

```tsx
<div className="head">
  <div><h1>Applications</h1><p>One line on what this page is for.</p></div>
  <Link className="btn p" href="/applications/new/"><Plus aria-hidden="true" />New application</Link>
</div>
<div className="card">…</div>
```

Every list covers four states: **loading** (`TableSkeleton`), **error** (`ErrorState`), **empty** (`EmptyState`) and **no match** (filtered to nothing). Tables scroll inside their own container and never widen the page. The `.scroll` class named in the skill file is not defined in `globals.css`, so use an `overflow-x-auto` wrapper.

### 4.4 Sign-in and sign-up

Auth screens use a centred `.auth-card card` (`max-w-[420px]`, `p-6 sm:p-8`), 40px controls and a reason-for-signed-out `Notice` where relevant. The card settles in on load, unless the user prefers reduced motion.

### 4.5 Responsive behaviour

- Design at 390px first. Nothing causes horizontal page scroll.
- `.head` wraps, so actions drop below the title on narrow screens.
- Wide tables scroll inside their own container.
- The header uses a mobile drawer below 901px.

### 4.6 Accessibility

- Focus is always visible: `:focus-visible` gives a 2px `--ring` outline with a 2px offset.
- Text contrast meets WCAG AA on both light and dark surfaces. Use the strong text tokens on soft fills.
- `warn` and `bad` notices use `role="alert"`; other notices use `role="status"`.
- Icon-only buttons have `aria-label`. Inputs have a `label` or `aria-label`.
- Reduced motion is respected for every animation.

---

## 5. Where things live

```
src/app/globals.css               tokens, shared classes (.btn, .card, .head, .field, .pill ...), toasts
tailwind.config.ts                Tailwind colour, radius and shadow aliases over the CSS variables
src/components/ui/                shadcn/Radix primitives
src/components/portal/            Notice, AuthHeading
src/components/forms/             DynamicField (form engine)
src/layouts/AppLayout.tsx         signed-in shell
src/features/<area>/              screens; keep styling in classes, not inline
.claude/skills/customer-portal-ui/SKILL.md   the build rules and pre-finish checklist
e2e/                              Playwright specs that depend on data-testids and labels
```

---

## 6. Known gaps

The rules above are the target. These places do not yet follow them:

- **Hard-coded colours.** Several components use hex or arbitrary values, for example `LoginForm.tsx` (`#c5dae6`, a gradient background), `ApplicationDetailsDialog.tsx`, `CardStepper.tsx`, `shared.tsx`, `ProfileCreatePage.tsx`, `PanSearchDialog.tsx` and `popover.tsx`. `Logo.tsx` keeps brand colours on purpose. `.btn.p` and `.money-amount` also use literal values in `globals.css`. Move the rest to tokens when touched.
- **Large headings.** About 14 uses of `text-2xl` or `text-3xl` outside the landing page. Replace them with `.head h1` (20px).
- **Motion.** Rare `hover:-translate-*` or `active:scale-*` classes remain. Remove them on contact.
- **Stale rule.** `.cursor/rules/ui-components.mdc` says the nav is 14px tall. It is 60px (`h-[60px]`). Trust the code.
- **Two button sizes.** The shadcn `Button` default and `.btn` must stay at 36px. Do not add ad-hoc heights.

---

## 7. Checklist before merging a UI change

- [ ] No hex, `rgba()` or literal colours in changed TSX (brand logo excepted)
- [ ] No hover lift, press scale or glow on controls
- [ ] Buttons and inputs in the same row share one height (36px, or 40px on sign-in and sign-up)
- [ ] Loading, error and empty states present for any list or form
- [ ] Status shown as a `.pill` with a tone from the shared helper
- [ ] Icons are lucide with `aria-hidden`; icon-only buttons have `aria-label`
- [ ] Checked at 390px: nothing overflows the page
- [ ] `data-testid`s, labels, field `id`s and button names unchanged
- [ ] Both light and dark mode look right
- [ ] `npx tsc --noEmit`, `npm run lint` and `npm test` pass
