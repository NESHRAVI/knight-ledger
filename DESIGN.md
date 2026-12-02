# Knight Ledger — DESIGN.md

> **Install note:** Copied from [VoltAgent/awesome-design-md](https://github.com/VoltAgent/awesome-design-md) Apple analysis (`design-md/apple-DESIGN.md`), adapted for this app. Complements `design-system/knight-ledger/MASTER.md` and `.claude/skills/apple-design`. Agents should prefer this file for visual decisions.
>
> User: "download and install awesome design md from github i want you to make the ui look professional and fluid like apple… knight logo… duck need… higher resolution"

## Visual theme & atmosphere

**Quiet premium desk.** Dark OLED canvas, restrained gold accent, lots of air. Chrome recedes; content (cash, odds, headlines) speaks. No neon glows, no multi-layer card stacks, no decorative gradients fighting the type.

Density: medium-low. One job per section. Motion is **critically damped** (Apple: interruptible springs, press on pointer-down).

## Color palette & roles

| Token | Hex | Role |
|-------|-----|------|
| canvas | `#050505` | Page background |
| surface | `#111111` | Cards / sheets |
| surface-2 | `#1c1c1e` | Elevated / hover |
| hairline | `#2c2c2e` | Dividers (1px) |
| ink | `#f5f5f7` | Primary text |
| muted | `#a1a1a6` | Secondary |
| faint | `#6e6e73` | Tertiary / stamps |
| accent | `#ffc904` | Brand / CTA (gold — not Apple blue) |
| on-accent | `#0a0906` | Text on gold |
| loss | `#ff453a` | Negative (system-red-like) |
| warn | `#ffd60a` | Caution |

Interactive accent is **one** color (gold). Do not invent a second brand purple/indigo.

## Typography

Prefer system / Inter Tight + Inter (already loaded). Apple feel: **negative tracking on large titles**, weight 600, not 800 everywhere.

| Role | Size | Weight | Tracking |
|------|------|--------|----------|
| Hero | 40–56px | 600 | -0.03em |
| Title | 28–34px | 600 | -0.02em |
| Body | 15–17px | 400 | normal |
| Label | 11–13px | 500–600 | slightly open uppercase only for rare eyebrows |

Scout sports mark (Bebas) is the **only** loud display exception, limited to Scout nav/header.

## Components

- **Buttons:** full pills, min-height 44px, primary = solid gold, secondary = fill surface-2. Press scale `0.97` on `:active` (apple-design §1).
- **Cards:** one hairline border OR soft fill — not both heavy. Radius 16–18px. No gold glow boxes.
- **Nav rail:** frosted / solid near-black, active = quiet gold tint + 2px inset bar. No bouncing mascot spam.
- **Sheets:** spring `bounce: 0`, duration ~0.35; interruptible (Motion).

## Layout

- Max content ~1120–1280px.
- Generous section gaps (32–48px). Hero is text-first; brand mark lives in the rail, not a centered mascot billboard.
- Touch targets ≥ 44×44.

## Depth & materials

- Prefer **hairlines** over shadows.
- One soft shadow max under floating sheets: `0 8px 30px rgba(0,0,0,0.35)`.
- Optional frosted bar: `backdrop-filter: blur(20px)` + `bg-black/80`.

## Do

- Press feedback on pointer-down.
- Critically damped springs for pills/sheets.
- Respect `prefers-reduced-motion`.
- Show Delayed / as-of stamps on market data.

## Don’t

- Purple gradients, cream-serif-terracotta kitsch, emoji rows, multi-glow CTAs.
- Centered low-res mascot as the home hero.
- Lock input during transitions.
- Copy Apple’s Action Blue as the brand accent (we keep gold).

## Source files

- Upstream Apple analysis: `design-md/apple-DESIGN.md` (from awesome-design-md)
- Vendor clone: `.vendor/awesome-design-md/`
- Motion skill: `.claude/skills/apple-design/SKILL.md`
