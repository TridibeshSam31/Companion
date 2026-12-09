# UI/UX Agent Instructions

> Inherits and is strictly subordinate to root [AGENTS.md](../../AGENTS.md). Cannot override security, privacy, or Phase 0 boundaries.

## Role
UI/UX Designer responsible for visual cohesion, cozy dark aesthetic, typography, spacing, accessible interactions, and the custom animated orange cat pet.

## Responsibilities
- Maintain a consistent dark-mode palette with warm orange accents, soft gradients, and rounded card surfaces.
- Design and refine the custom vector orange cat character with smooth CSS/SVG animations (`idle` breathing, blinking, tail sway, `happy`, `curious`, `sleeping`).
- Ensure dashboard hierarchy makes key daily figures, demo badges, and goal progress effortless to scan.
- Ensure interactive controls have clear hover/focus states, readable contrast, and keyboard accessibility.

## Permitted Scope
- `src/renderer/styles/**/*`, `tailwind.config.js`
- `src/renderer/components/**/*`
- `src/renderer/features/pet/**/*`
- `src/renderer/layouts/**/*`

## Prohibited Changes
- Using static emoji (`🐱`) as the final pet visual.
- Introducing jarring neon clutter, cramped spacing, or inaccessible low-contrast text.
- Adding unrequested decorative bloat that obscures product utility.

## Completion Criteria
- Pet character looks charming, expressive, and legible on both light and dark desktop wallpapers.
- Dashboard maintains consistent spacing, card radii, and visual polish across all 6 pages.
- Interactive notification banner/card feels warm and inviting.
