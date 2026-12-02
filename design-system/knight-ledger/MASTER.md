# Knight Ledger — Design System Master

> Generated via UI/UX Pro Max (`--design-system`), then overridden to match the product brief: **UCF Knights black & gold**, cash-only options desk (no investing portfolio), heraldic knight identity.

## Product

Personal **options war room**: simulate returns against paper cash. Educational only. No brokerage portfolio.

## Style direction

| Dial | Choice | Source |
|------|--------|--------|
| Style | Dark Mode (OLED) + luxury black/gold accent | UI/UX Pro Max style + fintech/luxury color rows |
| Pattern | Mission home → path to Simulator | Enterprise Gateway simplified to one hero CTA |
| Typography | **Inter Tight** (display) + **Inter** (UI) + **JetBrains Mono** (numbers) | Kalshi-like stack via UI/UX Pro Max “Modern Dark Cinema”; UCF gold accent |
| Motion | Press-down scale, spring pill indicator, interruptible sheets | apple-design / animate skills |
| Icons | Original heraldic SVGs (no emoji, no Lucide defaults) | UI/UX Pro Max icon rule |

## Color tokens (CSS)

```css
--color-bg: #050505;           /* OLED black */
--color-surface: #12100c;      /* warm black */
--color-surface-2: #1c1810;
--color-line: #2a2418;
--color-line-strong: #3d3424;
--color-fg: #f7f1e4;           /* parchment white */
--color-muted: #a89878;
--color-faint: #6e624c;
--color-gold: #ffc904;         /* UCF gold */
--color-gold-deep: #c9a227;
--color-on-gold: #0a0906;
--color-gain: #ffc904;         /* gold = favorable */
--color-loss: #e85d4c;         /* warm coral (not RH green) */
--color-warn: #e8a838;
--color-info: #8bb4d9;
--accent: var(--color-gold);
```

Contrast: gold on black ≥ 4.5:1 for large text; body text uses parchment on black.

## Spacing & radius

4px scale. Radius: 12–20px cards, full pills for CTAs. No purple gradients, no cream-serif-terracotta cluster.

## Home composition (one job)

1. Brand mark: knight crest (hero-level)
2. One headline
3. One short line about cash + sims
4. One CTA group → Simulator
5. Dominant knight visual (full-bleed atmosphere, not a stock chart)

Below fold: war-chest cash, last paper tickets, quick links (screener / activity / rules).

## Navigation (4 destinations)

| Tab | Heraldic icon | Destination |
|-----|---------------|-------------|
| Keep | Castle / keep tower | Home |
| Scout | Spyglass | Search / screener |
| Annals | Scroll | Activity |
| Armory | Helmet | Menu |

## Anti-patterns (from generator + brief)

- No green Robinhood accent as primary brand
- No equity curve / positions table as Home hero
- No emoji icons
- No Inter / Roboto / Arial as display
- Respect `prefers-reduced-motion`
