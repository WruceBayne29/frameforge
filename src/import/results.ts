/**
 * Analysis results as plain JSON for other software (the JavaScript API and the command-line
 * analyser). Units: kN, m, kN·m, rad. See docs/IMPORT.md for the meaning of each field.
 */
import { analyzeProjectCases } from '../model3d/analysis';
import type { ProjectResults3D } from '../model3d/analysis';
import type { ResultSet3D } from '../model3d/cases';
import { projectCases, projectCombinations, resultSets } from '../model3d/cases';
import { ENVELOPE_FORCES } from '../solver3d';
import type { AnalysisResult3D, EnvelopeForce } from '../solver3d';
import type { LoadCase3D, LoadCombination3D, Project3D } from '../model3d/types';

export interface SectionForces {
  N: number;
  Vy: number;
  Vz: number;
  T: number;
  My: number;
  Mz: number;
}

/** Results of one load case or combination. */
export interface SetResultsJson {
  warnings: string[];
  maxDisplacement: number;
  appliedLoad: [number, number, number];
  equilibrium: [number, number, number, number, number, number];
  displacements: Record<
    string,
    { ux: number; uy: number; uz: number; rx: number; ry: number; rz: number }
  >;
  reactions: Record<
    string,
    { fx: number; fy: number; fz: number; mx: number; my: number; mz: number }
  >;
  members: Record<
    string,
    {
      length: number;
      /** Internal forces at the start (i) and end (j) of the member, local axes. */
      start: SectionForces;
      end: SectionForces;
      /** Forces the joints exert on the member ends, local axes: [Fx…Mz]_i, [Fx…Mz]_j. */
      endForces: number[];
      /**
       * `Nmax` / `Nmin`: algebraic largest and smallest axial force (tension positive). The
       * others: the signed value where the magnitude is largest.
       */
      max: {
        Nmax: number;
        Nmin: number;
        Vy: number;
        Vz: number;
        T: number;
        My: number;
        Mz: number;
        deflection: number;
      };
      stations?: Array<SectionForces & { x: number; u: number; v: number; w: number }>;
    }
  >;
  plates: Record<string, { maxVonMises: number }>;
  solids: Record<string, { maxVonMises: number }>;
}

/** Rounds away floating-point noise so the JSON stays readable (12 significant digits). */
const r = (v: number) => (v === 0 ? 0 : Number(v.toPrecision(12)));

function forces(s: {
  N: number;
  Vy: number;
  Vz: number;
  T: number;
  My: number;
  Mz: number;
}): SectionForces {
  return { N: r(s.N), Vy: r(s.Vy), Vz: r(s.Vz), T: r(s.T), My: r(s.My), Mz: r(s.Mz) };
}

/** The results of one case or combination as plain JSON. */
export function setResultsJson(
  result: AnalysisResult3D,
  options: { stations?: boolean } = {},
): SetResultsJson {
  const members: SetResultsJson['members'] = {};
  for (const [id, m] of Object.entries(result.members)) {
    const first = m.stations[0];
    const last = m.stations[m.stations.length - 1];
    members[id] = {
      length: r(m.length),
      start: forces(first),
      end: forces(last),
      endForces: m.endForces.map(r),
      max: {
        Nmax: r(m.maxAxial.value),
        Nmin: r(m.minAxial.value),
        Vy: r(m.maxAbsVy.value),
        Vz: r(m.maxAbsVz.value),
        T: r(m.maxAbsTorsion.value),
        My: r(m.maxAbsMy.value),
        Mz: r(m.maxAbsMz.value),
        deflection: r(m.maxAbsDeflection.value),
      },
    };
    if (options.stations) {
      members[id].stations = m.stations.map((s) => ({
        x: r(s.x),
        ...forces(s),
        u: r(s.u),
        v: r(s.v),
        w: r(s.w),
      }));
    }
  }
  const map = <T extends object>(o: Record<string, T>) =>
    Object.fromEntries(
      Object.entries(o).map(([k, v]) => [
        k,
        Object.fromEntries(Object.entries(v).map(([kk, vv]) => [kk, r(vv as number)])),
      ]),
    );
  return {
    warnings: [...result.warnings],
    maxDisplacement: r(result.maxDisplacement),
    appliedLoad: result.appliedLoad.map(r) as [number, number, number],
    equilibrium: result.equilibrium.map(r) as SetResultsJson['equilibrium'],
    displacements: map(result.displacements) as SetResultsJson['displacements'],
    reactions: map(result.reactions) as SetResultsJson['reactions'],
    members,
    plates: Object.fromEntries(
      Object.entries(result.plates).map(([id, p]) => [id, { maxVonMises: r(p.maxVonMises) }]),
    ),
    solids: Object.fromEntries(
      Object.entries(result.solids).map(([id, s]) => [id, { maxVonMises: r(s.maxVonMises) }]),
    ),
  };
}

export interface ResultsHeader {
  format: 'frameforge-results';
  version: 2;
  units: { force: 'kN'; length: 'm'; moment: 'kN·m'; rotation: 'rad'; stress: 'kN/m²' };
  model: {
    name: string;
    plane: boolean;
    nodes: number;
    members: number;
    plates: number;
    solids: number;
    cases: number;
    combinations: number;
  };
}

export interface EnvelopeExtremeJson {
  value: number;
  x: number;
  /** Key of the case or combination that gives it. */
  set: string;
}

/** Largest (max) and smallest (min) values over the enveloped combinations. */
export interface EnvelopeJson {
  /** Keys of the enveloped sets (every combination, or every case when there are none). */
  sets: string[];
  members: Record<
    string,
    {
      length: number;
      max: Record<EnvelopeForce, EnvelopeExtremeJson>;
      min: Record<EnvelopeForce, EnvelopeExtremeJson>;
      stations?: Array<{ x: number; max: SectionForces; min: SectionForces }>;
    }
  >;
  reactions: Record<
    string,
    {
      max: Record<ReactionKey, number>;
      min: Record<ReactionKey, number>;
      maxSet: Record<ReactionKey, string>;
      minSet: Record<ReactionKey, string>;
    }
  >;
}

type ReactionKey = 'fx' | 'fy' | 'fz' | 'mx' | 'my' | 'mz';

/** Every case, every combination and the envelope. */
export interface AllResultsJson extends ResultsHeader {
  loadCases: LoadCase3D[];
  loadCombinations: LoadCombination3D[];
  /** By key: `case:<id>` or `combo:<id>`. */
  results: Record<string, SetResultsJson & { name: string; kind: 'case' | 'combination' }>;
  envelope: EnvelopeJson;
}

/** One selected case, combination or the envelope. */
export type SelectedResultsJson =
  | (ResultsHeader & {
      set: { key: string; name: string; kind: 'case' | 'combination' };
    } & SetResultsJson)
  | (ResultsHeader & {
      set: { key: 'envelope'; name: string; kind: 'envelope' };
      envelope: EnvelopeJson;
    });

export type ResultsJson = AllResultsJson | SelectedResultsJson;

export interface ResultsOptions {
  /** Include internal forces along every member (and along the envelope). */
  stations?: boolean;
  /**
   * Return only one set: `case:<id>`, `combo:<id>`, a bare case or combination id or name,
   * or `envelope`.
   */
  set?: string;
}

function header(project: Project3D): ResultsHeader {
  return {
    format: 'frameforge-results',
    version: 2,
    units: { force: 'kN', length: 'm', moment: 'kN·m', rotation: 'rad', stress: 'kN/m²' },
    model: {
      name: project.name,
      plane: project.plane === 'XY',
      nodes: project.nodes.length,
      members: project.members.length,
      plates: project.plates.length,
      solids: project.solids.length,
      cases: projectCases(project).length,
      combinations: projectCombinations(project).length,
    },
  };
}

function envelopeJson(all: ProjectResults3D, stations: boolean): EnvelopeJson {
  const key = (k: number) => all.envelopeKeys[k];
  const members: EnvelopeJson['members'] = {};
  for (const [id, m] of Object.entries(all.envelope.members)) {
    const ext = (e: (typeof m)['max']) =>
      Object.fromEntries(
        ENVELOPE_FORCES.map((f) => [f, { value: r(e[f].value), x: r(e[f].x), set: key(e[f].set) }]),
      ) as Record<EnvelopeForce, EnvelopeExtremeJson>;
    members[id] = { length: r(m.length), max: ext(m.max), min: ext(m.min) };
    if (stations) {
      members[id].stations = m.stations.map((s) => ({
        x: r(s.x),
        max: forces(s.max),
        min: forces(s.min),
      }));
    }
  }
  const reactions: EnvelopeJson['reactions'] = {};
  const keys: ReactionKey[] = ['fx', 'fy', 'fz', 'mx', 'my', 'mz'];
  for (const [node, e] of Object.entries(all.envelope.reactions)) {
    reactions[node] = {
      max: Object.fromEntries(keys.map((k) => [k, r(e.max[k])])) as Record<ReactionKey, number>,
      min: Object.fromEntries(keys.map((k) => [k, r(e.min[k])])) as Record<ReactionKey, number>,
      maxSet: Object.fromEntries(keys.map((k) => [k, key(e.maxSet[k])])) as Record<
        ReactionKey,
        string
      >,
      minSet: Object.fromEntries(keys.map((k) => [k, key(e.minSet[k])])) as Record<
        ReactionKey,
        string
      >,
    };
  }
  return { sets: [...all.envelopeKeys], members, reactions };
}

/**
 * The key of the set `name` picks: a key (`case:DL`, `combo:U1`), `envelope`, or a bare
 * id or name of a case or combination (ids first). Undefined when nothing matches.
 */
export function findResultSet(project: Project3D, name: string): string | undefined {
  const t = name.trim();
  if (t.toLowerCase() === 'envelope') return 'envelope';
  const sets = resultSets(project);
  return (
    sets.find((s) => s.key === t)?.key ??
    sets.find((s) => s.id === t)?.key ??
    sets.find((s) => s.name.toLowerCase() === t.toLowerCase())?.key
  );
}

/** Results JSON of every set, or of the one `options.set` names. */
export function projectResultsJson(
  project: Project3D,
  all: ProjectResults3D,
  options: ResultsOptions = {},
): ResultsJson {
  const stations = options.stations === true;
  if (options.set !== undefined) {
    const key = findResultSet(project, options.set);
    if (!key) throw new Error(`No load case or combination is called "${options.set}".`);
    if (key === 'envelope') {
      return {
        ...header(project),
        set: { key: 'envelope', name: 'Envelope', kind: 'envelope' },
        envelope: envelopeJson(all, stations),
      };
    }
    const set = all.sets.find((s) => s.key === key) as ResultSet3D;
    return {
      ...header(project),
      set: { key, name: set.name, kind: set.kind },
      ...setResultsJson(all.results[key], { stations }),
    };
  }
  const results: AllResultsJson['results'] = {};
  for (const set of all.sets) {
    results[set.key] = {
      name: set.name,
      kind: set.kind,
      ...setResultsJson(all.results[set.key], { stations }),
    };
  }
  return {
    ...header(project),
    loadCases: projectCases(project).map((c) => ({ ...c })),
    loadCombinations: projectCombinations(project).map((c) => ({
      ...c,
      factors: { ...c.factors },
    })),
    results,
    envelope: envelopeJson(all, stations),
  };
}

/**
 * Analyses a project (every case, combination and the envelope) and returns the results
 * JSON. Throws `SolverError` like the solver, or an `Error` for an unknown `options.set`.
 */
export function analyzeToJson(project: Project3D, options: ResultsOptions = {}): ResultsJson {
  return projectResultsJson(project, analyzeProjectCases(project), options);
}
