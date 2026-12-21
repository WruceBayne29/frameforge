import { describe, expect, it } from 'vitest';
import { EXAMPLES_3D } from '../examples3d';
import { toSolverModel3D } from '../model3d/convert';
import { analyze3d } from './analyze';
import { analyze3dCases, combineLoads3D, ENVELOPE_FORCES, envelope3d, scaleLoad3D } from './cases';
import { SolverError } from './errors';
import type { AnalysisResult3D, Load3D, StructureModel3D } from './types';

/** A solver model of an example, with its loads split round-robin into `n` cases. */
function split(id: string, n = 3): { model: StructureModel3D; cases: Load3D[][] } {
  const example = EXAMPLES_3D.find((e) => e.id === id);
  if (!example) throw new Error(id);
  const project = example.build();
  project.selfWeight = true;
  const model = toSolverModel3D(project);
  const cases: Load3D[][] = Array.from({ length: n }, () => []);
  model.loads.forEach((load, k) => cases[k % n].push(load));
  return { model, cases };
}

function scaleOf(values: number[]): number {
  return Math.max(1e-30, ...values.map(Math.abs));
}

/** Every number of two results agrees to `rel` of the largest value of its kind. */
function expectSame(a: AnalysisResult3D, b: AnalysisResult3D, rel = 1e-10) {
  const close = (x: number[], y: number[], what: string) => {
    expect(x.length, what).toBe(y.length);
    const tol = rel * scaleOf([...x, ...y]);
    x.forEach((v, k) => expect(Math.abs(v - y[k]), `${what}[${k}]`).toBeLessThanOrEqual(tol));
  };
  const disp = (r: AnalysisResult3D, keys: readonly string[]) =>
    Object.values(r.displacements).flatMap((d) => keys.map((k) => d[k as keyof typeof d]));
  close(disp(a, ['ux', 'uy', 'uz']), disp(b, ['ux', 'uy', 'uz']), 'translations');
  close(disp(a, ['rx', 'ry', 'rz']), disp(b, ['rx', 'ry', 'rz']), 'rotations');
  const reactions = (r: AnalysisResult3D) =>
    Object.values(r.reactions).flatMap((x) => Object.values(x));
  close(reactions(a), reactions(b), 'reactions');
  for (const id of Object.keys(b.members)) {
    const ma = a.members[id];
    const mb = b.members[id];
    // Same sections (points of zero shear agree to round-off).
    close(
      ma.stations.map((s) => s.x),
      mb.stations.map((s) => s.x),
      `member ${id} x`,
    );
    // Forces to 1e-10 of the member's largest force, displacements of its largest movement.
    const forces = ['N', 'Vy', 'Vz', 'T', 'My', 'Mz'] as const;
    const moves = ['u', 'v', 'w'] as const;
    for (const keys of [forces, moves]) {
      const all = (m: typeof ma) => m.stations.flatMap((s) => keys.map((k) => s[k]));
      const tol = rel * scaleOf([...all(ma), ...all(mb)]);
      ma.stations.forEach((st, k) => {
        for (const key of keys) {
          expect(
            Math.abs(st[key] - mb.stations[k][key]),
            `member ${id} ${key}[${k}]`,
          ).toBeLessThanOrEqual(tol);
        }
      });
    }
    const endTol = rel * scaleOf([...ma.endForces, ...mb.endForces]);
    ma.endForces.forEach((v, k) =>
      expect(Math.abs(v - mb.endForces[k]), `member ${id} end force ${k}`).toBeLessThanOrEqual(
        endTol,
      ),
    );
    // The largest |Mz| (its sign is ambiguous when two sections tie, e.g. ± at a hinge).
    expect(Math.abs(Math.abs(ma.maxAbsMz.value) - Math.abs(mb.maxAbsMz.value))).toBeLessThanOrEqual(
      rel * Math.max(1, Math.abs(mb.maxAbsMz.value)),
    );
  }
  for (const id of Object.keys(b.plates)) {
    const pa = a.plates[id].center;
    const pb = b.plates[id].center;
    const vals = (p: typeof pa) => [
      p.Mx,
      p.My,
      p.Mxy,
      p.Nx,
      p.Ny,
      p.Qx,
      p.top.vonMises,
      p.bottom.s1,
    ];
    close(vals(pa), vals(pb), `plate ${id}`);
  }
  for (const id of Object.keys(b.solids)) {
    const sa = a.solids[id].center;
    const sb = b.solids[id].center;
    const vals = (s: typeof sa) => [s.sxx, s.syy, s.szz, s.txy, s.vonMises, s.s1];
    close(vals(sa), vals(sb), `solid ${id}`);
  }
  close([...a.appliedLoad], [...b.appliedLoad], 'applied load');
  expect(Math.abs(a.maxDisplacement - b.maxDisplacement)).toBeLessThanOrEqual(
    rel * b.maxDisplacement,
  );
}

describe('analyze3dCases', () => {
  it('gives each case exactly the result of analysing it alone', () => {
    const { model, cases } = split('building-frame');
    const analysis = analyze3dCases(model, cases);
    cases.forEach((loads, i) => {
      expectSame(analysis.cases[i].result, analyze3d({ ...model, loads }));
    });
  });

  it('leaves a one-case model unchanged', () => {
    for (const example of EXAMPLES_3D) {
      const model = toSolverModel3D(example.build());
      expect(analyze3dCases(model, [model.loads]).cases[0].result).toEqual(analyze3d(model));
    }
  });

  for (const id of [
    'building-frame',
    'hinged-secondary-beam',
    'slab-on-beams',
    'pad-footing',
    'tower-25-bar',
  ]) {
    it(`a combination equals the direct solve of the summed loads (${id})`, () => {
      const { model, cases } = split(id);
      const factors = [
        [1.5, 1.5, 0],
        [1.2, 1.2, -1.2],
        [0.9, 0, 1.5],
      ];
      const analysis = analyze3dCases(model, cases, factors);
      factors.forEach((f, k) => {
        const direct = analyze3d({ ...model, loads: combineLoads3D(cases, f) });
        expectSame(analysis.combinations[k].result, direct);
        // Equilibrium: the combination is balanced like each case.
        const [fx, fy, fz] = analysis.combinations[k].result.equilibrium;
        expect(Math.hypot(fx, fy, fz)).toBeLessThan(1e-6 * scaleOf(direct.appliedLoad) + 1e-9);
      });
    });
  }

  it('combines displacements by superposition', () => {
    const { model, cases } = split('braced-frame');
    const analysis = analyze3dCases(model, cases, [[2, -1, 0.5]]);
    const u = analysis.combinations[0].u;
    for (let d = 0; d < u.length; d++) {
      const expected =
        2 * analysis.cases[0].u[d] - analysis.cases[1].u[d] + 0.5 * analysis.cases[2].u[d];
      expect(u[d]).toBeCloseTo(expected, 15);
    }
  });

  it('rejects an empty case list and reports an unstable case', () => {
    const { model, cases } = split('building-frame');
    expect(() => analyze3dCases(model, [])).toThrow(SolverError);
    expect(() => analyze3dCases({ ...model, supports: [] }, cases)).toThrow(SolverError);
  });
});

describe('envelope3d', () => {
  const { model, cases } = split('hinged-secondary-beam');
  const factors = [
    [1.5, 1.5, 0],
    [1.2, 1.2, 1.2],
    [1.2, 1.2, -1.2],
    [0.9, 0, -1.5],
  ];
  const analysis = analyze3dCases(model, cases, factors);
  const sets = analysis.combinations;
  const env = envelope3d(sets);

  it('equals the brute-force extremes of every result', () => {
    expect(env.count).toBe(4);
    for (const id of Object.keys(env.members)) {
      const e = env.members[id];
      for (const key of ENVELOPE_FORCES) {
        const values = sets.map((s) => s.result.members[id].stations.map((st) => st[key]));
        const max = Math.max(...values.flat());
        const min = Math.min(...values.flat());
        const tol = 1e-10 * Math.max(1, Math.abs(max), Math.abs(min));
        expect(Math.abs(e.max[key].value - max), `${id} ${key} max`).toBeLessThanOrEqual(tol);
        expect(Math.abs(e.min[key].value - min), `${id} ${key} min`).toBeLessThanOrEqual(tol);
        // The set named is the one that gives the value.
        const governing = sets[e.max[key].set].result.members[id].stations.map((st) => st[key]);
        expect(Math.max(...governing)).toBeGreaterThanOrEqual(e.max[key].value - tol);
      }
      // At every station, max ≥ min and both are values of the named sets.
      for (const st of e.stations) {
        for (const key of ENVELOPE_FORCES) expect(st.max[key]).toBeGreaterThanOrEqual(st.min[key]);
      }
    }
  });

  it('includes every section of every result', () => {
    for (const id of Object.keys(env.members)) {
      const xs = new Set(env.members[id].stations.map((s) => s.x));
      for (const s of sets)
        for (const st of s.result.members[id].stations) expect(xs.has(st.x)).toBe(true);
    }
  });

  it('envelopes the reactions', () => {
    for (const node of Object.keys(env.reactions)) {
      const r = env.reactions[node];
      for (const key of ['fx', 'fy', 'fz', 'mx', 'my', 'mz'] as const) {
        const values = sets.map((s) => s.result.reactions[node][key]);
        expect(r.max[key]).toBe(Math.max(...values));
        expect(r.min[key]).toBe(Math.min(...values));
        expect(values[r.maxSet[key]]).toBe(r.max[key]);
        expect(values[r.minSet[key]]).toBe(r.min[key]);
      }
    }
  });

  it('of one result is that result', () => {
    const one = envelope3d([sets[1]]);
    for (const id of Object.keys(one.members)) {
      const stations = sets[1].result.members[id].stations;
      for (const key of ENVELOPE_FORCES) {
        const max = Math.max(...stations.map((s) => s[key]));
        expect(one.members[id].max[key].value).toBeCloseTo(max, 9);
      }
    }
    expect(envelope3d([])).toEqual({ count: 0, members: {}, reactions: {} });
  });
});

describe('scaleLoad3D', () => {
  it('scales every kind of load', () => {
    const loads: Load3D[] = [
      { kind: 'nodal', node: 'a', fx: 1, fy: 2, fz: 3, mx: 4, my: 5, mz: 6 },
      { kind: 'nodal', node: 'a', fy: 1 },
      { kind: 'distributed', member: 'm', direction: 'globalY', w1: 1, w2: 2 },
      { kind: 'distributed', member: 'm', direction: 'globalY', w1: 1 },
      { kind: 'point', member: 'm', direction: 'localY', P: 3, a: 1 },
      { kind: 'moment', member: 'm', direction: 'localZ', M: 4, a: 1 },
      { kind: 'pressure', plate: 'p', direction: 'localZ', p: 5 },
      { kind: 'platePoint', plate: 'p', direction: 'globalY', P: 6, xi: 0, eta: 0 },
      { kind: 'face', solid: 's', face: 1, direction: 'normal', p: 7 },
      { kind: 'selfWeight', direction: 'globalY', factor: -1 },
    ];
    const scaled = loads.map((l) => scaleLoad3D(l, -2));
    expect(scaled[0]).toMatchObject({ fx: -2, fy: -4, fz: -6, mx: -8, my: -10, mz: -12 });
    expect(scaled[1]).toMatchObject({ fx: -0, fy: -2 });
    expect(scaled[2]).toMatchObject({ w1: -2, w2: -4 });
    expect(scaled[3]).not.toHaveProperty('w2');
    expect(scaled[4]).toMatchObject({ P: -6, a: 1 });
    expect(scaled[5]).toMatchObject({ M: -8 });
    expect(scaled[6]).toMatchObject({ p: -10 });
    expect(scaled[7]).toMatchObject({ P: -12 });
    expect(scaled[8]).toMatchObject({ p: -14 });
    expect(scaled[9]).toMatchObject({ factor: 2 });
    expect(combineLoads3D([[loads[0]], [loads[1]]], [0, 3])).toEqual([scaleLoad3D(loads[1], 3)]);
  });
});
