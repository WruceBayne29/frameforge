/**
 * Several load cases on one structure, load combinations and envelopes.
 *
 * The stiffness does not depend on the loads, so it is assembled and factorised once
 * (`SkylineMatrix`), and every primary case is one more forward / back substitution.
 * Combinations are linear superposition: the displacements are u = Σ fᵢ·uᵢ, and reactions,
 * the applied load and the equilibrium check are the same sums of the case values. Member
 * diagrams are recovered from u with the member's own combined (factored) loads, so the
 * sections at load discontinuities and points of zero shear of the combination are exact;
 * plate and solid stresses depend on the displacements only and are recovered from u.
 *
 * An envelope takes the largest and smallest of N, Vy, Vz, T, My, Mz along every member over
 * a list of results, evaluated at every section any of them uses, and of every reaction
 * component.
 */
import {
  factorSystem,
  pickDofs,
  prepareSystem,
  segmentsOf,
  solveSystem,
  systemResult,
} from './analyze';
import type { Placed, System3D } from './analyze';
import { SolverError } from './errors';
import { lineElement, lineForcesAt, lineResult } from './line';
import type { LineElement } from './line';
import { plateResult } from './plate';
import { solidResult } from './solid';
import type {
  AnalysisOptions3D,
  AnalysisResult3D,
  Load3D,
  MemberLoad3D,
  NodeDisplacement3D,
  Reaction3D,
  StructureModel3D,
  Vec3,
} from './types';

/** One solved load set (a case or a combination) with what its envelope needs. */
export interface SolvedSet3D {
  result: AnalysisResult3D;
  /** Global displacement vector. */
  u: Float64Array;
  /** Line elements carrying this set's member loads, in the order of the model's members. */
  lines: Placed<LineElement>[];
}

export interface CaseAnalysis3D {
  cases: SolvedSet3D[];
  combinations: SolvedSet3D[];
}

/** A load with every magnitude multiplied by `factor`. */
export function scaleLoad3D(load: Load3D, factor: number): Load3D {
  switch (load.kind) {
    case 'nodal':
      return {
        ...load,
        fx: (load.fx ?? 0) * factor,
        fy: (load.fy ?? 0) * factor,
        fz: (load.fz ?? 0) * factor,
        mx: (load.mx ?? 0) * factor,
        my: (load.my ?? 0) * factor,
        mz: (load.mz ?? 0) * factor,
      };
    case 'distributed':
      return {
        ...load,
        w1: load.w1 * factor,
        ...(load.w2 !== undefined ? { w2: load.w2 * factor } : {}),
      };
    case 'point':
      return { ...load, P: load.P * factor };
    case 'moment':
      return { ...load, M: load.M * factor };
    case 'pressure':
      return { ...load, p: load.p * factor };
    case 'platePoint':
      return { ...load, P: load.P * factor };
    case 'face':
      return { ...load, p: load.p * factor };
    case 'selfWeight':
      return { ...load, factor: load.factor * factor };
  }
}

/** The loads of a combination: every case's loads scaled by its factor (zero factors left out). */
export function combineLoads3D(cases: Load3D[][], factors: number[]): Load3D[] {
  const out: Load3D[] = [];
  cases.forEach((loads, i) => {
    const f = factors[i] ?? 0;
    if (f !== 0) for (const load of loads) out.push(scaleLoad3D(load, f));
  });
  return out;
}

const GLOBAL = ['globalX', 'globalY', 'globalZ'] as const;

/** Line elements of the base system rebuilt with other member loads (same DOF numbering). */
function linesWithLoads(sys: System3D, loads: Load3D[]): Placed<LineElement>[] {
  const byMember = new Map<string, MemberLoad3D[]>();
  const gravity: Vec3 = [0, 0, 0];
  for (const load of loads) {
    if (load.kind === 'selfWeight') gravity[GLOBAL.indexOf(load.direction)] += load.factor;
    else if (load.kind === 'distributed' || load.kind === 'point' || load.kind === 'moment') {
      const list = byMember.get(load.member);
      if (list) list.push(load);
      else byMember.set(load.member, [load]);
    }
  }
  return sys.lines.map(({ el, dofs }) => ({
    el: lineElement(
      el.member,
      sys.position(el.member.i),
      sys.position(el.member.j),
      byMember.get(el.member.id) ?? [],
      gravity,
    ),
    dofs,
  }));
}

function sameNumbering(a: System3D, b: System3D): boolean {
  if (a.neq !== b.neq) return false;
  for (let e = 0; e < a.neq; e++) if (a.dofOfEquation[e] !== b.dofOfEquation[e]) return false;
  return true;
}

/**
 * Analyses one structure (`model`, whose own `loads` are ignored) under several primary load
 * cases and combinations of them. `combinations[k][i]` is the factor of case i in combination
 * k. Throws `SolverError` like `analyze3d`; a case whose loads push on a mechanism is an error.
 */
export function analyze3dCases(
  model: StructureModel3D,
  cases: Load3D[][],
  combinations: number[][] = [],
  options: AnalysisOptions3D = {},
): CaseAnalysis3D {
  if (cases.length === 0)
    throw new SolverError('INVALID_MODEL', 'At least one load case is needed.');
  /** Runs `work` for case i, tagging a solver error with the case. */
  const forCase = <T>(i: number, work: () => T): T => {
    try {
      return work();
    } catch (e) {
      if (!(e instanceof SolverError) || e.caseIndex !== undefined) throw e;
      throw new SolverError(e.code, e.message, {
        nodeId: e.nodeId,
        memberId: e.memberId,
        caseIndex: i,
      });
    }
  };
  const systems = cases.map((loads, i) => forCase(i, () => prepareSystem({ ...model, loads })));
  const base = systems[0];
  for (const sys of systems) {
    if (!sameNumbering(base, sys)) {
      // Cannot happen: numbering depends on the elements and supports only.
      throw new SolverError('INVALID_MODEL', 'Load cases changed the equation numbering.');
    }
  }
  const factored = factorSystem(base);
  const solved: SolvedSet3D[] = systems.map((sys, i) =>
    forCase(i, () => {
      const u = solveSystem(sys, factored);
      return { result: systemResult(sys, u, factored.held, options), u, lines: sys.lines };
    }),
  );

  const segments = segmentsOf(options);
  const combined = combinations.map((factors) => {
    const u = new Float64Array(base.ndof);
    solved.forEach((s, i) => {
      const f = factors[i] ?? 0;
      if (f !== 0) for (let d = 0; d < u.length; d++) u[d] += f * s.u[d];
    });
    const lines = linesWithLoads(base, combineLoads3D(cases, factors));
    const result = superpose(
      base,
      solved.map((s) => s.result),
      factors,
      u,
      lines,
      segments,
    );
    return { result, u, lines };
  });
  return { cases: solved, combinations: combined };
}

const R_KEYS = ['fx', 'fy', 'fz', 'mx', 'my', 'mz'] as const;

/** A combination's results from its displacements, its member loads and the case results. */
function superpose(
  sys: System3D,
  cases: AnalysisResult3D[],
  factors: number[],
  u: Float64Array,
  lines: Placed<LineElement>[],
  segments: number,
): AnalysisResult3D {
  const sum = (pick: (r: AnalysisResult3D) => number) =>
    cases.reduce((total, r, i) => total + (factors[i] ?? 0) * pick(r), 0);

  const displacements: Record<string, NodeDisplacement3D> = {};
  let maxDisplacement = 0;
  sys.nodes.forEach((node, idx) => {
    const b = 6 * idx;
    displacements[node.id] = {
      ux: u[b],
      uy: u[b + 1],
      uz: u[b + 2],
      rx: u[b + 3],
      ry: u[b + 4],
      rz: u[b + 5],
    };
    maxDisplacement = Math.max(maxDisplacement, Math.hypot(u[b], u[b + 1], u[b + 2]));
  });
  const reactions: Record<string, Reaction3D> = {};
  for (const id of Object.keys(cases[0].reactions)) {
    const r = {} as Reaction3D;
    for (const k of R_KEYS) r[k] = sum((c) => c.reactions[id][k]);
    reactions[id] = r;
  }
  const members: AnalysisResult3D['members'] = {};
  for (const { el, dofs } of lines) {
    const result = lineResult(el, pickDofs(u, dofs), segments);
    members[el.member.id] = result;
    for (const s of result.stations)
      maxDisplacement = Math.max(maxDisplacement, Math.hypot(s.u, s.v, s.w));
  }
  const plates: AnalysisResult3D['plates'] = {};
  for (const { el, dofs } of sys.plates) plates[el.plate.id] = plateResult(el, pickDofs(u, dofs));
  const solids: AnalysisResult3D['solids'] = {};
  for (const { el, dofs } of sys.solids) solids[el.solid.id] = solidResult(el, pickDofs(u, dofs));

  const warnings: string[] = [];
  cases.forEach((r, i) => {
    if ((factors[i] ?? 0) === 0) return;
    for (const w of r.warnings) if (!warnings.includes(w)) warnings.push(w);
  });
  return {
    displacements,
    reactions,
    members,
    plates,
    solids,
    maxDisplacement,
    equilibrium: [0, 1, 2, 3, 4, 5].map((k) =>
      sum((r) => r.equilibrium[k]),
    ) as AnalysisResult3D['equilibrium'],
    appliedLoad: [0, 1, 2].map((k) => sum((r) => r.appliedLoad[k])) as Vec3,
    warnings,
    dofCount: cases[0].dofCount,
  };
}

// ---- Envelopes ----------------------------------------------------------------------------

export const ENVELOPE_FORCES = ['N', 'Vy', 'Vz', 'T', 'My', 'Mz'] as const;
export type EnvelopeForce = (typeof ENVELOPE_FORCES)[number];
type Forces = Record<EnvelopeForce, number>;
type SetIndex = Record<EnvelopeForce, number>;

export interface EnvelopeStation3D {
  x: number;
  /** −1: just before x (left limit), +1: just after. */
  side: -1 | 1;
  max: Forces;
  min: Forces;
  /** Index (in the enveloped list) of the result giving each maximum / minimum. */
  maxSet: SetIndex;
  minSet: SetIndex;
}

export interface EnvelopeExtreme3D {
  value: number;
  x: number;
  set: number;
}

export interface MemberEnvelope3D {
  id: string;
  length: number;
  axes: AnalysisResult3D['members'][string]['axes'];
  stations: EnvelopeStation3D[];
  max: Record<EnvelopeForce, EnvelopeExtreme3D>;
  min: Record<EnvelopeForce, EnvelopeExtreme3D>;
}

export interface ReactionEnvelope3D {
  max: Reaction3D;
  min: Reaction3D;
  maxSet: Record<keyof Reaction3D, number>;
  minSet: Record<keyof Reaction3D, number>;
}

export interface Envelope3D {
  /** Number of results enveloped. */
  count: number;
  members: Record<string, MemberEnvelope3D>;
  reactions: Record<string, ReactionEnvelope3D>;
}

/** Section positions of a member result, with the side of each (a jump gives two). */
function stationPositions(
  stations: { x: number }[],
  L: number,
): Array<{ x: number; side: -1 | 1 }> {
  return stations.map((s, k) => {
    const prev = stations[k - 1];
    const next = stations[k + 1];
    if (next && next.x === s.x) return { x: s.x, side: -1 as const };
    if (prev && prev.x === s.x) return { x: s.x, side: 1 as const };
    return { x: s.x, side: s.x <= 1e-9 * L ? (1 as const) : (-1 as const) };
  });
}

/**
 * Envelope of member forces and reactions over `sets` (all of the same structure). Values are
 * evaluated, for every set, at every section any of the sets uses, so peaks at one set's
 * load positions and points of zero shear are included for all of them.
 */
export function envelope3d(sets: SolvedSet3D[]): Envelope3D {
  const members: Record<string, MemberEnvelope3D> = {};
  const reactions: Record<string, ReactionEnvelope3D> = {};
  if (sets.length === 0) return { count: 0, members, reactions };
  const first = sets[0];

  first.lines.forEach(({ el }, m) => {
    const id = el.member.id;
    const L = el.L;
    const tol = 1e-9 * L;
    const all: Array<{ x: number; side: -1 | 1 }> = [];
    for (const s of sets) all.push(...stationPositions(s.result.members[id].stations, L));
    all.sort((a, b) => a.x - b.x || a.side - b.side);
    const positions: Array<{ x: number; side: -1 | 1 }> = [];
    for (const p of all) {
      const last = positions[positions.length - 1];
      if (last && Math.abs(p.x - last.x) <= tol && p.side === last.side) continue;
      positions.push(p);
    }
    const local = sets.map((s) => pickDofs(s.u, s.lines[m].dofs));
    const stations: EnvelopeStation3D[] = positions.map(({ x, side }) => {
      const max = {} as Forces;
      const min = {} as Forces;
      const maxSet = {} as SetIndex;
      const minSet = {} as SetIndex;
      sets.forEach((s, k) => {
        const f = lineForcesAt(s.lines[m].el, local[k], x, side);
        for (const key of ENVELOPE_FORCES) {
          if (k === 0 || f[key] > max[key]) {
            max[key] = f[key];
            maxSet[key] = k;
          }
          if (k === 0 || f[key] < min[key]) {
            min[key] = f[key];
            minSet[key] = k;
          }
        }
      });
      return { x, side, max, min, maxSet, minSet };
    });
    const extremes = (pick: 'max' | 'min') => {
      const out = {} as Record<EnvelopeForce, EnvelopeExtreme3D>;
      for (const key of ENVELOPE_FORCES) {
        let best = stations[0];
        for (const st of stations) {
          if (pick === 'max' ? st.max[key] > best.max[key] : st.min[key] < best.min[key]) best = st;
        }
        out[key] = {
          value: best[pick][key],
          x: best.x,
          set: pick === 'max' ? best.maxSet[key] : best.minSet[key],
        };
      }
      return out;
    };
    const r = first.result.members[id];
    members[id] = {
      id,
      length: L,
      axes: r.axes,
      stations,
      max: extremes('max'),
      min: extremes('min'),
    };
  });

  for (const node of Object.keys(first.result.reactions)) {
    const env = {
      max: {} as Reaction3D,
      min: {} as Reaction3D,
      maxSet: {} as ReactionEnvelope3D['maxSet'],
      minSet: {} as ReactionEnvelope3D['minSet'],
    };
    sets.forEach((s, k) => {
      const r = s.result.reactions[node];
      for (const key of R_KEYS) {
        if (k === 0 || r[key] > env.max[key]) {
          env.max[key] = r[key];
          env.maxSet[key] = k;
        }
        if (k === 0 || r[key] < env.min[key]) {
          env.min[key] = r[key];
          env.minSet[key] = k;
        }
      }
    });
    reactions[node] = env;
  }
  return { count: sets.length, members, reactions };
}
