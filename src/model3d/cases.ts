/**
 * Load cases and load combinations of a project.
 *
 * Every load belongs to one primary case (`load.case`, default the first case). A project
 * written before load cases existed has none stored; it behaves as one case, "Case 1", with
 * every load and the self-weight in it, and no combinations. Combinations are linear:
 * Σ factor × case.
 *
 * `generateCombinations` writes the limit-state combinations of IS 800:2007 Table 4
 * (cl. 5.3.3, partial safety factors for loads γf) from the case types:
 *
 *  - Strength:
 *      1.5 DL + 1.5 LL(leading) + 1.05 LL(accompanying)
 *      1.2 DL + 1.2 LL(leading) + 1.05 LL(accompanying) ± 0.6 WL
 *      1.2 DL + 1.2 LL(leading) + 0.53 LL(accompanying) ± 1.2 WL
 *      1.5 DL ± 1.5 WL        0.9 DL ± 1.5 WL (Table 4 footnote 2: dead load relieving)
 *    and the same with EL in place of WL. The earthquake forms 1.2 (DL + LL ± EL),
 *    1.5 (DL ± EL) and 0.9 DL ± 1.5 EL are also those of IS 1893 (Part 1):2016 cl. 6.3.2.2.
 *  - Serviceability:
 *      DL + LL    DL + 0.8 LL ± 0.8 WL/EL    DL ± WL/EL
 *
 * All dead cases act together as DL. With one live case, it is LL. With several, Table 4
 * footnote 1 makes the leading live load the one with the larger effect, which differs from
 * member to member, so one strength combination is written per choice of leading case (the
 * others take the accompanying factor). The serviceability factors on leading and
 * accompanying live loads are equal, so those combinations take all live cases together.
 * Each wind or seismic case is a separate lateral action, taken with both signs and never
 * with another lateral case. Without a live case the rows with LL are left out (1.5 DL,
 * 1.5 (DL ± WL) and 0.9 DL ± 1.5 WL bound them). Cases of type "other" are left out of the
 * templates (and reported in `notes`); there are no case types for the accidental (DL + LL +
 * AL) and erection (DL + ER) rows of Table 4.
 */
import type {
  CombinationKind,
  LoadCase3D,
  LoadCaseType,
  LoadCombination3D,
  Project3D,
  ProjectLoad3D,
  ProjectMass3D,
} from './types';
import { GRAVITY } from './types';
import { nextId } from './ids';

/** The single case of a project saved before load cases existed. */
export const DEFAULT_CASE: LoadCase3D = { id: 'C1', name: 'Case 1', type: 'other' };

export const CASE_TYPES: readonly LoadCaseType[] = ['dead', 'live', 'wind', 'seismic', 'other'];

export const CASE_TYPE_LABELS: Record<LoadCaseType, string> = {
  dead: 'Dead',
  live: 'Live',
  wind: 'Wind',
  seismic: 'Seismic',
  other: 'Other',
};

/** Short code used in combination names when a case has no name of its own. */
const CASE_TYPE_CODES: Record<LoadCaseType, string> = {
  dead: 'DL',
  live: 'LL',
  wind: 'WL',
  seismic: 'EL',
  other: 'OL',
};

/** The project's load cases (one default case when none are stored). */
export function projectCases(project: Pick<Project3D, 'loadCases'>): LoadCase3D[] {
  return project.loadCases && project.loadCases.length > 0 ? project.loadCases : [DEFAULT_CASE];
}

export function projectCombinations(project: Pick<Project3D, 'combinations'>): LoadCombination3D[] {
  return project.combinations ?? [];
}

/** Id of the case a load belongs to: its own, if that case exists, else the first case. */
export function caseOf(project: Pick<Project3D, 'loadCases'>, load: ProjectLoad3D): string {
  const cases = projectCases(project);
  return load.case && cases.some((c) => c.id === load.case) ? load.case : cases[0].id;
}

/** The case the self-weight belongs to: the chosen one, else the first dead case, else the first. */
export function selfWeightCaseOf(project: Pick<Project3D, 'loadCases' | 'selfWeightCase'>): string {
  const cases = projectCases(project);
  if (project.selfWeightCase && cases.some((c) => c.id === project.selfWeightCase)) {
    return project.selfWeightCase;
  }
  return (cases.find((c) => c.type === 'dead') ?? cases[0]).id;
}

/** The loads of one case. */
export function loadsOfCase(project: Project3D, caseId: string): ProjectLoad3D[] {
  return project.loads.filter((load) => caseOf(project, load) === caseId);
}

/**
 * A set of results the user can look at or design for: one primary case, or one combination.
 * `factors` gives the factor on every case (a case set has 1 on itself).
 */
export interface ResultSet3D {
  key: string;
  kind: 'case' | 'combination';
  id: string;
  name: string;
  /** Strength / serviceability for combinations; undefined for a case. */
  limit?: CombinationKind;
  factors: Record<string, number>;
}

export function caseSetKey(id: string): string {
  return `case:${id}`;
}

export function combinationSetKey(id: string): string {
  return `combo:${id}`;
}

/** Every case and every combination as result sets, cases first. */
export function resultSets(project: Project3D): ResultSet3D[] {
  const cases: ResultSet3D[] = projectCases(project).map((c) => ({
    key: caseSetKey(c.id),
    kind: 'case',
    id: c.id,
    name: c.name,
    factors: { [c.id]: 1 },
  }));
  const ids = new Set(projectCases(project).map((c) => c.id));
  const combos: ResultSet3D[] = projectCombinations(project).map((c) => ({
    key: combinationSetKey(c.id),
    kind: 'combination',
    id: c.id,
    name: c.name,
    limit: c.kind,
    factors: Object.fromEntries(Object.entries(c.factors).filter(([id]) => ids.has(id))),
  }));
  return [...cases, ...combos];
}

/**
 * Sets the design check runs on: the strength combinations, or every primary case when there
 * are none (a one-case project is designed for its loads as they are, like before).
 */
export function strengthSets(project: Project3D): ResultSet3D[] {
  const sets = resultSets(project);
  const strength = sets.filter((s) => s.limit === 'strength');
  return strength.length > 0 ? strength : sets.filter((s) => s.kind === 'case');
}

/** Sets the deflection check runs on: the service combinations, or every case when there are none. */
export function serviceSets(project: Project3D): ResultSet3D[] {
  const sets = resultSets(project);
  const service = sets.filter((s) => s.limit === 'service');
  return service.length > 0 ? service : sets.filter((s) => s.kind === 'case');
}

/** Sets the envelope covers: every combination, or every case when there are none. */
export function envelopeSets(project: Project3D): ResultSet3D[] {
  const sets = resultSets(project);
  const combos = sets.filter((s) => s.kind === 'combination');
  return combos.length > 0 ? combos : sets.filter((s) => s.kind === 'case');
}

/** Human-readable formula of a combination, e.g. "1.2 DL + 1.2 LL − 1.2 WLx". */
export function combinationFormula(project: Project3D, factors: Record<string, number>): string {
  const parts: string[] = [];
  for (const c of projectCases(project)) {
    const f = factors[c.id];
    if (!f) continue;
    const size = Math.abs(f);
    const term = `${size === 1 ? '' : `${+size.toPrecision(4)} `}${c.name}`;
    parts.push(parts.length === 0 ? (f < 0 ? `−${term}` : term) : `${f < 0 ? '−' : '+'} ${term}`);
  }
  return parts.length > 0 ? parts.join(' ') : '(empty)';
}

export interface GeneratedCombinations {
  combinations: LoadCombination3D[];
  /** Why some cases were left out, or why nothing could be generated. */
  notes: string[];
}

const round = (v: number) => Math.round(v * 1e6) / 1e6;

/**
 * The IS 800:2007 Table 4 (cl. 5.3.3) limit-state combinations for the project's cases (see
 * the module comment). Ids are U1, U2, … (strength) and S1, S2, … (serviceability).
 */
export function generateCombinations(cases: LoadCase3D[]): GeneratedCombinations {
  const of = (type: LoadCaseType) => cases.filter((c) => c.type === type);
  const dead = of('dead');
  const live = of('live');
  const lateral = [...of('wind'), ...of('seismic')];
  const notes: string[] = [];
  const other = of('other');
  if (other.length > 0) {
    notes.push(
      `Cases of type "Other" are not in the generated combinations: ${other.map((c) => c.name).join(', ')}. ` +
        'Add them to combinations by hand, or change their type.',
    );
  }
  if (dead.length === 0) {
    notes.push('The templates need at least one Dead case.');
    return { combinations: [], notes };
  }
  const group = (list: LoadCase3D[], fallback: string) =>
    list.length === 1 ? list[0].name : list.length > 1 ? fallback : '';
  const D = group(dead, 'DL');
  const L = group(live, 'LL');

  const out: LoadCombination3D[] = [];
  let strength = 0;
  let service = 0;
  const add = (kind: CombinationKind, name: string, parts: Array<[LoadCase3D[], number]>) => {
    const factors: Record<string, number> = {};
    for (const [list, f] of parts)
      for (const c of list) factors[c.id] = round((factors[c.id] ?? 0) + f);
    const id = kind === 'strength' ? `U${++strength}` : `S${++service}`;
    out.push({ id, name, kind, factors });
  };

  /**
   * Each choice of leading live case: the leading case, the accompanying ones and how their
   * term reads ("" when there are none). One entry with every live case when there is one.
   */
  const leading = live.map((lead) => {
    const rest = live.filter((c) => c !== lead);
    const names = rest.map((c) => c.name).join(' + ');
    return { lead: [lead], rest, acc: rest.length > 1 ? `(${names})` : names };
  });
  const withAcc = (name: string, factor: number, acc: string) =>
    acc ? `${name} + ${factor} ${acc}` : name;

  // Strength.
  if (live.length > 0) {
    for (const { lead, rest, acc } of leading)
      add('strength', withAcc(`1.5 (${D} + ${lead[0].name})`, 1.05, acc), [
        [dead, 1.5],
        [lead, 1.5],
        [rest, 1.05],
      ]);
  } else add('strength', `1.5 ${D}`, [[dead, 1.5]]);
  for (const x of lateral) {
    for (const sign of [1, -1]) {
      const s = sign > 0 ? '+' : '−';
      for (const { lead, rest, acc } of leading)
        add(
          'strength',
          `${withAcc(`1.2 (${D} + ${lead[0].name})`, 1.05, acc)} ${s} 0.6 ${x.name}`,
          [
            [dead, 1.2],
            [lead, 1.2],
            [rest, 1.05],
            [[x], 0.6 * sign],
          ],
        );
      for (const { lead, rest, acc } of leading)
        add('strength', withAcc(`1.2 (${D} + ${lead[0].name} ${s} ${x.name})`, 0.53, acc), [
          [dead, 1.2],
          [lead, 1.2],
          [rest, 0.53],
          [[x], 1.2 * sign],
        ]);
      add('strength', `1.5 (${D} ${s} ${x.name})`, [
        [dead, 1.5],
        [[x], 1.5 * sign],
      ]);
      add('strength', `0.9 ${D} ${s} 1.5 ${x.name}`, [
        [dead, 0.9],
        [[x], 1.5 * sign],
      ]);
    }
  }
  // Serviceability.
  if (live.length > 0)
    add('service', `${D} + ${L}`, [
      [dead, 1],
      [live, 1],
    ]);
  else add('service', D, [[dead, 1]]);
  for (const x of lateral) {
    for (const sign of [1, -1]) {
      const s = sign > 0 ? '+' : '−';
      if (live.length > 0) {
        add('service', `${D} + 0.8 ${L} ${s} 0.8 ${x.name}`, [
          [dead, 1],
          [live, 0.8],
          [[x], 0.8 * sign],
        ]);
      }
      add('service', `${D} ${s} ${x.name}`, [
        [dead, 1],
        [[x], sign],
      ]);
    }
  }
  return { combinations: out, notes };
}

/** A new, unused case id based on the type code (DL, LL2, WL3, …). */
export function newCaseId(project: Project3D, type: LoadCaseType): string {
  const taken = new Set(projectCases(project).map((c) => c.id));
  const code = CASE_TYPE_CODES[type];
  if (!taken.has(code)) return code;
  for (let k = 2; ; k++) if (!taken.has(`${code}${k}`)) return `${code}${k}`;
}

/** Stores the implicit default case, so it can be edited. */
function withCases(project: Project3D): Project3D {
  return project.loadCases && project.loadCases.length > 0
    ? project
    : { ...project, loadCases: [{ ...DEFAULT_CASE }] };
}

export function addLoadCase(
  project: Project3D,
  type: LoadCaseType = 'live',
  name?: string,
): { project: Project3D; id: string } {
  const base = withCases(project);
  const id = newCaseId(base, type);
  const sameType = projectCases(base).filter((c) => c.type === type).length;
  const label = name ?? `${CASE_TYPE_LABELS[type]}${sameType > 0 ? ` ${sameType + 1}` : ''}`;
  return {
    project: { ...base, loadCases: [...(base.loadCases ?? []), { id, name: label, type }] },
    id,
  };
}

export function updateLoadCase(
  project: Project3D,
  id: string,
  patch: Partial<Pick<LoadCase3D, 'name' | 'type'>>,
): Project3D {
  const base = withCases(project);
  return {
    ...base,
    loadCases: (base.loadCases ?? []).map((c) => (c.id === id ? { ...c, ...patch } : c)),
  };
}

/**
 * Deletes a case with its loads, and drops it from every combination. The last case cannot
 * be deleted (the project is returned unchanged).
 */
export function deleteLoadCase(project: Project3D, id: string): Project3D {
  const cases = projectCases(project);
  if (cases.length <= 1 || !cases.some((c) => c.id === id)) return project;
  const remaining = cases.filter((c) => c.id !== id);
  const next: Project3D = {
    ...project,
    loadCases: remaining,
    loads: project.loads.filter((load) => caseOf(project, load) !== id),
    combinations: projectCombinations(project).map((c) => {
      const factors = { ...c.factors };
      delete factors[id];
      return { ...c, factors };
    }),
  };
  // Loads that relied on "first case" keep their case explicit.
  next.loads = next.loads.map((load) => ({ ...load, case: caseOf(project, load) }));
  if (project.selfWeightCase === id) delete next.selfWeightCase;
  if (project.modalMass === id) delete next.modalMass;
  return next;
}

/** Moves loads to a case. */
export function assignLoadsToCase(
  project: Project3D,
  loadIds: string[],
  caseId: string,
): Project3D {
  const ids = new Set(loadIds);
  const base = withCases(project);
  if (!projectCases(base).some((c) => c.id === caseId)) return project;
  return {
    ...base,
    loads: base.loads.map((load) => (ids.has(load.id) ? { ...load, case: caseId } : load)),
  };
}

export function addCombination(
  project: Project3D,
  kind: CombinationKind = 'strength',
): { project: Project3D; id: string } {
  const combos = projectCombinations(project);
  const id = nextId(
    kind === 'strength' ? 'U' : 'S',
    combos.map((c) => c.id),
  );
  const cases = projectCases(project);
  const factors: Record<string, number> = Object.fromEntries(
    cases.map((c) => [c.id, kind === 'strength' ? 1.5 : 1]),
  );
  const name = combinationFormula(project, factors);
  return { project: { ...project, combinations: [...combos, { id, name, kind, factors }] }, id };
}

export function updateCombination(
  project: Project3D,
  id: string,
  patch: Partial<Omit<LoadCombination3D, 'id'>>,
): Project3D {
  return {
    ...project,
    combinations: projectCombinations(project).map((c) => (c.id === id ? { ...c, ...patch } : c)),
  };
}

export function deleteCombination(project: Project3D, id: string): Project3D {
  const next = {
    ...project,
    combinations: projectCombinations(project).filter((c) => c.id !== id),
  };
  if (project.modalMass === id) delete next.modalMass;
  return next;
}

/** Replaces the combinations with the generated IS 800:2007 Table 4 set. */
export function applyCombinationTemplate(project: Project3D): {
  project: Project3D;
  notes: string[];
} {
  const { combinations, notes } = generateCombinations(projectCases(project));
  if (combinations.length === 0) return { project, notes };
  const next = { ...withCases(project), combinations };
  if (project.modalMass && !resultSets(next).some((s) => s.id === project.modalMass)) {
    delete next.modalMass;
  }
  return { project: next, notes };
}

/** Factors on each case of the modal mass source (see `Project3D.modalMass`). */
export function modalMassFactors(project: Project3D): Record<string, number> {
  const chosen = resultSets(project).find((s) => s.id === project.modalMass);
  if (chosen) return chosen.factors;
  const factors: Record<string, number> = {};
  for (const c of projectCases(project)) {
    if (c.type === 'dead') factors[c.id] = 1;
    else if (c.type === 'live') factors[c.id] = 0.25;
  }
  return factors;
}

/**
 * Nodal masses (t) from the gravity loads of the modal mass source: downward (−Y) nodal
 * forces, global-Y line loads on members (half to each end, over the loaded length) and
 * global-Y / normal pressures on plates (a quarter to each corner) become load / g. Upward
 * and horizontal loads add no mass.
 */
export function loadMasses(project: Project3D): ProjectMass3D[] {
  const factors = modalMassFactors(project);
  const mass = new Map<string, number>();
  const add = (node: string, value: number) => {
    if (value > 0) mass.set(node, (mass.get(node) ?? 0) + value);
  };
  const pos = new Map(project.nodes.map((n) => [n.id, n]));
  const memberLength = (id: string) => {
    const m = project.members.find((x) => x.id === id);
    const a = m && pos.get(m.i);
    const b = m && pos.get(m.j);
    return m && a && b ? { m, L: Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) } : null;
  };
  const plateArea = (id: string) => {
    const p = project.plates.find((x) => x.id === id);
    if (!p) return null;
    const c = p.nodes.map((n) => pos.get(n));
    if (c.some((x) => !x)) return null;
    const [a, b, cc, d] = c as Array<{ x: number; y: number; z: number }>;
    // Area of the quadrilateral from the cross product of its diagonals.
    const d1 = [cc.x - a.x, cc.y - a.y, cc.z - a.z];
    const d2 = [d.x - b.x, d.y - b.y, d.z - b.z];
    const cross = [
      d1[1] * d2[2] - d1[2] * d2[1],
      d1[2] * d2[0] - d1[0] * d2[2],
      d1[0] * d2[1] - d1[1] * d2[0],
    ];
    return { p, area: Math.hypot(cross[0], cross[1], cross[2]) / 2, ny: Math.abs(cross[1]) / 2 };
  };
  for (const load of project.loads) {
    const f = factors[caseOf(project, load)] ?? 0;
    if (f === 0) continue;
    switch (load.kind) {
      case 'nodal':
        for (const n of load.nodes) add(n, (-f * load.fy) / GRAVITY);
        break;
      case 'distributed':
        if (load.direction !== 'globalY') break;
        for (const id of load.members) {
          const info = memberLength(id);
          if (!info) continue;
          const a = load.a ?? 0;
          const b = load.b ?? info.L;
          const total =
            (-f * ((load.w1 + (load.w2 ?? load.w1)) / 2) * Math.max(0, b - a)) / GRAVITY;
          add(info.m.i, total / 2);
          add(info.m.j, total / 2);
        }
        break;
      case 'point':
        if (load.direction !== 'globalY') break;
        for (const id of load.members) {
          const info = memberLength(id);
          if (!info || info.L <= 0) continue;
          const total = (-f * load.P) / GRAVITY;
          add(info.m.i, (total * (info.L - load.a)) / info.L);
          add(info.m.j, (total * load.a) / info.L);
        }
        break;
      case 'pressure':
        for (const id of load.plates) {
          const info = plateArea(id);
          if (!info) continue;
          // globalY: per unit plan area; localZ: along the normal, its vertical part.
          const vertical =
            load.direction === 'globalY' ? info.area : load.direction === 'localZ' ? info.ny : 0;
          const total = (-f * load.p * vertical) / GRAVITY;
          for (const n of info.p.nodes) add(n, total / 4);
        }
        break;
      default:
        break;
    }
  }
  return [...mass.entries()].map(([node, value]) => ({ node, mass: value }));
}

/** Factor of every case in a set (0 for cases left out), in the project's case order. */
export function factorVector(project: Project3D, factors: Record<string, number>): number[] {
  return projectCases(project).map((c) => factors[c.id] ?? 0);
}
