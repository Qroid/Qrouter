# Qrouter design direction (minimal UI)

Antislop filters; it does not invent direction. This file supplies direction.
Status: draft baseline pending your confirmation. Keep it minimal; add specifics only when they serve the product.

## Identity
Qrouter. An ISP operations system. Calm, dense, trustworthy. Operators and subscribers need clarity, not decoration. "Minimal UI always." 

## Goals
- Fewest elements that accomplish the task.
- No decoration: no ornamental gradients, glassmorphism, badges, icons, animation, shadows, glows, background grids, emoji.
- Every element functional. No fake data, no dead controls, no `coming soon` shown as done.
- Real data or honest empty/loading/error states.
- Keyboard use and WCAG AA contrast. Readable. Calm.

## Palette
- Neutral grayscale: background, surface, border, muted text, text. One foreground. 
- One restrained accent for the single key action per screen; nothing else colored. Accent color not yet chosen; default to neutral with no accent until you set one. Do not invent a purple/blue AI gradient. 
- No rainbow palette. 2 to 3 core + 1 accent max. Semantic states: success/warning/error/info, used sparingly and never color-only.
- Dark mode optional but if shipped both modes must work; default light. 

## Typography
- System font stack; no webfont needed. One family. Readable sizes; no huge monospace hero; no uppercase tracking tricks. No generic AI typography. 

## Layout
- Dense, single-column or simple two-pane admin; responsive; no bento; no copy-paste card grids; no uniform template. Content-driven structure. No 4-column footer. No "How it works" 3-step. No `100vh`. No overflow. Tap targets >= 44px. 
- Spacing consistent; whitespace as structure. One focal point. 

## Components
- Native elements. `<button>`, `<a href>`, real `<label>`, real tables. No clickable divs. `cursor: pointer`. Visible focus. Hover/active/disabled. 
- Small shared kit; no over-componentized slop. 
- Tables for dense data. 

## Motion
- None by default. Hover states only if needed. `prefers-reduced-motion` respected. No endless loops. 

## States
- Loading, empty, error, success all real and honest. Never show `not measured` as measured. Never fabricate. 

## Voice
- Specific, honest, no AI buzzwords, no em dash in UI text, no fabricated claims/stats. Real content or honest placeholder. 

## Notes
- Build toward Splynx semantics, not Splynx's visual skin. Minimal beats dense-feature slop. 
