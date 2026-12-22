# Decisions log

Calls made autonomously while building, newest last.

1. **TypeScript pinned to 6.0** — the Vite template ships TS 7, but `typescript-eslint` 8.x
   only supports `<6.1`. ESLint + strict typing was a requirement, so TS was pinned.
2. **ESLint instead of oxlint** — the template defaults to oxlint; the brief asks for ESLint + Prettier.
3. **Vite `base: './'`** — relative asset paths, so the same build works on GitHub Pages and locally.
4. **Solver is unit-agnostic**; the UI works in kN / m / GPa / cm² / cm⁴ and converts in `src/model`.
5. **Member loads via consistent nodal loads** (Hermite shape-function integration with Gauss
   quadrature) rather than a table of fixed-end-moment formulas — one code path handles full or
   partial, uniform or trapezoidal loads, point loads and point moments exactly.
6. **End releases via static condensation** of the element stiffness and fixed-end vector —
   general, and keeps the global DOF count at 3 per node.
7. **Unrestrained zero-stiffness rotations are auto-fixed** (e.g. pure-truss joints), so trusses
   don't need a fake rotational restraint. Genuine mechanisms still raise a clear error.
8. **SVG canvas, no canvas/WebGL library** — models are small (hundreds of members), SVG gives crisp
   text, CSS theming and easy hit-testing; pan/zoom is a manual world→screen transform.
9. **Single load case, no load combinations** — keeps the UI learnable; factored loads are entered
   directly. Load combinations are on the roadmap.
10. **Design check uses the analysis loads as design loads** and one steel grade / K factor per
    project. Members with custom sections are skipped (no Zp, r available).
11. **Examples assume laterally restrained compression flanges for beams/frames** (slab or purlins),
    and trusses use I/channel sections because the table has no angles. Tower X-bracing is connected
    at the crossing to halve buckling lengths. All examples pass their IS 800 check (test-enforced).
12. **Share links = deflate + base64url of the project JSON in the URL fragment** — nothing is sent
    to a server; the largest example fits in < 4000 characters.
13. **PDF via jsPDF with hand-drawn vector figures** (lazy-loaded chunk) instead of rasterising the
    SVG — sharper output and it works in Node, so the report is unit-tested.
14. **Loading an example / file is undoable** rather than guarded by a confirm dialog.
15. **The in-app browser could not open the public Pages URL** (site approval needed, owner AFK), so
    the live deploy is verified with curl and Playwright instead.
16. **LINKEDIN_POST.md and CV_BULLETS.md state that an AI coding agent wrote the implementation.**
    The brief asked for first-person copy; the repo history shows how it was built, so the copy says
    so plainly and uses "specified / shipped" rather than "hand-wrote". Edit if you disagree — but
    read the note at the top of each file first.
17. **README validation table is generated** by the validation test (`npm run validation`) between
    HTML comment markers, so it cannot drift from the suite.
18. **Axial forces that are constant along a member are drawn on the member itself** (colour = sign,
    thickness = magnitude) instead of as offset bands, which overlap unreadably in a truss.
19. **Modal analysis uses member self-weight only** (steel density × area) and subdivides frame
    members (6 / 3 / 1 elements depending on model size) so higher modes are accurate. All eigenvalues
    come from a cyclic Jacobi solve — simple and robust at these sizes (≤ a few hundred DOF).
20. **Influence lines run one full analysis per load position** rather than reusing the factorised
    stiffness. It is the definition, it is exact at each sampled point, and it is fast enough here.
    The default load path is the near-horizontal members.
21. **3D space frames were not attempted in the first build.** They needed a new element, viewer
    and editor. They were added later on the `feat/3d-space-structures` branch, together with
    plates and solids — see decisions 22–35.

### 3D workspace (branch `feat/3d-space-structures`)

Built to the brief "support any 3D structure with truss (2-node, 6 DOF), beam (2-node, 12 DOF),
plate (4-node) and solid (8-node) elements; loads: UDL, point load on nodes, point load on
members".

22. **A separate 3D workspace, not a 3D mode of the 2D editor.** A 2D | 3D switch in the top bar;
    each workspace keeps its own model, file format and share-link key (`#s=` vs `#m=`). The 2D
    solver and its validation suite are unchanged; the 2D UI only gained the switch and an
    "Open in 3D" command. The 3D workspace (three.js + solver) is a lazily loaded chunk, so the 2D
    first load does not grow.
23. **Y-up global axes, six DOFs per node.** The 2D XY plane becomes the z = 0 plane, so
    "Open in 3D" converts a 2D model without rotating it, and gravity is −Y in both workspaces.
24. **Member local axes by the "web up" rule plus a roll angle β** (local z = x × Y for
    non-vertical members, local z = Z for vertical ones). This is what STAAD-style tools do and it
    makes a horizontal member's strong axis (Iz) carry gravity by default.
25. **Euler–Bernoulli beams, as in 2D, and any of the six end forces releasable** by static
    condensation. Keeps one beam theory across both solvers (a planar 3D model reproduces the 2D
    results to 1e-8, test-enforced).
26. **Plate = MITC4 bending + QM6 membrane + a drilling penalty (γ = 10⁻³·G·t).** MITC4 has no
    shear locking down to a/t = 1000 and passes the bending patch test; QM6 removes membrane shear
    locking and passes the membrane patch test; the drilling penalty is rigid-body invariant, so
    coplanar meshes need no fictitious springs. Warped quads are projected flat with a warning
    rather than corrected with rigid links.
27. **Solid = 8-node hexahedron with modified (Taylor–Beresford–Wilson) incompatible modes.**
    Plain bricks lock in bending; 20-node bricks would need a mid-side-node editor. The modified
    form passes the patch test on distorted meshes.
28. **Sparse skyline LDLᵀ with reverse Cuthill–McKee numbering, written in-house,** instead of the
    2D dense Cholesky or a sparse-matrix library. Plate and solid meshes reach thousands of
    equations; the profile solver keeps memory proportional to the profile and gives the sign of
    every pivot for mechanism detection. The solve runs on the main thread (≈ 0.5 s for ≈ 5,600
    equations); a Web Worker was not needed at the model sizes of the examples.
29. **Unexcited mechanisms are held with a warning, excited ones are errors** (extends decision 7
    to 3D). A singular pivot is restrained during factorisation and the holding force decides:
    a beam on two pins spinning about its axis is held; a loaded mechanism names the node and DOF.
30. **One load case, no 3D PDF report, design check, modal analysis or influence lines.** The brief
    asked for the elements and load types; these 2D features would each need a 3D counterpart
    (biaxial bending interaction, 3D mass matrices, moving-load paths in space).
31. **Torsion constant of rolled ISMB / ISMC sections from Σ b·t³/3** (flanges + clear web,
    fillets ignored). The section table has no J; the formula is slightly conservative (lower J).
32. **Solids are created only by the block generator.** A click-to-draw hexahedron tool is error
    prone (eight nodes in the right order); the generator covers footings, blocks and walls.
33. **The 3D validation suite has a tolerance per case, shown in the table.** Line elements are
    exact, so 0.1 % as in 2D. Plate and solid benchmarks compare a mesh with a continuum
    solution, so each case states the tolerance its mesh should meet (0.5–2 %); tolerances were
    set before the run and not adjusted to make a case pass.
34. **Clamped-plate centre moment taken as 0.02291·qa² (Taylor & Govindjee 2004)**, not the
    0.0231 tabulated by Timoshenko & Woinowsky-Krieger. An independent Ritz solution
    (Legendre-polynomial basis, converged to 5 digits) gave 0.02291 and w = 0.0012653·qa⁴/D, so
    the tabulated value is about 0.8 % high. FrameForge's 16 × 16 mesh is within 0.43 % of 0.02291.
35. **The solid patch test uses a distorted 3 × 3 × 3 mesh, not the 7-element MacNeal–Harder
    mesh.** With the published interior-node coordinates one of the seven elements has a negative
    Jacobian determinant at one corner (positive at all Gauss points), and FrameForge rejects any
    element whose Jacobian is not positive at its corners. The check was left as it is; the
    MacNeal–Harder strain field and material are used on a mesh FrameForge accepts.

### One 3D app (branch `feat/3d-only`)

36. **Plane frame mode is a project setting, not a separate solver.** `plane: 'XY'` adds the
    restraint uz = rx = ry = 0 at every node of the solver model, so plane frames run through
    the same 3D solver users run for everything else. The restraint is not stored as supports
    and `analyzeProject3D` drops it from the reactions; out-of-plane loads trigger a warning.
    The 2D solver stays in the repo only as a test reference. Agreement is checked at every
    station to 1e-8 relative; for the two portal cases that idealise members as axially rigid
    (A = 10⁴ m², axial/bending stiffness ratio ~10⁹) round-off limits agreement to ~10⁻⁷, so
    the test scales the tolerance by 10⁻¹⁵ × that ratio instead of hiding the cases.
37. **`from2D` gives steel a weight density of 7.85 t/m³ × 9.80665 = 76.98 kN/m³.** The 2D
    app's modal analysis used 7.85 t/m³; matching it makes converted frequencies identical.
    New 3D models keep 77 kN/m³.
38. **Node dragging only in plane frame mode.** In 3D a screen drag has no unique plane to move
    on; in plane mode it moves over z = 0 with the snap grid, one undo step per drag.
39. **The 3D design check extends `checkMember` instead of adding a second function.** New
    inputs are optional and every minor-axis term is exactly zero without them, so a plane
    frame gets bit-identical 2D results and there is one implementation to maintain.
40. **Minor-axis plastic modulus from the idealised section** (parallel flanges of the mean
    thickness, fillets ignored), because the ISMB / ISMC table has no Zpy. For I-sections the
    1.2·Zey·fy/γm0 limit of cl. 8.2.1.2 governs anyway (Zpy/Zey ≈ 1.5–2).
41. **Simplified linear interaction (cl. 9.3.1.1 "alternatively") for the section check**,
    N/Nd + My/Mdy + Mz/Mdz ≤ 1, as in the 2D app. Conservative; avoids Mnd and the α exponents.
42. **One project K per axis plus member overrides; the lateral-torsional buckling length uses
    K about y-y** (the compression flange buckles sideways). `from2D` copies the single 2D K to
    both axes, so converted examples keep their 2D design results.
43. **Design demands are the largest values along each member** (|N|, |Mz|, |My|, |Vy|, |Vz|),
    not the concurrent values at one section — conservative, and how the 2D app worked.
44. **Subspace iteration, not Lanczos, for the 3D eigenproblem.** It reuses the skyline
    factorisation, needs no reorthogonalisation bookkeeping and is easy to verify. Each step
    M-orthonormalises the vectors before the Rayleigh–Ritz projection (with an unfactorised
    copy of K), which keeps the small problem well conditioned; when many members have nearly
    the same local frequency (the braced-frame example has a cluster of 9+ within 0.2 %), the
    subspace is widened by 8 vectors at a time, up to 120, so the iteration does not stall.
45. **Torsional inertia uses the polar moment Ip = Iy + Iz; rotary inertia of bending is
    neglected** (Euler–Bernoulli, consistent with the stiffness and the 2D app).
46. **A (near-)zero-frequency mode is an error, not a result.** It means a mechanism the
    static factorisation did not flag (round-off pivot), e.g. a slab spinning in its own plane
    against only its drilling stiffness. This check exposed exactly that in the "Simply
    supported slab" example (the second in-plane support restrained X along the X edge); the
    example now restrains Z there. Static results under vertical load are unchanged.
47. **VALIDATION_3D case M04 tolerance (2 %) was set after the first run** — the only
    tolerance not fixed in advance: the second plate mode on the 16 × 16 mesh came out 1.4 %
    high while the fundamental is within 0.3 %. Stated in the case and here.
48. **3D influence lines reuse one factorisation** (decision 20 is superseded for 3D): each
    load position only adds the moving load's equivalent nodal loads on one member and one
    forward/back substitution, so a 13-point line over dozens of members costs about one
    analysis. Ordinates are checked against full static analyses in the tests.
49. **The UI folder stays `src/ui3d`.** Renaming it to `src/ui` after deleting the 2D UI would
    touch every import for no functional gain; it is the only UI now.
50. **Start-up migration of two autosaves.** When a visitor has both a 2D and a 3D autosave,
    the model of the workspace they used last opens and the other is loaded underneath it, so
    one Undo brings it back; a toast says which. Nothing is silently dropped.
51. **Plane-frame trusses draw constant axial force on the members** (decision 18, ported):
    offset bands overlap unreadably in a 2D truss. In 3D the bands stay, because their plane
    (local x–y) is what shows which way a member is loaded in space.

### Bring your own model (branch `feat/model-import`)

52. **"API" means input routes into the static site, all ending in one validation.** CSV
    tables, CSV bundles, STAAD files, `?model=`, `window.frameforge`, postMessage and the CLI
    all build a `Project3D` and then run it through `parseProject3D` (via a serialise / parse
    round trip), exactly like opening a saved file. There is no second, looser path.
53. **The interchange JSON is the saved-file format, with a few shortcuts** instead of a new
    format: `format` / `version` / `kind` optional; member `type` defaults to `beam`; supports
    take `"fixed"` / `"pinned"` / `"roller"`, a mask such as `"111000"` or `{ ux: true, … }`;
    loads take a single `node` / `member` / … id. Old files are unaffected (tested), and
    `docs/model.schema.json` is checked against every built-in example and the shortcuts with
    Ajv in the tests.
54. **Untagged JSON is read as 3D unless it is obviously a 2D file.** Previously any file
    without `kind: "space"` (and without plates / solids / materials) was assumed to be from the
    former 2D app. Saved 2D files always carry `format: "frameforge-project"`, so now only tagged
    files, or files whose members use the 2D-only `type: "frame"` or boolean releases, are
    converted. One expectation in `io3d.test.ts` (`{}` → 2D) changed for that reason; the
    tagged cases keep their old expectation.
55. **CSV values follow one unit system; headers can override per column.** Plain columns use
    the chosen length and force units consistently (mm and N ⇒ mm², mm⁴, N/mm² for E, N/mm³ for
    density), because that is what other programs export. `A_cm2`, `x (mm)`, `E_GPa` and similar
    override a column. Point and moment loads in the member-load table are forces and moments,
    not force per length.
56. **A header row is recognised only if it names a known column and holds no numbers.** This
    stops a data row such as `M1,N1,N2,…` from being taken as a header because `n1` is an
    alias of the start node. Tables without a header are read in the documented column order,
    with a warning.
57. **Member sections must resolve in CSV, but fall back in STAAD.** In tables an unknown
    section is an error with its line number (the user can add it to the sections table). STAAD
    files reference whole national tables (AISC, BS, …) that FrameForge does not have, so an
    unknown `TABLE ST` section becomes ISMB 300 with a warning naming it, to be changed in the
    editor, rather than blocking the import of an otherwise good model.
58. **STAAD joint REPEAT numbering: new joints continue from the highest joint so far, in the
    order of the repeated line.** Bentley's reference does not spell this out; it is the
    numbering of their own multi-storey examples. A zero increment set repeats the previous
    set, which is what Bentley's documented `REPEAT 10 0 12 0 15*0 0 10 0 9*0` example needs.
    `;` ends a line, so REPEAT after `1 0 0 0; 2 5 0 0` repeats only joint 2 (use REPEAT ALL).
59. **SET Z UP is a rotation (X, Y, Z) → (X, Z, −Y)**, applied to coordinates, restraints
    (FY↔FZ, MY↔MZ), joint loads and global / projected member-load directions. Member local
    axes then follow FrameForge's Y-up rule; for horizontal members that matches STAAD, for
    vertical members STAAD's Z-up rule may differ in the sign of local y / z, so a warning is
    shown when such a file uses BETA. Tested by importing the same frame written Y-up and Z-up.
60. **STAAD materials: one FrameForge material per distinct (E, ν, density)**, named after the
    STAAD material when E came from one (`MATERIAL STEEL`, `E STEEL`), otherwise `E 205 GPa`.
    A numeric E makes the material the member's own; a numeric POISSON or DENSITY keeps the name.
61. **STAAD self-weight:** `SELFWEIGHT Y -1` (Z with SET Z UP) maps to the self-weight switch;
    any other factor, direction or member list becomes member line loads of
    factor × density × area, so it is still exact for members.
62. **STAAD `CON` / `CMOM` without a distance act at mid-span**, and a triangular `LIN` load
    with a centre value is split into two linear pieces. Load offsets (d3) are ignored with a
    warning. One primary load case is imported (the first by default); combinations are warned
    about, not combined.
63. **postMessage is restricted by sender and by what may be read.** Only the parent frame or
    the opener is listened to, messages must have the documented shape (commands are an own-
    property allowlist — a test caught `"toString"` getting through an `in` check), and
    `analyze` / `getModel` are only answered after that page has loaded a model itself, so a
    page that frames FrameForge cannot read a visitor's own model. `window.frameforge` has no
    such limit: code in the page already has full access.
64. **`?model=` accepts https URLs and same-site paths only, and is removed after loading**, so a
    reload keeps the user's edits (the autosave) instead of re-importing. A blocked fetch says
    that the server must allow CORS. A model with errors opens the Import dialog with the text.
65. **The CLI is a tsx script, not a published `bin`.** The package is private and the solver
    imports use bundler resolution; `npx tsx scripts/analyze.ts` (or `npm run --silent analyze`)
    needs nothing beyond `npm install`. Exit codes separate usage (1), model errors (2) and
    analysis failures (3).
66. **Results JSON reports `Nmax` / `Nmin`, not "tension" / "compression".** The solver's
    `maxAxial` is the algebraic maximum (negative for a member in compression throughout), so
    the names say what the numbers are.
67. **The viewer's label layer is its own stacking context.** CSS2DRenderer gives every label
    a depth-based z-index, which drew labels over the Import (and Help) dialogs; `isolation:
    isolate` on the layer keeps them below.

### Load cases and combinations (branch `feat/load-cases`)

68. **Combinations superpose displacements; member diagrams use the combined loads.** The
    stiffness is factorised once and each primary case is one more substitution. A combination
    is u = Σ γᵢ uᵢ (no solve); its member stations come from members rebuilt with the factored
    member loads, so load positions and points of zero shear are those of the combination and
    the result equals a direct solve of the summed loads (tested to 1e-10). Superposing
    already-computed station arrays was rejected: each case has its own sections.
69. **Each case still runs `prepareSystem`** (elements rebuilt with that case's loads) to get
    its right-hand side and member loads; only the factorisation is shared. Rebuilding the
    element stiffness per case costs little next to the factorisation for the model sizes here.
70. **Envelope sections are the union of every result's sections, evaluated exactly** per
    result (`lineForcesAt`), so one combination's peak at another's load position is caught.
    Displacements are not enveloped; the viewer shows no deflected shape or contours with the
    envelope.
71. **Old files open as one case "Case 1" (type other) with no combinations; new models start
    with one "Dead" case.** Without combinations the design and deflection checks use each
    case as it is, which reproduces the old design results exactly (the 2D-equivalence design
    suite is unchanged). `analyzeProject3D` keeps its meaning (every load at factor 1).
72. **Templates: the common 1.2 (DL + LL ± WL) form of IS 800 Table 4**, not the leading /
    accompanying split (1.05 LL, 0.6 WL) — *superseded by 80*; EL forms from IS 1893-1
    cl. 6.3.2.2; service DL + 0.8 LL ± 0.8 WL/EL. All dead cases act as one DL and all live cases as one LL; each
    wind or seismic case is its own lateral action with both signs; "other" cases are left out
    and the user is told. The generated set replaces the existing one (Undo restores it).
73. **Deflection check added: span / 300 under the service combinations** (IS 800 Table 6),
    editable per project; it is reported beside the strength utilisation and fails a member in
    the PDF when exceeded, but the utilisation colours stay the strength value.
74. **Modal mass from loads: dead + 25 % live by default** (IS 1893-1 cl. 7.3.1), or a chosen
    case or combination; only downward −Y loads add mass. Old models (one "other" case) get no
    extra mass, so their frequencies are unchanged.
75. **STAAD: every LOAD n becomes case `LCn`, every LOAD COMBINATION combination `LCn`.**
    LOADTYPE sets the type; a combination with all factors ≤ 1 is read as serviceability (STAAD
    has no limit-state flag). The first plain `SELFWEIGHT Y -1` sets the self-weight case; later
    ones become line loads in their own cases. SRSS combinations and REPEAT LOAD are warned
    about and skipped.
76. **CSV: a `case` column, optional `cases` and `combinations` tables.** Without a cases
    table, case column values create cases with a type guessed from the name (DL, LL, WL, EL …);
    blank rows go to "Case 1". The combinations table is wide (one factor column per case),
    the form a spreadsheet produces.
77. **Breaking: results JSON version 2 and `--set` replace `--load-case`.** Importing one STAAD
    case no longer makes sense when all are kept; the full output nests each set under
    `results["case:…"|"combo:…"]` and adds the envelope, and `set` returns one set in the old
    flat shape.
78. **The scene rebuilds the load layer when cases are hidden and the results layer when the
    envelope is chosen** — both were missed at first (switching from the first combination to
    the envelope keeps the same base result); the e2e run caught it.
79. **The building-frame example now fails some members (15 of 36 at up to 1.10)** under the
    factored combinations. Its loads were service-level before; it was kept as an honest
    illustration of what factored combinations do rather than resized. *Superseded by 81.*
80. **Templates follow every row of IS 800:2007 Table 4 (cl. 5.3.3).** Strength: 1.5 DL +
    1.5 LL; 1.2 DL + 1.2 LL ± 0.6 WL (the row missing from 72); 1.2 DL + 1.2 LL ± 1.2 WL;
    1.5 DL ± 1.5 WL; 0.9 DL ± 1.5 WL (footnote 2: dead load relieving). The same with EL, which
    also matches IS 1893 (Part 1):2016 cl. 6.3.2.2. With several live cases, footnote 1 makes
    the leading one the case with the larger effect — that differs between members, so one
    combination is written per choice of leading case, the others taking the accompanying
    factor (1.05 in the 1.5 row and in the 0.6 WL row, 0.53 in the 1.2 WL row). The
    serviceability rows (DL + LL; DL + 0.8 LL ± 0.8 WL/EL; DL ± WL/EL) have equal leading and
    accompanying factors, so they are not expanded (that would only repeat combinations). WL
    and EL are never combined; each wind or seismic case is its own family with both signs.
    Without a live case the LL rows are dropped: 1.5 DL, 1.5 (DL ± WL) and 0.9 DL ± 1.5 WL
    bound them (the 1.2 DL ± 0.6 / 1.2 WL points lie inside that range of factors). The
    accidental (DL + LL + AL) and erection (DL + ER) rows are not generated: there are no case
    types for them, and users add them by hand. Combinations stored in files are not touched;
    only "Generate" writes the new set.
81. **Examples resized for the factored combinations, loads kept.** Building frame: the 6 m
    beams along X ISMB 400 → ISMB 450 (the 5 m beams along Z stay ISMB 400; the SHS 300×12
    custom columns are not checked by the IS 800 module, and their elastic stress is at most
    104 MPa, 0.46 of fy/γm0). Plane portal frame: columns ISMB 400 → ISMB 450. Two examples
    without combinations also failed and were resized: the braced frame's diagonals ISMC 150 →
    ISMC 200, and the pin-ended secondary beam ISMB 300 → ISMB 350. The 2D simple beam failed
    the span/300 deflection check of 73 under its one case (1.42); it is ISMB 450 now in the
    2D library too, which the 2D-equivalence suite compares live, so it still holds. A test
    checks every example passes, and that examples with combinations stay at or below 0.95.
    The heavier columns suggested for the building frame were not needed: none of its columns
    is near capacity.


### Redesign: engineering CAD look (branch `design/cad-look`)

The owner asked for FrameForge to stop looking AI-generated and to read as classic engineering
CAD software, clearly different from RCForge (cream calculation sheet, serif, rust / ochre /
olive) and SlopeForge (cool, colourful survey map). The owner was away and approved the
direction in advance, so these were decided here. Method: the unslop skill (audit → direction
→ nine passes) and Emil Kowalski's `pick-ui-library`, `emil-design-eng`, `review-animations`
and `fix-layout-shift` skills, read from their GitHub repositories.

82. **Audit (before, `docs/redesign/before/`).** Heavy slop by the unslop list:
    - Colour: Tailwind slate surfaces with sky-blue accent (#38bdf8 / #0369a1) on everything —
      active tool, active tab, active diagram, every "on" toggle, the logo tile, primary
      buttons and the toast — so nothing stood out; soft 24 px shadows on floating cards;
      `backdrop-filter: blur` glass on the viewer overlays.
    - Components: pill toggles (`border-radius: 999px`) for Deformed / Reactions / Loads /
      Supports / Labels / Grid / Utilisation; pill toasts; pill utilisation badges with white
      text on a hue (fails contrast on the amber end); 9–14 px radii on cards and dialogs;
      stat cards (Nodes 36, Members 63 …) as equal soft tiles.
    - Type: system-ui at 13 px with mixed weights (600 / 700 on tabs, badges, reactions);
      uppercase tracked `h4` section labels everywhere; numbers in the proportional face.
    - Layout: the top bar wrapped and scrolled sideways on a phone; text-only action buttons
      (Open Import Save Share PDF report Undo Redo Light Help) with no grouping; the phone
      panel was a fixed 42 vh block with a ▾ toggle; the status bar had no coordinates and
      did not say which load case was shown.
    - Colour safety: utilisation was a green → amber → red HSL ramp plus magenta, the classic
      red–green pair that deuteranopes cannot separate.
    - Motion: little, but `transition` defaults and blur glass on overlays.
83. **Direction.**
    - *Product:* a structural-analysis program in the browser for civil-engineering students
      and engineers — model frames, trusses, plates and solids, combine load cases, check
      steel to IS 800.
    - *Character:* exact, dense, workmanlike.
    - *World:* an analysis workstation — STAAD.Pro / SAP2000 / a CAD program on a graphite
      screen, viewports, command prompts, keycaps, a plotter's output.
    - *Moments:* the viewport (diagrams, contours, utilisation colours are the only rich
      colour) and the design table.
    - *Signature:* a CAD viewport caption in mono brackets in the top-left corner of the view,
      `[Iso] [Mz kN·m] [ULS 1.5 (D+L)]`, matched by a status bar with live X Y Z coordinates,
      units and the active result set.
84. **Libraries.** Picked with `pick-ui-library`:
    - **Base UI** (`@base-ui/react`) for unstyled primitives: Menubar / Menu (the File, Edit,
      View, Analysis, Help menus), Dialog (help, import, command palette), Tabs (side panel),
      Tooltip (every icon button) and **Drawer** for the phone bottom sheet. The brief named
      Vaul for the sheet "unless pick-ui-library argues otherwise", and it does: its pick for
      drawers is Base UI Drawer, which has snap points and swipe dismissal, and using it
      avoids a second primitive library (Vaul brings Radix Dialog). Base UI over Radix for
      the same reason, and because the skill picks it.
    - **cmdk** for the Ctrl/⌘ K command palette (its own pick). It is rendered as a plain
      `Command` inside our Base UI Dialog, not `Command.Dialog`.
    - **Sonner** for notifications, replacing the hand-made toasts (`notify()` keeps its
      signature, so no caller changed).
    - **lucide-react** for generic action icons (open, save, share, undo …), the unslop
      default set; the structural tools (node, member, plate, support, load) keep drawn
      glyphs on the same 24 px grid and 1.5 stroke, because no icon set has them.
    - **@fontsource/ibm-plex-sans** and **ibm-plex-mono**, latin subset, self-hosted: a
      technical sans for labels and a mono for every number, coordinate and result.
    - Native `<select>` is kept for the example, result-set, contour and form pickers rather
      than Base UI Select: it gives the phone's own picker, works with autofill and the
      keyboard everywhere, and option groups (18 examples in 6 groups) read well in it. It
      is styled square to match. Default shadcn and effect libraries were not used.
85. **Palette and surfaces.** One graphite ramp (#0b0c0d frame, #111214 bars, #17181b panels,
    #1e1f23 inputs, #131417 viewport) with 1 px hairlines: depth comes from surface steps, not
    shadows, and only floating things (menus, tooltips, dialogs, toasts) carry a neutral
    shadow. The light theme is a drafting-office grey (#e9eaed bars, #f3f3f5 panels, #f7f7f8
    viewport), not white paper, so it stays away from RCForge's cream sheet. Three text roles.
    Contrast, computed with the WCAG formula for each text role on each surface: primary
    ≥ 11.5:1 and secondary ≥ 7.2:1 in both themes; muted ≥ 4.86:1 (dark) and ≥ 5.03:1 (light);
    the orange ink ≥ 6.27:1 (dark) and ≥ 4.55:1 (light). Form-field outlines have their own
    colour at ≥ 3:1 against the panel (WCAG 1.4.11); panel hairlines are decorative. Radius is
    2 px everywhere, so nothing is a pill.
86. **One accent: safety orange** (#ff6a1a dark, #c24606 light, with a lighter / darker "ink"
    for text). It marks only the selection (viewport and tables), the active tool, the active
    tab and diagram (a 2 px bar, not a fill), warnings, analysis errors, the focus ring and
    failing members. Text on the accent: 6.79:1 dark, 5.03:1 light (the first light value,
    #d24d08, gave 4.37:1 and was darkened). Primary buttons use the primary text colour as a
    fill, as unslop suggests for dark themes; checkboxes and sliders are neutral. Signal red
    was not chosen because loads are drawn in a red-pink and red reads as "error". Hover in
    the viewport is white (black on light) instead of the former amber, a second orange.
87. **Viewport colours** carry meaning, so the viewport is the one place with several hues:
    loads and compression rose-red, reactions green, moments and axial tension blue, shear
    teal, deflected shape lilac, trusses steel blue, plates slate; each is ≥ 4.37:1 against
    the viewport in both themes. The moment colour moved off orange so the accent stays unique.
88. **Utilisation ramp, colour-blind safe.** The old green → amber → red HSL ramp with a magenta
    "fails" is the red–green pair deuteranopes cannot separate. It is now blue (0) → teal
    (0.5) → olive (0.8) → ochre (1.0), with luminance rising at every step (a unit test checks
    20 steps), so it reads by lightness alone; failing members are safety orange. On the dark
    viewport the stops are 3.8–9.9:1. In the light theme the viewport darkens the ramp by
    30 %, which lifts the ochre end from 2.95:1 to 3.28:1; the PDF report uses the ramp as is.
    Tables no longer put white text on the colour: a 9 px swatch sits next to the figure, and
    a failing ratio is set in the orange ink, so colour is never the only signal.
89. **Type.** IBM Plex Sans (400 / 500 / 600) for labels, IBM Plex Mono for numbers and
    coordinates outside tables (inputs, status bar, viewport caption and labels, legends,
    ratios, keycaps), tabular figures everywhere. Tables stay in Plex Sans with tabular
    figures: in mono the design table's text columns ("Buckling y-y + bending") were too wide
    for the panel. Section headings are 12 px semibold sentence case over a hairline, replacing
    the uppercase tracked labels. Latin subsets, self-hosted, with `size-adjust` /
    `ascent-override` fallbacks on Arial and Courier to soften the font swap.
90. **Layout.** A 40 px top bar: wordmark with a flat cube glyph (no tile), the menu bar, icon
    groups for file actions and history, the examples picker, the project name and, on the
    right, the command palette button with its keycap, theme and help. A 41 px vertical tool
    rail; tooltips show name, key and hint. Tool settings moved into a docked box at the
    viewport's top-left, shown only for tools that have settings, and the tool prompt moved to
    the status bar as a `>` command line (the pill over the canvas went). The side panel is
    400 px so its seven tabs fit one row at 11.5 px (measured: the tabs need 422 px at 12 px
    with 6 px padding); below 1100 px they wrap to two rows.
91. **Status bar:** prompt · X Y Z of the pointer on the working plane (snapped, three decimals,
    for any tool — the viewer reports it on every pointer move through a small external store,
    without re-rendering the scene) · counts · equations and δmax · the shown case or
    combination · units. The counts keep their wording because the e2e suite and users read
    them. On touch screens the coordinates are hidden (there is no hover position).
92. **Phone.** The side panel becomes a row of tabs above the status bar; a tab opens the panel
    as a Base UI Drawer bottom sheet. It is non-modal (the model above stays usable), snaps to
    half or full height, can be swiped down and has a close button. It docks above the tab bar
    instead of covering it and is clipped there, so the part a snap point pushes down takes no
    taps (the first version covered the tab bar; the e2e run caught it). The tab bar switches
    tabs while the sheet is open, so the sheet shows only a title and the content. Arriving at
    phone width starts with the sheet closed. The top bar keeps the menus, examples and
    palette; file actions, theme and help are reached through the menus there.
93. **Motion** (review-animations). Menus 140 ms and tooltips 125 ms on one strong ease-out from
    the trigger (`--transform-origin`), tooltips instant after the first; dialogs 200 ms; the
    sheet 400 ms on the iOS drawer curve; toasts are Sonner's own. The command palette opens
    and closes without animation, as a frequent keyboard action. No `transition: all`; hovers
    are colour changes gated by `(hover: hover) and (pointer: fine)`. Under
    `prefers-reduced-motion` only opacity changes remain.
94. **Bundle.** Base UI is the main cost, about 69 kB gzipped. cmdk, with the Radix Dialog it
    brings (about 21 kB gzipped together), loads the first time the palette opens, and the
    phone sheet component loads only at phone width. three.js, React and Base UI are separate
    chunks so an app update does not invalidate them. Measured with `vite build`: JavaScript
    on first load went from 328 kB to 414 kB gzipped (+26 %), plus 7 kB of CSS and the fonts.
95. **Command registry** (`src/ui3d/commands.ts`). One pure list of commands (id, group, label,
    keywords, shortcut, enabled, checked, run) builds the menu bar, the palette and the
    keyboard shortcuts, so an action appears in all three at once. It is unit tested in Node.
    New shortcuts: `Ctrl/⌘ K` (palette, also from inside a form field), `Ctrl/⌘ O` and
    `Ctrl/⌘ S`. The palette has its own filter (every typed word must match; label matches
    rank first): cmdk's default fuzzy match put "Save view as PNG" first for "envelope".
96. **Copy.** Short labels without trailing periods (`Examples`, `Commands`, `Type a command`);
    notifications state the result plainly; error toasts carry a mono `Error` prefix, so colour
    is not the only signal.
97. **Unsure, left for the owner.**
    - The light theme is complete but was tuned less than the dark one.
    - The panels (Properties, Tables, Load cases, Generate, Results, Design, Advanced) were
      restyled with CSS, not restructured; wide tables still scroll sideways, as before.
    - Native `<select>` stays for pickers (84), although the brief listed selects among the
      primitives to adopt.
    - The font fallback metrics were set by eye, not measured with the fix-layout-shift
      harness on a throttled connection.
    - Overlapping load labels in the 3D view predate the redesign and are not fixed here.
    - JavaScript on first load grew by about 86 kB gzipped (94).
    - The e2e suite was run in a cloud container whose Chromium build is older than the one
      the pinned Playwright expects (a symlink bridged the version folders); CI runs it with
      its own browser.
