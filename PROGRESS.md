# Progress

## Current work: engineering CAD redesign (branch `design/cad-look`)

Goal: give FrameForge its own identity — classic engineering CAD software, dense and exact — so
it stops looking AI-generated and reads differently from RCForge and SlopeForge. Branched from
`main` after PR #5; the PR targets `main` and is not merged. Decisions 82–97.

- [x] Audit and direction (unslop), library choice (pick-ui-library): Base UI, cmdk, Sonner,
  lucide, IBM Plex — decisions 82–84
- [x] `src/ui3d/commands.ts`: one command list for the menu bar, the command palette and the
  shortcuts, unit tested (`commands.test.ts`, 12 tests)
- [x] Top bar with Base UI menu bar (File / Edit / View / Analysis / Help) and icon toolbars
  with tooltips; vertical tool rail; docked tool settings; view bar with icon layer toggles;
  CAD viewport caption; status bar with prompt, X Y Z, counts, shown set and units
- [x] Ctrl/⌘ K command palette (cmdk in a Base UI dialog, lazy-loaded)
- [x] Sonner notifications; Base UI dialogs (help, import) and tabs (side panel)
- [x] Phone: side panel as a Base UI Drawer bottom sheet with snap points (lazy-loaded)
- [x] Graphite dark theme by default, drafting-grey light theme, safety-orange accent,
  colour-blind-safe utilisation ramp, measured WCAG AA contrast
- [x] `scripts/e2e3d.mjs` updated for the new markup, with new checks for the palette, the menu
  bar, tooltips and the phone bottom sheet
- [x] Before / after shots in `docs/redesign/`, README screenshots and GIF regenerated
  (`report.png` now also renders with poppler's `pdftoppm` where macOS `sips` is missing)

## Earlier: IS 800 Table 4 combinations and example sizes (branch `fix/is800-combinations`)

Goal: the two open points of PR #4. Branched from `main` (88e7f01); the PR targets `main`.

- [x] **Templates follow every row of IS 800:2007 Table 4 (cl. 5.3.3)**: the missing
  1.2 DL + 1.2 LL ± 0.6 WL/EL row; one strength combination per leading live case, the others at
  the accompanying factor (1.05; 0.53 with 1.2 WL/EL); serviceability rows unchanged (equal
  factors, not expanded); WL and EL never combined; no accidental / erection rows (no case
  types). Hand-written tests for one live case + WL, two live cases + WL, DL + LL + EL, DL only
  and no live case, the count formula, and old saved combinations loading unchanged.
- [x] **Examples resized** (loads kept): building frame X beams ISMB 450 (max 0.82);
  plane portal frame columns ISMB 450 (max 0.89); braced frame diagonals ISMC 200 (0.84);
  pin-ended secondary beam ISMB 350 (0.91); 2D simple beam ISMB 450 (deflection 0.96 of
  span/300). New test: every example passes its IS 800 check, examples with combinations at
  ≤ 0.95.
- [x] **Docs**: citations now "IS 800:2007 Table 4 (cl. 5.3.3)" in code, UI, README,
  THEORY_3D §11.4, schema; DECISIONS 80–81 (72 and 79 superseded).
- [x] **e2e** counts updated (26 combinations on the building frame, 38 with a seismic case;
  the new 0.6 EL row checked): 179 / 179 on `npm run build && npx vite preview`.
- [x] **Screenshots** regenerated where the building frame or the portal appears (hero still
  and GIF, 3D building frame, modal, report).

**Status:** done. 1,489 tests (43 files) pass; coverage 98.9 % statements, 95.6 % branches;
`npm run check`, `format:check` and `coverage` pass. The PR targets `main` and must not be
merged by an agent.

## Done: load cases and combinations (branch `feat/load-cases`, PR #4 merged)

Goal: several primary load cases, combinations and envelopes. Done:

- [x] **Model and files**: `loadCases` (dead / live / wind / seismic / other), `load.case`,
  `combinations` (strength / service, factors per case), `selfWeightCase`, `modalMass`,
  `design.deflectionLimit`; old files open as one case "Case 1"; schema, migration and round
  trip tested.
- [x] **Solver** (`solver3d/cases.ts`): one factorisation, one substitution per case,
  combinations by superposition, envelopes. Tests: each case equals its own analysis;
  one-case models unchanged; combinations equal direct solves to 1e-10 on five examples;
  envelope equals brute force.
- [x] **Templates** (IS 800 Table 4; corrected to every Table 4 row on `fix/is800-combinations`), editable.
- [x] **Design** on every strength combination with the governing one per member; deflection
  check (span/300) on service combinations; 2D-equivalence design suite unchanged.
- [x] **Modal mass** from a case / combination (default dead + 25 % live).
- [x] **UI**: Load cases tab (cases, visibility, active case, self-weight case, combinations
  table, template button), results picker (case / combination / envelope), envelope diagrams
  and tables, case selectors on loads, governing combination and δ ratio in Design, modal mass
  source in Advanced.
- [x] **Importers / API / CLI**: STAAD keeps every LOAD n and LOAD COMBINATION; CSV `case`
  column plus cases and combinations tables; results JSON v2 with `set` / `--set` (replaces
  `--load-case`).
- [x] **Examples**: building frame (DL, LL, WL X, WL Z) and plane portal frame (DL, LL, WL)
  with generated combinations.
- [x] **PDF**: cases and combinations, envelope section, governing combination and deflection
  columns.
- [x] **e2e**: 179 / 179 on `npm run build && npx vite preview` (18 new checks; the STAAD import checks were rewritten for multi-case files).
- [x] **Docs**: README, THEORY_3D §11, IMPORT.md (v2, `--set`, CSV case tables), DECISIONS
  68–79.

**Status:** done and merged into `main` (88e7f01). 1,469 tests (43 files) passed; coverage
98.9 % statements, 95.6 % branches. Preview config `frameforge-load-cases` (port 5193) runs the worktree
`.claude/worktrees/load-cases`.

## Done: bring your own model (branch `feat/model-import`, PR #3 open)

Goal: let users bring nodes and members in from the output of other software. FrameForge is a
static site, so the "API" is a set of input routes that all end in the same validation as a
saved file. Branched from `main` after PR #2 was merged.

- [x] **Interchange format.** The saved-file format plus a few shortcuts (DECISIONS 53),
  described by `docs/model.schema.json` (checked with Ajv against every example) and
  `docs/IMPORT.md`. Untagged JSON is read as 3D (DECISIONS 54).
- [x] **Tables / CSV** (`src/import/tables.ts`, `csv.ts`): nodes, members, supports, nodal and
  member loads, sections, materials. Comma, tab, semicolon or whitespace separators, header
  aliases, m / mm and kN / N, per-column unit suffixes, and errors by table and line. CSV
  bundles (`[nodes]` … `[settings]`) in one file.
- [x] **STAAD.Pro `.std`** (`src/import/staad.ts`): generation with REPEAT / REPEAT ALL,
  groups, DEFINE MATERIAL, CONSTANTS, ISMB / ISMC tables, PRIS sections, releases, truss
  members, supports, joint and member loads (UNI / CON / CMOM / LIN / TRAP in local, global
  and projected axes), SELFWEIGHT, SET Z UP, UNIT anywhere, and a choice of load case.
  Everything else is a warning. Tested against closed forms (cantilever PL³/3EI, simply
  supported beam 5wL⁴/384EI in mm and N, statics for every member load type, method of joints
  for a truss), against the same portal frame entered as tables, and Z-up against Y-up.
- [x] **Import dialog**: paste or load each table (or a file), units, plane-frame choice,
  STAAD load case, live preview with counts, errors and warnings. Open also accepts `.std`
  files and CSV bundles.
- [x] **`?model=<url>`** fetches and imports on load (https or same site), removes itself from
  the address, explains blocked CORS fetches, and opens the dialog on errors. Samples are in
  `public/samples`.
- [x] **`window.frameforge`** (`load`, `importCsv`, `importStd`, `importText`, `analyze`,
  `getModel`) and **postMessage** from the parent / opener, with reads only after that page
  has loaded a model (DECISIONS 63).
- [x] **Headless CLI** `scripts/analyze.ts` (`npm run --silent analyze -- <file>`): JSON, CSV
  or `.std` in, results JSON out; exit codes 0 / 1 / 2 / 3.
- [x] **e2e**: 19 new checks (dialog, errors, STAAD load case, Open with `.std`, `?model=`,
  blocked fetch, `window.frameforge`, postMessage in an iframe). README "Bring your own model",
  Help text, DECISIONS 52–67.

**Status:** done. Tests: 1,429 (41 files), all passing. Coverage, now including `src/import`,
is 99 % statements and 95.6 % branches. The end-to-end run passes 161 / 161 checks on a local
preview build. The PR into `main` must not be merged by an agent.

## Done: one 3D app (branch `feat/3d-only`, merged in #2)

Goal: remove the 2D workspace without losing any capability — every 2D feature must work in
the 3D workspace. Branched from `feat/3d-space-structures` (PR #1 was not merged). Phases,
each committed and pushed when `npm run check`, `npm run format:check` and `npm run coverage`
pass:

- [x] **Phase 1 — plane frame mode.** `Project3D.plane = 'XY'`: the solver model holds uz, rx,
  ry at every node (`toSolverModel3D`), `analyzeProject3D` hides those restraints from the
  reactions; orthographic front view locked; tools draw on z = 0 with a snap grid; node
  dragging with live re-analysis (select tool); N / Vy / Mz diagrams; in-plane columns in
  tables and results; 2D support kinds; toggle in Properties (no selection) and "New → Plane
  frame". `from2D` now produces plane-mode projects (steel 7.85 t/m³ × g, so modal mass
  matches 2D). The nine 2D examples are a "2D frames & trusses" category of the 3D picker.
  Tests: `tests/validation/plane.test.ts` (every 2D example and every model analysed by a 2D
  validation case agree with the 2D solver at every station to 1e-8 relative; the two
  axially-rigid portal cases get a conditioning-scaled tolerance, see DECISIONS 36);
  `tests/validation/engine.ts` lets each 2D validation case run on the 2D solver or on the
  plane-frame path (`plane2d.ts`), and the validation test runs both.
- [x] **Phase 2 — IS 800 design check in 3D.** `checkMember` takes optional `momentY`,
  `shearZ`, `torsion`, `cmy`: minor-axis bending (cl. 8.2.1.2, Zpy from the idealised geometry
  — `plasticModulusMinor`), shear across the flanges (Av = 2·bf·tf) with the high-shear
  reduction, biaxial section check (cl. 9.3.1.1 simplified), both member-buckling equations of
  cl. 9.3.2.2, tension + biaxial bending; torsion is reported, not checked. With no minor-axis
  action the result is identical to the 2D check (tested with `toEqual`). `model3d/design.ts`
  (`designMembers3D`: Mz → major, My → minor; project `design.kz` / `ky` plus member `kz` / `ky`
  overrides, kLT = ky; custom sections skipped). UI: Design tab (settings, summary, per-member
  breakdown), utilisation colours (chip + U key), K overrides in member Properties.
  `tests/validation/design.test.ts`: plane-mode design of every 2D example matches the 2D app
  (same members, class, checks, governing check; ratios to 1e-9).
- [x] **Phase 3 — modal analysis in 3D.** `prepareSystem` / `assembleStiffness` split out of
  `analyze3d` (shared by statics, modal, influence lines); `restrainAll` in the solver model
  carries the plane restraint (also to subdivision nodes). Consistent mass: `lineMass` (beam
  12×12 with torsional inertia ρ(Iy+Iz)L, releases by Guyan reduction; truss), `plateMass`
  (translations + rotary inertia ρt³/12), `solidMass` (3×3×3 Gauss). `eigen.ts`: subspace
  iteration on the skyline factorisation, M-orthonormalised Rayleigh–Ritz, subspace widened
  past clusters of close eigenvalues. `modalAnalysis3d` (subdivision like 2D `refineModel`,
  nodal masses, effective mass fractions, zero-frequency mechanism check). Project level:
  `modalProject3D`, `Project3D.masses` (node Properties), material density / g. UI: Advanced
  tab (frequencies table, mass fractions), animated mode shapes. Tests: plane-mode modal of
  every 2D example = 2D app (frequencies 1e-8), V23/V24 through plane mode, closed forms in
  `solver3d/modal.test.ts`, VALIDATION_3D cases M01–M05. Found and fixed: the "Simply
  supported slab" example could spin in its own plane (wrong in-plane support direction).
- [x] **Phase 4 — influence lines in 3D.** `solver3d/influence.ts` (`influenceLine3d`): one
  factorisation, one solve per load position; targets: reactions (6 components), nodal
  displacements, member N / Vy / Vz / T / My / Mz at a section (`lineForcesAt`); load
  default −Y, any member-load direction; left limit at the section like 2D. Project level:
  `influenceProject3D`, `defaultLoadPath3D` (near-horizontal members = beams in plane mode).
  UI: Advanced tab section (response, node / member + section, component; ordinates table),
  the line drawn above its path with max / min labels and a target marker. Tests: plane mode
  = 2D app on every example (supports, mid-member N/V/M, node uy; 1e-8), V25/V26 through
  plane mode, closed forms + "every ordinate equals a static analysis" in
  `solver3d/influence.test.ts`, VALIDATION_3D I01–I02. All 26 2D validation cases now run on
  the plane-frame engine as well as the 2D reference.
- [x] **Phase 5 — PDF report for Project3D.** `src/io/report3d.ts` (`buildReport3D`, lazy
  chunk loaded by the "PDF report" button in the 3D top bar): inputs (nodes, supports,
  materials, members, plates, solids, custom sections, loads, masses), results (equilibrium,
  reactions, member extremes and end forces, displacements, plate / solid stress summaries,
  warnings), diagrams, IS 800 design, natural frequencies. Figures are jsPDF vector
  projections (iso, front, top) with member diagrams, deflected and mode shapes; plates and
  solids as wireframes; raster capture of the live viewer added for plate / solid models.
  Plane mode: one front view per figure with the 2D titles, symbols and N / V / M diagrams.
  Tables longer than 400 rows are cut with a note. Tests in `report3d.test.ts` (Node).
- [x] **Phase 6 — the 2D workspace is gone.** Deleted `src/ui/` (storage, theme, toast,
  format, base styles and the three field components moved into `src/ui3d/`, 2D-only CSS
  pruned), `src/Root.tsx`, `src/workspace.ts`, `scripts/e2e.mjs` and the 2D PDF report
  (`report3d.ts` is now `src/io/report.ts`). `src/main.tsx` renders `App3D` directly; only the
  PDF report is lazy. Migration (`src/io/migrate.ts`, tested): 2D `.json` files and `#m=`
  links open converted to plane frames with a toast; the 2D autosave is converted once on
  first load (the model of the last-used workspace opens, the other is one Undo away) and the
  legacy keys are removed. `src/solver3d` owns `SolverError` and the dense helpers; the 2D
  solver and `src/model` (types, `toSolverModel`, `designMembers`) remain only for `from2D`
  and as the test reference. Dead code removed (2D model edit/display/ids, `shareUrl`,
  `encodeProject`, unused exports). VALIDATION.md now publishes the plane-frame 3D results.
  Also: constant axial force in plane trusses is drawn on the member (as in 2D); index.html
  and package.json descriptions; help text.
- [x] **Phase 7 — verified, documented, PR opened (not merged).** `scripts/e2e3d.mjs` (`npm run
  e2e`): 142 checks against `npm run build && npx vite preview`, all passing — start-up, all 18
  examples, result views, contours, tools, plane mode (locked camera, N/Vy/Mz, in-plane tables,
  node dragging with live results and one-step undo, 2D supports, New → Plane frame, toggle),
  IS 800 tab and colours, modal animation, influence lines, PDF downloads, files, share links,
  old 2D file / `#m=` link / autosave migration, themes, a 5,600-equation mesh, phone width, no
  console errors. It found two bugs, both fixed (stale influence-line target after loading a
  model; start-up toasts lost before the toast area mounted). `scripts/screenshots.mjs`
  regenerates every README image and the hero GIF from the 3D app. Docs: README (one app),
  THEORY.md (§12.7 biaxial IS 800) and THEORY_3D.md (§7 plane mode, §8 mass, §9 eigen solver,
  §10 influence lines), DECISIONS 36–51, CONTRIBUTING, CV_BULLETS, LINKEDIN_POST, issue
  templates, index.html, package.json.

## If you resume

- `feat/model-import` is committed and pushed; its PR into `main` is open and must not be
  merged by an agent. The worktree `.claude/worktrees/model-import` runs as the preview config
  `frameforge-model-import` (port 5191). Ideas for later: angle and hollow sections in the CSV
  / STAAD mapping, more STAAD tables, importing several load cases once FrameForge has
  load combinations.
- (One 3D app) Everything below was committed and pushed on `feat/3d-only` and merged in #2. `npm run check`, `npm run format:check`, `npm run coverage`
  and `npm run e2e -- http://localhost:4179/` (after `npm run build && npx vite preview --port
  4179`) all pass.
- Ideas, in order: load combinations (IS 875), angle and hollow sections, settlements and
  springs in the editor, P-Δ / linear buckling, solving in a Web Worker.

Dev server for this branch: `.claude/worktrees/3d-only` is a git worktree of the main
checkout; the preview config `frameforge-3d-only` (port 5199) runs it.

**Status:** all seven phases are done. Tests: 1,363 (35 files), solver coverage 99.5 %
statements; 26 plane-frame problems within 0.1 % on the 3D solver; 27 3D problems within their
stated tolerances; 142 / 142 end-to-end checks.

## Earlier status

_The record of the original build, kept for history; the 3D items it lists as missing are done above._

**Status:** COMPLETE — all eight milestones, final deliverables, self-review and all three
stretch features are done. The 2D app is deployed at https://wrucebayne29.github.io/frameforge/;
the 3D workspace is complete on the `feat/3d-space-structures` branch (not yet merged or deployed).

## Done
- Repo scaffold: Vite + React + TS 6, Vitest, ESLint, Prettier.
- GitHub repo created, Pages enabled (build type: GitHub Actions), CI + deploy workflows.
- **Milestone 1 — solver core** (`src/solver/`): truss + frame elements, releases (static
  condensation), supports, settlements, springs, nodal loads, member UDL / trapezoid / point /
  moment loads, N/V/M + deflection stations, instability detection. 99 % coverage.
- Validation suite: 22 textbook problems, 103 quantities, all within 0.1 % → `VALIDATION.md`
  (regenerate with `npm run validation`).
- `src/design-codes/`: IS 800:2007 member check + ISMB/ISMC section table (by subagent, verified).
- `src/model/` (project model, unit conversion, pure edit ops, design wiring), `src/examples/`
  (9 structures incl. transmission tower), docs/THEORY.md + CONTRIBUTING + templates (by subagent).

- **Milestones 2–8 implemented in the UI**: MVP deployed; editor (tools, snap, undo/redo, tables);
  results view (deformed + sliders, N/V/M, reactions, tooltips); IS 800 utilisation colours;
  9 examples; PDF report (`src/io/report.ts`), JSON save/load, share URL (`#m=`), autosave;
  dark/light, responsive CSS, shortcuts, help dialog, onboarding tour.

- Playwright: `scripts/e2e.mjs` (63 checks, passing on the live site) and `scripts/screenshots.mjs`
  (docs/screenshots + hero GIF).
- Final docs: README (full), docs/THEORY.md, VALIDATION.md, CONTRIBUTING, templates, LICENSE,
  LINKEDIN_POST.md, CV_BULLETS.md.

- Self-review: clicked through every feature on the live site with Playwright (`npm run e2e`,
  69 checks); fixed phone-width overflow, view re-fit on resize, truss axial view, support glyph
  orientation, label clutter, clipped reaction labels.
- Stretch: modal analysis (`src/solver/modal.ts`, animated mode shapes) and influence lines
  (`src/solver/influence.ts`), both validated (V23–V26) and exposed in the Advanced tab.

- **3D workspace** (branch `feat/3d-space-structures`, decisions 22–35):
  - `src/solver3d/`: 6-DOF truss, 12-DOF beam with end releases, 4-node flat shell (MITC4 +
    QM6 + drilling), 8-node incompatible-mode hexahedron, member / plate / solid-face loads and
    self-weight, settlements and springs, skyline LDLᵀ with RCM ordering, mechanism handling.
    99.9 % statement coverage.
  - `src/model3d/` (units, edit operations, frame / plate-mesh / solid-block generators,
    conversion from 2D), `src/io/projectFile3d.ts` + `share3d.ts`, `src/examples3d/` (9 examples),
    `src/ui3d/` (lazy-loaded three.js workspace, 2D | 3D switch), `scripts/e2e3d.mjs`.
  - 3D validation suite: 20 problems, 103 quantities, each within its stated tolerance →
    `VALIDATION_3D.md` (`npm run validation3d`).
  - Docs: README 3D section, docs/THEORY_3D.md, DECISIONS 22–35.
- Test suite: 1056 tests (27 files), coverage 99.7 % of statements over both solvers and the
  design code.

## Milestone checklist
- [x] 1. Solver core + validation suite
- [x] 2. MVP deploy
- [x] 3. Interactive editor
- [x] 4. Full results view
- [x] 5. IS 800:2007 design check
- [x] 6. Example library
- [x] 7. Export (PDF / JSON / URL)
- [x] 8. Polish
- [x] Final docs & deliverables
- [x] Self-review on live site
- [x] Stretch features: modal analysis, influence lines
- [x] 3D space structures: truss, beam, plate and solid elements, workspace, validation
- [x] One 3D app: plane-frame mode, 3D IS 800 / modal / influence lines / PDF, 2D workspace removed
