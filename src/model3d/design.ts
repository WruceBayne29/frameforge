/**
 * IS 800:2007 check of every rolled-steel member of a 3D project.
 *
 * Axis mapping: the section's major axis (Izz) is the member's local z axis (Iz = Izz, see
 * `sectionProps3D`), so Mz and Vy are major-axis bending and its shear (along the web), My and
 * Vz minor-axis bending and its shear (across the flanges). A plane-frame member has My = Vz =
 * T = 0 and gets exactly the checks of the 2D app.
 */
import { checkMember, getSection, STEEL_GRADES } from '../design-codes';
import type { DesignResult } from '../design-codes';
import type { AnalysisResult3D } from '../solver3d';
import { materialOf } from './convert';
import type { Project3D, ProjectMember3D } from './types';
import { DEFAULT_DESIGN_3D } from './types';
import type { ProjectResults3D } from './analysis';
import { serviceSets, strengthSets } from './cases';

export interface MemberDesign3D {
  memberId: string;
  section: string;
  /** Effective length factors used (member override or project value). */
  kz: number;
  ky: number;
  result: DesignResult;
  /** The strength combination (or case) that governs, when several were checked. */
  governing?: { key: string; name: string };
  /** Utilisation under each strength combination checked, in order. */
  perSet?: Array<{ key: string; name: string; utilisation: number }>;
  /** Serviceability: largest deflection under the service combinations. */
  deflection?: DeflectionCheck3D;
}

/** Member deflection check (IS 800 Table 6): span / deflectionLimit. */
export interface DeflectionCheck3D {
  /** Largest transverse deflection relative to the member chord, m. */
  value: number;
  /** Allowed deflection, m. */
  allowed: number;
  ratio: number;
  key: string;
  name: string;
}

/** Effective length factors of a member: its own override, else the project's. */
export function effectiveLengthFactors(
  project: Project3D,
  member: ProjectMember3D,
): { kz: number; ky: number } {
  return { kz: member.kz ?? project.design.kz, ky: member.ky ?? project.design.ky };
}

/**
 * Runs the check on every member with a rolled ISMB / ISMC section. Members with custom
 * sections are skipped (their plastic moduli and radii of gyration are unknown). The demands
 * are the largest values along the member (not necessarily at the same section), which is
 * conservative; compression governs over tension when both occur.
 */
export function designMembers3D(
  project: Project3D,
  analysis: AnalysisResult3D,
): Record<string, MemberDesign3D> {
  const grade = STEEL_GRADES.find((g) => g.name === project.design.grade) ?? STEEL_GRADES[0];
  const out: Record<string, MemberDesign3D> = {};
  for (const member of project.members) {
    const section = getSection(member.section);
    const forces = analysis.members[member.id];
    if (!section || !forces) continue;
    const compression = forces.minAxial.value;
    const tension = forces.maxAxial.value;
    const axial = compression < -1e-9 ? compression : tension;
    const { kz, ky } = effectiveLengthFactors(project, member);
    out[member.id] = {
      memberId: member.id,
      section: member.section,
      kz,
      ky,
      result: checkMember({
        section,
        grade,
        E: materialOf(project, member.material).E * 1000,
        length: forces.length,
        axial,
        moment: Math.abs(forces.maxAbsMz.value),
        shear: Math.abs(forces.maxAbsVy.value),
        momentY: Math.abs(forces.maxAbsMy.value),
        shearZ: Math.abs(forces.maxAbsVz.value),
        torsion: Math.abs(forces.maxAbsTorsion.value),
        kz,
        ky,
        kLT: ky,
        laterallyRestrained: project.design.laterallyRestrained,
      }),
    };
  }
  return out;
}

/**
 * IS 800 check of every member under every strength combination (or every case, when there
 * are no combinations); each member reports the governing one, with the highest utilisation.
 * The deflection of beam members is checked under the service combinations (or the cases)
 * against span / `design.deflectionLimit`.
 */
export function designProject3D(
  project: Project3D,
  results: ProjectResults3D,
): Record<string, MemberDesign3D> {
  const strength = strengthSets(project).filter((s) => results.results[s.key]);
  const out: Record<string, MemberDesign3D> = {};
  const many = strength.length > 1;
  for (const set of strength) {
    const designs = designMembers3D(project, results.results[set.key]);
    for (const [id, d] of Object.entries(designs)) {
      const entry = { key: set.key, name: set.name, utilisation: d.result.utilisation };
      const best = out[id];
      if (!best || d.result.utilisation > best.result.utilisation) {
        out[id] = {
          ...d,
          governing: { key: set.key, name: set.name },
          perSet: [...(best?.perSet ?? []), entry],
        };
      } else best.perSet?.push(entry);
    }
  }
  if (!many) {
    for (const d of Object.values(out)) delete d.perSet;
  }
  const limit = project.design.deflectionLimit ?? (DEFAULT_DESIGN_3D.deflectionLimit as number);
  for (const set of serviceSets(project)) {
    const r = results.results[set.key];
    if (!r) continue;
    for (const member of project.members) {
      const d = out[member.id];
      const forces = r.members[member.id];
      if (!d || !forces || member.type !== 'beam') continue;
      const value = Math.abs(forces.maxAbsDeflection.value);
      const allowed = forces.length / limit;
      if (!d.deflection || value > d.deflection.value) {
        d.deflection = { value, allowed, ratio: value / allowed, key: set.key, name: set.name };
      }
    }
  }
  return out;
}

const SHORT_LABELS: Record<string, string> = {
  tension: 'Tension',
  compression: 'Compression buckling',
  shear: 'Shear (web)',
  'shear-z': 'Shear (flanges)',
  bending: 'Bending z-z',
  'bending-y': 'Bending y-y',
  biaxial: 'Biaxial bending',
  'interaction-section': 'Axial + bending',
  'buckling-y': 'Buckling y-y + bending',
  'buckling-z': 'Buckling z-z + bending',
  'tension-bending': 'Tension + bending',
};

/** Compact name of a design check for tables, falling back to the full name. */
export function checkLabel3D(id: string, fallback: string): string {
  return SHORT_LABELS[id] ?? fallback;
}

/**
 * Utilisation ramp, safe for colour-blind readers: lightness rises steadily from a mid blue
 * through teal and olive to ochre at 1.0, so it reads by lightness alone (no red–green pair).
 * Failing members (> 1) take the app's safety orange.
 */
const UTILISATION_STOPS: Array<[number, [number, number, number]]> = [
  [0, [70, 110, 200]],
  [0.5, [38, 150, 140]],
  [0.8, [150, 175, 60]],
  [1, [230, 185, 30]],
];
export const UTILISATION_FAIL_RGB: [number, number, number] = [240, 98, 26];

/** Colour for a utilisation ratio: blue → teal → ochre, safety orange when the member fails. */
export function utilisationRgb(ratio: number): [number, number, number] {
  if (!Number.isFinite(ratio)) return [156, 163, 175];
  if (ratio > 1) return [...UTILISATION_FAIL_RGB];
  const t = Math.min(Math.max(ratio, 0), 1);
  let k = 1;
  while (k < UTILISATION_STOPS.length - 1 && t > UTILISATION_STOPS[k][0]) k++;
  const [t0, c0] = UTILISATION_STOPS[k - 1];
  const [t1, c1] = UTILISATION_STOPS[k];
  const f = (t - t0) / (t1 - t0);
  return [0, 1, 2].map((i) => Math.round(c0[i] + (c1[i] - c0[i]) * f)) as [number, number, number];
}

/** CSS colour for a utilisation ratio (comma syntax, which three.js `Color` also parses). */
export function utilisationColor(ratio: number, shade = 1): string {
  const [r, g, b] = utilisationRgb(ratio).map((c) => Math.round(c * shade));
  return `rgb(${r}, ${g}, ${b})`;
}
