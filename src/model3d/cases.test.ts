import { describe, expect, it } from 'vitest';
import { buildProject3D } from '../examples3d/builder';
import { parseProject3D, serializeProject3D } from '../io/projectFile3d';
import { ProjectFormatError } from '../io/projectFile';
import { analyzeProject3D, analyzeProjectCases } from './analysis';
import {
  addCombination,
  addLoadCase,
  applyCombinationTemplate,
  assignLoadsToCase,
  caseOf,
  combinationFormula,
  DEFAULT_CASE,
  deleteCombination,
  deleteLoadCase,
  envelopeSets,
  generateCombinations,
  loadMasses,
  loadsOfCase,
  modalMassFactors,
  projectCases,
  resultSets,
  selfWeightCaseOf,
  serviceSets,
  strengthSets,
  updateCombination,
  updateLoadCase,
} from './cases';
import { caseLoads3D } from './convert';
import { designMembers3D, designProject3D } from './design';
import { addLoad } from './edit';
import { modalProject3D } from './modal';
import type { LoadCase3D, Project3D } from './types';
import { emptyProject3D, FIXED_SUPPORT, GRAVITY, PINNED_SUPPORT } from './types';

/** A portal frame with dead, live and wind cases. */
function portal(): Project3D {
  return buildProject3D('Portal', '', (b) => {
    const n1 = b.node(0, 0, 0);
    const n2 = b.node(0, 4, 0);
    const n3 = b.node(6, 4, 0);
    const n4 = b.node(6, 0, 0);
    b.beam(n1, n2, 'ISMB 300');
    const beam = b.beam(n2, n3, 'ISMB 400');
    b.beam(n3, n4, 'ISMB 300');
    b.support([n1, n4], FIXED_SUPPORT);
    b.loadCase('DL', 'Dead', 'dead');
    b.udl(beam, 10);
    b.selfWeight();
    b.loadCase('LL', 'Live', 'live');
    b.udl(beam, 8);
    b.loadCase('WL', 'Wind', 'wind');
    b.nodal(n2, [12, 0, 0]);
    b.combinations();
    b.project().plane = 'XY';
  });
}

describe('load cases', () => {
  it('a project without cases has one, "Case 1", holding every load and the self-weight', () => {
    const p: Project3D = { ...emptyProject3D(), loadCases: undefined };
    expect(projectCases(p)).toEqual([DEFAULT_CASE]);
    const loaded = addLoad(p, {
      kind: 'nodal',
      nodes: ['a'],
      fx: 1,
      fy: 0,
      fz: 0,
      mx: 0,
      my: 0,
      mz: 0,
    }).project;
    expect(loaded.loads[0].case).toBe('C1');
    expect(caseOf(p, { ...loaded.loads[0], case: undefined })).toBe('C1');
    expect(caseOf(p, { ...loaded.loads[0], case: 'gone' })).toBe('C1');
    expect(selfWeightCaseOf(p)).toBe('C1');
    expect(resultSets(p).map((s) => s.key)).toEqual(['case:C1']);
    expect(strengthSets(p).map((s) => s.key)).toEqual(['case:C1']);
    expect(serviceSets(p).map((s) => s.key)).toEqual(['case:C1']);
    expect(envelopeSets(p).map((s) => s.key)).toEqual(['case:C1']);
  });

  it('self-weight goes to the chosen case, else the first dead case', () => {
    const p = portal();
    expect(selfWeightCaseOf(p)).toBe('DL');
    expect(selfWeightCaseOf({ ...p, selfWeightCase: 'LL' })).toBe('LL');
    expect(selfWeightCaseOf({ ...p, selfWeightCase: 'gone' })).toBe('DL');
    const loads = caseLoads3D(p);
    expect(loads.map((l) => l.filter((x) => x.kind === 'selfWeight').length)).toEqual([1, 0, 0]);
    expect(loadsOfCase(p, 'WL')).toHaveLength(1);
  });

  it('adds, renames, retypes and deletes cases', () => {
    let p = portal();
    const added = addLoadCase(p, 'wind');
    expect(added.id).toBe('WL2');
    p = added.project;
    expect(projectCases(p).at(-1)).toEqual({ id: 'WL2', name: 'Wind 2', type: 'wind' });
    p = updateLoadCase(p, 'WL2', { name: 'Wind Z', type: 'seismic' });
    expect(projectCases(p).at(-1)).toEqual({ id: 'WL2', name: 'Wind Z', type: 'seismic' });
    p = assignLoadsToCase(p, [p.loads[0].id], 'WL2');
    expect(p.loads[0].case).toBe('WL2');
    expect(assignLoadsToCase(p, [p.loads[0].id], 'nope')).toBe(p);
    p = { ...p, modalMass: 'WL2', selfWeightCase: 'WL2' };
    const deleted = deleteLoadCase(p, 'WL2');
    expect(projectCases(deleted).map((c) => c.id)).toEqual(['DL', 'LL', 'WL']);
    expect(deleted.loads.some((l) => l.case === 'WL2')).toBe(false);
    expect(deleted.loads).toHaveLength(p.loads.length - 1);
    expect(deleted.modalMass).toBeUndefined();
    expect(deleted.selfWeightCase).toBeUndefined();
    for (const c of deleted.combinations ?? []) expect(c.factors).not.toHaveProperty('WL2');
    const one: Project3D = { ...emptyProject3D(), loadCases: undefined };
    expect(deleteLoadCase(one, 'C1')).toBe(one);
    // Editing the implicit default case stores it.
    expect(updateLoadCase(one, 'C1', { name: 'All' }).loadCases).toEqual([
      { ...DEFAULT_CASE, name: 'All' },
    ]);
    expect(addLoadCase(one, 'dead', 'Dead').project.loadCases?.map((c) => c.id)).toEqual([
      'C1',
      'DL',
    ]);
  });

  it('adds, edits and deletes combinations', () => {
    let p = portal();
    const before = p.combinations?.length ?? 0;
    const added = addCombination(p, 'service');
    p = added.project;
    const combo = p.combinations?.find((c) => c.id === added.id);
    expect(combo).toMatchObject({ kind: 'service', factors: { DL: 1, LL: 1, WL: 1 } });
    expect(combo?.name).toBe('Dead + Live + Wind');
    p = updateCombination(p, added.id, { name: 'Mine', factors: { DL: 1.35, WL: -1 } });
    expect(combinationFormula(p, { DL: 1.35, WL: -1 })).toBe('1.35 Dead − Wind');
    expect(combinationFormula(p, { WL: -2 })).toBe('−2 Wind');
    expect(combinationFormula(p, {})).toBe('(empty)');
    p = { ...p, modalMass: added.id };
    p = deleteCombination(p, added.id);
    expect(p.combinations).toHaveLength(before);
    expect(p.modalMass).toBeUndefined();
    expect(addCombination(p).id).toBe(
      'U' + ((p.combinations ?? []).filter((c) => c.kind === 'strength').length + 1),
    );
  });
});

describe('combination templates (IS 800 Table 4, IS 875-5 cl. 6.3, IS 1893-1 cl. 6.3.2.2)', () => {
  const cases: LoadCase3D[] = [
    { id: 'DL', name: 'DL', type: 'dead' },
    { id: 'LL', name: 'LL', type: 'live' },
    { id: 'WL', name: 'WL', type: 'wind' },
    { id: 'EL', name: 'EL', type: 'seismic' },
  ];

  it('writes the limit-state combinations', () => {
    const { combinations, notes } = generateCombinations(cases);
    expect(notes).toEqual([]);
    const strength = combinations.filter((c) => c.kind === 'strength');
    const service = combinations.filter((c) => c.kind === 'service');
    expect(strength.map((c) => c.name)).toEqual([
      '1.5 (DL + LL)',
      '1.2 (DL + LL + WL)',
      '1.5 (DL + WL)',
      '0.9 DL + 1.5 WL',
      '1.2 (DL + LL − WL)',
      '1.5 (DL − WL)',
      '0.9 DL − 1.5 WL',
      '1.2 (DL + LL + EL)',
      '1.5 (DL + EL)',
      '0.9 DL + 1.5 EL',
      '1.2 (DL + LL − EL)',
      '1.5 (DL − EL)',
      '0.9 DL − 1.5 EL',
    ]);
    expect(strength[0].factors).toEqual({ DL: 1.5, LL: 1.5 });
    expect(strength[1].factors).toEqual({ DL: 1.2, LL: 1.2, WL: 1.2 });
    expect(strength[6].factors).toEqual({ DL: 0.9, WL: -1.5 });
    expect(service.map((c) => c.name)).toEqual([
      'DL + LL',
      'DL + 0.8 LL + 0.8 WL',
      'DL + WL',
      'DL + 0.8 LL − 0.8 WL',
      'DL − WL',
      'DL + 0.8 LL + 0.8 EL',
      'DL + EL',
      'DL + 0.8 LL − 0.8 EL',
      'DL − EL',
    ]);
    expect(service[1].factors).toEqual({ DL: 1, LL: 0.8, WL: 0.8 });
    expect(combinations.map((c) => c.id).slice(0, 3)).toEqual(['U1', 'U2', 'U3']);
    expect(service[0].id).toBe('S1');
  });

  it('groups several dead and live cases and handles missing ones', () => {
    const many = generateCombinations([
      { id: 'D1', name: 'Dead', type: 'dead' },
      { id: 'D2', name: 'Finishes', type: 'dead' },
      { id: 'X', name: 'Crane', type: 'other' },
    ]);
    expect(many.combinations.map((c) => c.name)).toEqual(['1.5 DL', 'DL']);
    expect(many.combinations[0].factors).toEqual({ D1: 1.5, D2: 1.5 });
    expect(many.notes[0]).toMatch(/Crane/);
    const none = generateCombinations([{ id: 'L', name: 'Live', type: 'live' }]);
    expect(none.combinations).toEqual([]);
    expect(none.notes).toContain('The templates need at least one Dead case.');
    const p: Project3D = {
      ...emptyProject3D(),
      loadCases: [{ id: 'L', name: 'Live', type: 'live' }],
    };
    expect(applyCombinationTemplate(p).project).toBe(p);
  });

  it('replaces the combinations and keeps a valid modal mass source', () => {
    const p = { ...portal(), modalMass: 'U99' };
    const applied = applyCombinationTemplate(p).project;
    expect(applied.modalMass).toBeUndefined();
    expect(applied.combinations?.length).toBeGreaterThan(5);
  });
});

describe('files', () => {
  it('round-trips cases, combinations, the self-weight case and the modal mass source', () => {
    const p = { ...portal(), selfWeightCase: 'DL', modalMass: 'S1' };
    const parsed = parseProject3D(JSON.parse(serializeProject3D(p)));
    expect(parsed.loadCases).toEqual(p.loadCases);
    expect(parsed.combinations).toEqual(p.combinations);
    expect(parsed.selfWeightCase).toBe('DL');
    expect(parsed.modalMass).toBe('S1');
    expect(parsed.loads.map((l) => l.case)).toEqual(p.loads.map((l) => l.case));
    expect(parseProject3D(JSON.parse(serializeProject3D(parsed)))).toEqual(parsed);
  });

  it('fills defaults and rejects bad cases and combinations', () => {
    const base = { nodes: [{ id: 'a', x: 0, y: 0 }] };
    const p = parseProject3D({
      ...base,
      loadCases: [{ id: 'A' }, { id: 'B', name: 'Bee', type: 'live' }],
      loads: [{ kind: 'nodal', node: 'a', fy: 1 }],
      combinations: [{ id: 'K', factors: { A: 2 } }],
    });
    expect(p.loadCases).toEqual([
      { id: 'A', name: 'A', type: 'other' },
      { id: 'B', name: 'Bee', type: 'live' },
    ]);
    expect(p.loads[0].case).toBe('A');
    expect(p.combinations).toEqual([{ id: 'K', name: 'K', kind: 'strength', factors: { A: 2 } }]);
    const bad: Array<[object, RegExp]> = [
      [{ loadCases: [{ id: 'A' }, { id: 'A' }] }, /same id/],
      [{ loadCases: [{ id: 'A', type: 'snow' }] }, /type must be one of/],
      [{ loadCases: ['x'] }, /malformed/],
      [{ loads: [{ kind: 'nodal', node: 'a', case: 'Z' }] }, /load case "Z"/],
      [{ combinations: [{ id: 'K', factors: { Z: 1 } }] }, /load case "Z"/],
      [{ combinations: [{ id: 'K' }] }, /needs factors/],
      [{ combinations: [{ id: 'K', factors: { C1: 'x' } }] }, /must be a number/],
      [{ combinations: [{ id: 'C1', factors: {} }] }, /id of another/],
      [{ combinations: [{ id: 'K', kind: 'fatigue', factors: {} }] }, /kind must be one of/],
      [{ combinations: [7] }, /malformed/],
      [{ selfWeightCase: 'Z' }, /load case "Z"/],
      [{ modalMass: 'Z' }, /not a load case or combination/],
    ];
    for (const [extra, message] of bad) {
      expect(() => parseProject3D({ ...base, ...extra }), JSON.stringify(extra)).toThrow(
        ProjectFormatError,
      );
      expect(() => parseProject3D({ ...base, ...extra })).toThrow(message);
    }
    expect(
      parseProject3D({ ...base, design: { deflectionLimit: -5 } }).design.deflectionLimit,
    ).toBe(300);
    expect(
      parseProject3D({ ...base, design: { deflectionLimit: 250 } }).design.deflectionLimit,
    ).toBe(250);
  });
});

describe('analyzeProjectCases', () => {
  const p = portal();
  const all = analyzeProjectCases(p);

  it('solves every case and combination, and a combination is the factored sum', () => {
    expect(all.sets.map((s) => s.key).slice(0, 3)).toEqual(['case:DL', 'case:LL', 'case:WL']);
    const u2 = p.combinations?.find((c) => c.name === '1.2 (Dead + Live + Wind)');
    const r = all.results[`combo:${u2?.id}`];
    const expected =
      1.2 * all.results['case:DL'].reactions.N1.fy +
      1.2 * all.results['case:LL'].reactions.N1.fy +
      1.2 * all.results['case:WL'].reactions.N1.fy;
    expect(r.reactions.N1.fy).toBeCloseTo(expected, 9);
    // A one-case project: the case is what analyzeProject3D gives.
    const single = {
      ...p,
      loadCases: undefined,
      combinations: [],
      loads: p.loads.map((l) => ({ ...l, case: undefined })),
    };
    expect(analyzeProjectCases(single).results['case:C1']).toEqual(analyzeProject3D(single));
  });

  it('envelopes the combinations', () => {
    expect(all.envelopeKeys).toEqual((p.combinations ?? []).map((c) => `combo:${c.id}`));
    const beam = all.envelope.members.M2;
    const strengthMz = all.envelopeKeys.map((k) =>
      Math.max(...all.results[k].members.M2.stations.map((s) => s.Mz)),
    );
    expect(beam.max.Mz.value).toBeCloseTo(Math.max(...strengthMz), 9);
  });

  it('names the load case that cannot be carried', () => {
    const loose = { ...p, supports: [{ node: 'N1', restraints: PINNED_SUPPORT }] };
    expect(() => analyzeProjectCases(loose)).toThrow(/Load case "/);
  });

  it('adds the out-of-plane warning in plane mode', () => {
    const q = addLoad(p, {
      kind: 'nodal',
      nodes: ['N2'],
      fx: 0,
      fy: 0,
      fz: 5,
      mx: 0,
      my: 0,
      mz: 0,
      case: 'LL',
    }).project;
    const r = analyzeProjectCases(q);
    expect(r.results['case:LL'].warnings.join(' ')).toMatch(/out of the XY plane/);
  });
});

describe('design over combinations', () => {
  const p = portal();
  const all = analyzeProjectCases(p);
  const design = designProject3D(p, all);

  it('reports the governing strength combination of every member', () => {
    for (const id of ['M1', 'M2', 'M3']) {
      const d = design[id];
      expect(d.perSet?.length).toBe(strengthSets(p).length);
      const worst = Math.max(...(d.perSet ?? []).map((x) => x.utilisation));
      expect(d.result.utilisation).toBe(worst);
      expect(d.perSet?.find((x) => x.key === d.governing?.key)?.utilisation).toBe(worst);
      const direct = designMembers3D(p, all.results[d.governing?.key as string])[id];
      expect(direct.result).toEqual(d.result);
    }
  });

  it('checks deflection under the service combinations', () => {
    const d = design.M2.deflection;
    expect(d).toBeDefined();
    const service = serviceSets(p).map((s) =>
      Math.abs(all.results[s.key].members.M2.maxAbsDeflection.value),
    );
    expect(d?.value).toBeCloseTo(Math.max(...service), 12);
    expect(d?.allowed).toBeCloseTo(6 / 300, 12);
    expect(d?.ratio).toBeCloseTo((d?.value ?? 0) / (6 / 300), 12);
    expect(d?.key.startsWith('combo:S')).toBe(true);
  });

  it('a one-case project is designed exactly as before', () => {
    const single = {
      ...p,
      loadCases: undefined,
      combinations: [],
      loads: p.loads.map((l) => ({ ...l, case: undefined })),
    };
    const before = designMembers3D(single, analyzeProject3D(single));
    const now = designProject3D(single, analyzeProjectCases(single));
    for (const id of Object.keys(before)) {
      expect(now[id].result).toEqual(before[id].result);
      expect(now[id].perSet).toBeUndefined();
    }
  });
});

describe('modal mass from loads', () => {
  it('defaults to dead plus 25 % of live, and follows a chosen source', () => {
    const p = portal();
    expect(modalMassFactors(p)).toEqual({ DL: 1, LL: 0.25 });
    const masses = loadMasses(p);
    // 10 kN/m dead + 0.25 × 8 kN/m live on the 6 m beam, half to each end.
    const expected = ((10 + 2) * 6) / 2 / GRAVITY;
    expect(masses.find((m) => m.node === 'N2')?.mass).toBeCloseTo(expected, 12);
    expect(masses.find((m) => m.node === 'N3')?.mass).toBeCloseTo(expected, 12);
    const s1 = { ...p, modalMass: 'S1' };
    expect(modalMassFactors(s1)).toEqual({ DL: 1, LL: 1 });
    expect(loadMasses({ ...p, modalMass: 'WL' })).toEqual([]);
    // More mass, lower frequency.
    const light = modalProject3D({ ...p, modalMass: 'WL' }, 1).modes[0].frequency;
    const heavy = modalProject3D(p, 1).modes[0].frequency;
    expect(heavy).toBeLessThan(light);
  });

  it('turns point loads, partial line loads and plate pressures into mass', () => {
    let p: Project3D = {
      ...emptyProject3D(),
      nodes: [
        { id: 'a', x: 0, y: 0, z: 0 },
        { id: 'b', x: 4, y: 0, z: 0 },
        { id: 'c', x: 4, y: 0, z: 2 },
        { id: 'd', x: 0, y: 0, z: 2 },
      ],
      members: [{ id: 'm', i: 'a', j: 'b', type: 'beam', section: 'ISMB 200', material: 'Steel' }],
      plates: [{ id: 'p', nodes: ['a', 'b', 'c', 'd'], thickness: 100, material: 'Concrete M25' }],
    };
    const add = (load: Parameters<typeof addLoad>[1]) => (p = addLoad(p, load).project);
    add({ kind: 'point', members: ['m'], direction: 'globalY', P: -9.80665, a: 1 });
    add({ kind: 'distributed', members: ['m'], direction: 'globalY', w1: -GRAVITY, a: 1, b: 3 });
    add({ kind: 'pressure', plates: ['p'], direction: 'globalY', p: -GRAVITY });
    add({ kind: 'pressure', plates: ['p'], direction: 'localZ', p: -GRAVITY });
    add({ kind: 'nodal', nodes: ['c'], fx: 50, fy: 3, fz: 0, mx: 0, my: 0, mz: 0 });
    add({ kind: 'distributed', members: ['m', 'gone'], direction: 'globalX', w1: -5 });
    add({ kind: 'point', members: ['gone'], direction: 'globalY', P: -5, a: 1 });
    add({ kind: 'pressure', plates: ['gone'], direction: 'globalY', p: -5 });
    add({ kind: 'distributed', members: ['gone'], direction: 'globalY', w1: -5 });
    const mass = Object.fromEntries(loadMasses(p).map((m) => [m.node, m.mass]));
    // Point load 1 t at 1 m of 4 m: 0.75 t to a, 0.25 t to b; line load 2 t: 1 t each; the
    // plate (8 m², horizontal) 8 t twice, 2 t per corner each time; upward fy adds nothing.
    expect(mass.a).toBeCloseTo(0.75 + 1 + 4, 12);
    expect(mass.b).toBeCloseTo(0.25 + 1 + 4, 12);
    expect(mass.c).toBeCloseTo(4, 12);
    expect(mass.d).toBeCloseTo(4, 12);
  });
});
