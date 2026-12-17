# Suraksha Design System & Operational Interface Contract

## Brand Identity
- **Name**: Suraksha (सुरक्षा)
- **Domain**: Unified Climate Disaster Response, Relief Coordination & Family Reunification OS
- **Reference Code**: PS EN2-05
- **Tone**: Calm, structured, accountable disaster command center tailored to the Indian context (Hindi & English).

## Palette Tokens (`:root` in `src/index.css`)
- **Canvas**: `#ffffff` (`--color-canvas`)
- **Surface Soft**: `#f6f7f5` (`--color-surface-soft`)
- **Surface Subtle**: `#eceeed` (`--color-surface-subtle`)
- **Olive Primary Brand**: `#2d3f18` (`--color-surface-olive`), hover `#233212`
- **Moss Tint**: `#eef3e8` (`--color-surface-moss-tint`), border `#c9d7ba`
- **Ink Dark**: `#141814` (`--color-ink`, `--color-surface-dark`)
- **Body Text**: `#3f453f` (`--color-body`), muted `#646a63` (`--color-muted`)
- **Hairline Border**: `#e4e6e2` (`--color-hairline`), strong `#c8ccc5`
- **Semantic Statuses**:
  - Verified / Safe: `#1d5e2c` on `#eef6f0` (`#c3dfc9` border)
  - Pending / Offline Draft: `#855200` on `#fdf6e7` (`#ebd4a4` border)
  - Critical / Minor Safeguard Alert: `#a32424` on `#fdf0f0` (`#ebc2c2` border)
  - Info / Hospital: `#1c4f82` on `#eef4fb` (`#c3d6ec` border)

## Typography
- **Display & Body**: `'Plus Jakarta Sans', 'Inter Variable', 'Noto Sans Devanagari', sans-serif`
- **Monospace (Case UIDs, phone numbers, codes)**: `ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace`
- **Tabular Numerals**: Always apply `tabular-nums` on counts, scores, durations, and emergency numbers.
- **Copy Rules**: Use hyphen `"-"` rather than em dashes; never wrap single words in italic inside display headings; use `...` only where concise or ellipsis `"…"` on loading labels.

## Layout, Elevation & Motion Rules
- **Container**: `.container-suraksha` max-width `1280px` centered with `16px / 24px / 40px` horizontal padding.
- **Overflow Safety**: `overflow-x: clip` on `html`, `body`, `#root`.
- **Single Elevation**: Cards use either a `1px` hairline border (`#e4e6e2`) OR soft elevation shadow, never stacked muddy borders + heavy shadows. Avoid nested cards inside cards where flat dividers suffice.
- **Motion (Emil Kowalski Ease)**:
  - `--ease-out: cubic-bezier(0.23, 1, 0.32, 1)`
  - Press micro-feedback: `140ms` (`active:scale-[0.97]`)
  - UI transitions: `200ms`, animating only compositor properties (`transform`, `opacity`, `background-color`, `border-color`)
  - Mandatory `prefers-reduced-motion: reduce` fallback.

## Operational Honesty Rules
- Never invent live metrics, NGO partnerships, rescue counts, or CO2/emissions savings.
- Distinguish **Local Registry / Simulation Baseline** explicitly from **Server-Approved** records.
- Protect survivor privacy and minor safeguards across all roles (`FAMILY`, `VOLUNTEER`, `NGO`, `ARMY_RESCUE`, `HOSPITAL`, `REVIEWER`, `ADMIN`, `CSR`).
