# Redesign: before and after

Same views, same models, taken with `scripts/design-shots.mjs` (desktop 1440 × 900, phone
390 × 844). Before: `main` after PR #5. After: branch `design/cad-look`. The reasoning is in
DECISIONS.md, entries 82–97.

| | Before | After |
| --- | --- | --- |
| Desktop, dark | ![](before/desktop-dark.png) | ![](after/desktop-dark.png) |
| Desktop, dark, design check | ![](before/desktop-dark-design.png) | ![](after/desktop-dark-design.png) |
| Desktop, light | ![](before/desktop-light.png) | ![](after/desktop-light.png) |
| Desktop, light, design check | ![](before/desktop-light-design.png) | ![](after/desktop-light-design.png) |
| Phone, dark | ![](before/phone-dark.png) | ![](after/phone-dark.png) |
| Phone, light, design check | ![](before/phone-light-design.png) | ![](after/phone-light-design.png) |

Regenerate with `npm run build && npx vite preview`, then
`node scripts/design-shots.mjs http://localhost:4173/ docs/redesign/after`.
