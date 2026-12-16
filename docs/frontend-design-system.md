# Finora frontend design system

## Architecture

```text
frontend/src/
  components/
    common/       Logo and theme controls
    finance/      Financial presentation components
    layout/       Page containers and section headings
    ui/           Buttons, forms, cards, dialog and feedback
  contexts/       Theme provider and context definition
  hooks/          Reusable React hooks
  pages/          Design system, health and 404 pages
  services/       Existing backend API client
  utils/          Class merging and currency formatting
  App.tsx         Route definitions
  main.tsx        Application providers
  index.css       Tailwind import, tokens and global styles
```

Folders are added only when they contain working code. Future product pages should compose these primitives rather than copying their styles.

## Tailwind CSS v4

The project uses `@tailwindcss/vite` in `vite.config.ts` and `@import "tailwindcss"` in `index.css`. This is Tailwind v4's CSS-first setup; there is intentionally no legacy `tailwind.config.js` or v3 directive setup.

The `@theme inline` block maps Tailwind utilities such as `bg-primary` and `text-muted` to semantic CSS variables. Components use meanings rather than fixed color values, so the same class works in both themes.

## Theme management

`ThemeProvider` supports light, dark and system preference. It stores only the string `light`, `dark`, or `system` under `finora-theme`. It never stores tokens or financial information. A small script in `index.html` applies the saved theme before React loads, preventing a light-theme flash. The provider follows operating-system changes while system mode is selected and handles unavailable localStorage by falling back to the current session.

Use the hook inside the provider:

```tsx
const { theme, resolvedTheme, setTheme } = useTheme()
setTheme('dark')
```

React Context shares one theme value with any nested component without passing it through every intermediate component. A custom hook gives callers a typed, clear API and reports a useful error if used outside the provider.

## Visual foundations

The palette uses emerald for primary actions, indigo for accents, green for income, red for expense, and amber for warnings. Light and dark colors are defined separately as semantic variables. Financial values use tabular numerals. The font stack prioritizes Inter-compatible system fonts and includes a Bengali fallback.

Spacing is mobile-first, cards use a restrained one-rem radius, and shadows remain subtle. Motion generally stays between 150 and 300 milliseconds and the global reduced-motion rule removes nonessential animation when requested by the operating system.

## Reusable components

- `Button`: five variants, three sizes, loading, disabled and icons.
- `Input`: labels, validation, helper text, icons and password visibility.
- `Select`, `Textarea`, `Checkbox`, and `Switch`: typed accessible form controls.
- `Badge`, `Card`, `Dialog`, `Avatar`, `Tooltip`, `Spinner`, and `Skeleton`.
- `EmptyState`, `ErrorState`, `Divider`, `PageContainer`, and `SectionHeader`.
- `Logo` and `ThemeToggle`.
- `BalanceCard`, `IncomeExpenseCard`, `WalletCard`, `TransactionItem`, `CategoryIcon`, `BudgetProgress`, and `CurrencyDisplay`.

Props are the inputs passed from a parent React component to a child. They let one component render different content without changing its implementation:

```tsx
<Button variant="outline" size="sm">Cancel</Button>
<CurrencyDisplay value="49680.00" currency="BDT" />
<BudgetProgress label="Dining" spent={7200} limit={8000} />
```

Financial components accept already-decided values. They format and present data but do not contain business calculations.

## Currency formatting

`formatCurrency` uses `Intl.NumberFormat`, defaults to the `en-BD` locale and BDT, supports strings or numbers, and returns an em dash for invalid values. API money should remain decimal strings until a deliberate display conversion is made; future financial calculations belong in domain services, not UI components.

## Routing

- `/` and `/design-system` render the interactive design-system preview.
- `/health` preserves the real backend health request, cancellation, retry, loading, success and error states.
- Unrecognized paths render the accessible 404 page.

Authentication route guards are intentionally deferred. Future pages can be added to `App.tsx` or moved into a dedicated route module once route complexity justifies it.

## Accessibility

Use semantic elements, visible labels and meaningful button names. Do not communicate income, expense or errors with color alone. Dialog focus is trapped while open, Escape closes it, body scrolling is locked, and focus returns to the opening control. Interactive controls have visible focus rings and touch-friendly heights. New components should target WCAG 2.2 AA contrast and keyboard operation.

## Responsive design

Start with the 320-pixel layout, then enhance with `sm`, `md`, `lg`, and `xl` utilities. Avoid fixed content widths, allow financial labels to wrap, use `min-w-0` around truncating flex children, and test at 320, 375, 390, 430, 768, 1024, 1366, 1440 and 1920 pixels.

## Animation guidelines

Animation should explain change or acknowledge interaction. Prefer opacity and small transforms. Do not continuously animate decorative content. Motion components and Tailwind transitions must remain usable when `prefers-reduced-motion` is enabled.

## Building future pages

1. Wrap page content in `PageContainer`.
2. Use semantic tokens instead of hardcoded colors.
3. Compose existing UI controls before creating new variants.
4. Keep server access in `services` and state orchestration in hooks or page-level components.
5. Keep financial calculations outside presentation components.
6. Include loading, empty, error, keyboard and narrow-screen states from the beginning.
