import Ajv2020 from 'ajv/dist/2020';
import { describe, expect, it } from 'vitest';
import { EXAMPLES } from '../examples';
import { EXAMPLES_3D } from '../examples3d';
import { serializeProject } from '../io/projectFile';
import { serializeProject3D } from '../io/projectFile3d';
import { analyzeProject3D, analyzeProjectCases } from '../model3d/analysis';
import { SolverError } from '../solver3d';
import { issueText } from './common';
import { detectFormat, importJson, importModelText, MAX_MODEL_TEXT } from './model';
import { analyzeToJson, findResultSet, setResultsJson } from './results';
import type { AllResultsJson, SelectedResultsJson, SetResultsJson } from './results';

import schemaText from '../../docs/model.schema.json?raw';
import cantilever from '../../public/samples/cantilever.json?raw';
import portalFrame from '../../public/samples/portal-frame.std?raw';
import spaceFrameZUp from '../../public/samples/space-frame-zup.std?raw';
import warrenTruss from '../../public/samples/warren-truss.csv?raw';

const FILES: Record<string, string> = {
  'public/samples/cantilever.json': cantilever,
  'public/samples/portal-frame.std': portalFrame,
  'public/samples/space-frame-zup.std': spaceFrameZUp,
  'public/samples/warren-truss.csv': warrenTruss,
};
const read = (path: string) => FILES[path];
const schema = JSON.parse(schemaText) as object;
const validate = new Ajv2020({ allErrors: true, strict: false }).compile(schema);

describe('docs/model.schema.json', () => {
  it('accepts every built-in example as saved', () => {
    for (const example of EXAMPLES_3D) {
      const data = JSON.parse(serializeProject3D(example.build())) as unknown;
      expect(validate(data), `${example.id}: ${JSON.stringify(validate.errors)}`).toBe(true);
    }
  });

  it('accepts the interchange shortcuts the importer accepts', () => {
    const data = JSON.parse(read('public/samples/cantilever.json')) as unknown;
    expect(validate(data), JSON.stringify(validate.errors)).toBe(true);
    expect(importJson(data).project).not.toBeNull();
    const shortcuts = {
      nodes: [
        { id: 'a', x: 0, y: 0 },
        { id: 'b', x: 1, y: 0 },
      ],
      members: [{ id: 'm', i: 'a', j: 'b', section: 'ISMB 200' }],
      supports: [
        { node: 'a', restraints: '111111' },
        { node: 'b', restraints: { uy: true } },
      ],
      loads: [{ kind: 'distributed', member: 'm', direction: 'globalY', w1: -1 }],
    };
    expect(validate(shortcuts), JSON.stringify(validate.errors)).toBe(true);
    const p = importJson(shortcuts).project!;
    expect(p.supports[1].restraints).toEqual([false, true, false, false, false, false]);
    expect(p.loads[0]).toMatchObject({ members: ['m'] });
  });

  it('rejects what the importer rejects', () => {
    const bad: unknown[] = [
      { nodes: [{ id: 'a', x: 0 }] },
      { members: [{ id: 'm', i: 'a', j: 'b' }] },
      { members: [{ id: 'm', i: 'a', j: 'b', section: 'X', type: 'cable' }] },
      { supports: [{ node: 'a', restraints: 'clamped' }] },
      { supports: [{ node: 'a', restraints: [true, false] }] },
      { loads: [{ kind: 'wind' }] },
      { loads: [{ kind: 'point', members: ['m'], direction: 'globalY', P: 1 }] },
      { materials: [{ name: 'x', E: 0 }] },
      { customSections: [{ name: 'x', A: 1, Iz: 1, Iy: 1 }] },
      { plane: 'XZ' },
    ];
    for (const data of bad) {
      expect(validate(data), JSON.stringify(data)).toBe(false);
      expect(
        importJson({ nodes: [{ id: 'a', x: 0, y: 0 }], ...(data as object) }).project,
      ).toBeNull();
    }
  });
});

describe('detectFormat', () => {
  it('uses the extension, then the content', () => {
    expect(detectFormat('anything', 'model.JSON')).toBe('json');
    expect(detectFormat('anything', 'https://x.org/a/frame.std?raw=1')).toBe('std');
    expect(detectFormat('  {"nodes": []}')).toBe('json');
    expect(detectFormat(read('public/samples/portal-frame.std'), 'frame.txt')).toBe('std');
    expect(detectFormat(read('public/samples/warren-truss.csv'), 'truss.csv')).toBe('csv');
    expect(detectFormat('id,x,y\n1,0,0', 'nodes.csv')).toBeNull();
  });
});

describe('importModelText', () => {
  it('imports every sample file into a model that analyses', () => {
    for (const name of [
      'portal-frame.std',
      'space-frame-zup.std',
      'warren-truss.csv',
      'cantilever.json',
    ]) {
      const result = importModelText(read(`public/samples/${name}`), { filename: name });
      expect(result.errors.map(issueText), name).toEqual([]);
      const r = analyzeProject3D(result.project!);
      const [fx, fy, fz] = r.equilibrium;
      expect(Math.hypot(fx, fy, fz), name).toBeLessThan(1e-6);
    }
  });

  it('passes options on and forces a format when asked', () => {
    const std = importModelText(read('public/samples/portal-frame.std'), { name: 'Wind' });
    expect(std.project?.name).toBe('Wind');
    expect(std.project?.loads).toHaveLength(3);
    expect(std.project?.loadCases).toHaveLength(2);
    const csv = importModelText('[nodes]\n1,0,0\n2,4,0\n[members]\n1,1,2\n[supports]\n1,fixed', {
      plane: 'none',
    });
    expect(csv.format).toBe('csv');
    expect(csv.project?.plane).toBeUndefined();
    expect(importModelText('{"nodes": []}', { format: 'std' }).format).toBe('std');
  });

  it('reports unknown formats, oversized text and broken JSON', () => {
    expect(importModelText('hello').errors[0].message).toMatch(/Unrecognised model format/);
    expect(
      importModelText(' '.repeat(MAX_MODEL_TEXT + 1), { format: 'csv' }).errors[0].message,
    ).toMatch(/too large/);
    expect(importModelText('{nope').errors[0].message).toBe('This file is not valid JSON.');
    expect(importJson(42).errors[0].message).toBe('This is not a FrameForge project file.');
  });

  it('converts files of the former 2D app to plane frames', () => {
    const text = serializeProject(EXAMPLES[0].build());
    for (const result of [importModelText(text), importJson(JSON.parse(text))]) {
      expect(result.project?.plane).toBe('XY');
      expect(result.warnings[0].message).toMatch(/converted to a plane frame/);
    }
  });
});

describe('results JSON', () => {
  it('reports displacements, reactions and member forces of a cantilever', () => {
    const project = importJson(JSON.parse(read('public/samples/cantilever.json'))).project!;
    const all = analyzeToJson(project) as AllResultsJson;
    expect(all.format).toBe('frameforge-results');
    expect(all.version).toBe(2);
    expect(all.model).toEqual({
      name: project.name,
      plane: true,
      nodes: 2,
      members: 1,
      plates: 0,
      solids: 0,
      cases: 1,
      combinations: 0,
    });
    expect(all.loadCases).toEqual([{ id: 'C1', name: 'Case 1', type: 'other' }]);
    expect(all.loadCombinations).toEqual([]);
    expect(Object.keys(all.results)).toEqual(['case:C1']);
    const json = all.results['case:C1'];
    expect(json).toMatchObject({ name: 'Case 1', kind: 'case' });
    expect(json.reactions.A.fy).toBeCloseTo(15, 9);
    expect(json.reactions.A.mz).toBeCloseTo(45, 9);
    const m = json.members.AB;
    expect(m.length).toBe(3);
    // Hogging moment at the fixed end: E·I·v″ = Mz < 0 for a downward tip load.
    expect(m.start.Mz).toBeCloseTo(-45, 9);
    expect(m.end.Mz).toBeCloseTo(0, 9);
    expect(m.start.Vy).toBeCloseTo(15, 9);
    // The extremes keep their sign: the value where the magnitude is largest.
    expect(m.max.Mz).toBeCloseTo(-45, 9);
    expect(m.endForces).toHaveLength(12);
    expect(m.stations).toBeUndefined();
    expect(json.displacements.B.uy).toBeLessThan(0);
    expect(json.appliedLoad[1]).toBeCloseTo(-15, 12);
    // With one case and no combinations, the envelope is that case.
    expect(all.envelope.sets).toEqual(['case:C1']);
    expect(all.envelope.members.AB.min.Mz).toEqual({ value: m.start.Mz, x: 0, set: 'case:C1' });
    expect(all.envelope.reactions.A.maxSet.fy).toBe('case:C1');
    // Plain JSON: survives a round trip unchanged.
    expect(JSON.parse(JSON.stringify(all))).toEqual(all);
  });

  it('returns every case and combination, or the one selected', () => {
    const project = EXAMPLES_3D.find((e) => e.id === 'plane-portal-frame')!.build();
    const all = analyzeToJson(project) as AllResultsJson;
    expect(all.model.cases).toBe(3);
    expect(all.loadCombinations.length).toBeGreaterThan(5);
    const keys = Object.keys(all.results);
    expect(keys.slice(0, 3)).toEqual(['case:DL', 'case:LL', 'case:WL']);
    expect(keys).toContain('combo:U1');
    expect(all.envelope.sets).toEqual(all.loadCombinations.map((c) => `combo:${c.id}`));
    const u1 = all.results['combo:U1'];
    const dl = all.results['case:DL'];
    const ll = all.results['case:LL'];
    expect(u1.reactions.N1.fy).toBeCloseTo(1.5 * (dl.reactions.N1.fy + ll.reactions.N1.fy), 8);
    // Selecting one set: by key, by id, by name, or the envelope.
    for (const name of ['combo:U1', 'U1', '1.5 (dead + live)']) {
      const one = analyzeToJson(project, { set: name }) as SelectedResultsJson & SetResultsJson;
      expect(one.set).toEqual({ key: 'combo:U1', name: '1.5 (Dead + Live)', kind: 'combination' });
      expect(one.reactions.N1.fy).toBeCloseTo(u1.reactions.N1.fy, 9);
    }
    const env = analyzeToJson(project, { set: 'Envelope', stations: true }) as SelectedResultsJson;
    expect(env.set).toEqual({ key: 'envelope', name: 'Envelope', kind: 'envelope' });
    const e = (env as { envelope: AllResultsJson['envelope'] }).envelope;
    const mzMax = Math.max(...all.envelope.sets.map((k) => all.results[k].members.M2.max.Mz));
    expect(e.members.M2.max.Mz.value).toBeGreaterThanOrEqual(mzMax - 1e-9);
    expect(e.members.M2.stations?.length).toBeGreaterThan(5);
    expect(() => analyzeToJson(project, { set: 'nope' })).toThrow(/No load case or combination/);
    expect(findResultSet(project, 'DL')).toBe('case:DL');
    expect(findResultSet(project, 'Wind')).toBe('case:WL');
  });

  it('can include stations and reports plates and solids', () => {
    const plates = EXAMPLES_3D.find((e) => e.build().plates.length > 0)!.build();
    const all = analyzeProjectCases(plates);
    const json = setResultsJson(all.results[all.sets[0].key], { stations: true });
    expect(Object.keys(json.plates)).toHaveLength(plates.plates.length);
    const solids = EXAMPLES_3D.find((e) => e.build().solids.length > 0)!.build();
    const sj = analyzeToJson(solids, { set: 'C1' }) as SelectedResultsJson & SetResultsJson;
    expect(Object.values(sj.solids)[0].maxVonMises).toBeGreaterThan(0);
    const frame = EXAMPLES_3D.find((e) => e.build().members.length > 0)!.build();
    const fj = analyzeToJson(frame, {
      stations: true,
      set: frame.loadCases?.[0].id ?? 'C1',
    }) as SelectedResultsJson & SetResultsJson;
    const first = Object.values(fj.members)[0];
    expect(first.stations?.length).toBeGreaterThan(2);
    expect(first.stations?.[0].x).toBe(0);
  });

  it('throws the solver error for a model that cannot be analysed', () => {
    const p = importJson({
      nodes: [
        { id: 'a', x: 0, y: 0 },
        { id: 'b', x: 1, y: 0 },
      ],
      members: [{ id: 'm', i: 'a', j: 'b', section: 'ISMB 200' }],
    }).project!;
    expect(() => analyzeToJson(p)).toThrow(SolverError);
  });
});
