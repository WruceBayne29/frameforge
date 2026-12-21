/**
 * The envelope drawn like two results: one whose member stations carry the largest value of
 * every force, one with the smallest. The viewer draws both diagrams (and both sets of
 * reactions); displacements are not enveloped.
 */
import type { AnalysisResult3D, Envelope3D, Station3D } from '../solver3d';

export interface EnvelopeResults {
  max: AnalysisResult3D;
  min: AnalysisResult3D;
}

export function envelopeResults(env: Envelope3D, base: AnalysisResult3D): EnvelopeResults {
  const make = (pick: 'max' | 'min'): AnalysisResult3D => {
    const members: AnalysisResult3D['members'] = {};
    for (const [id, m] of Object.entries(env.members)) {
      const baseMember = base.members[id];
      if (!baseMember) continue;
      const stations: Station3D[] = m.stations.map((s) => ({
        x: s.x,
        ...s[pick],
        u: 0,
        v: 0,
        w: 0,
        twist: 0,
      }));
      members[id] = { ...baseMember, stations };
    }
    const reactions: AnalysisResult3D['reactions'] = {};
    for (const [node, r] of Object.entries(env.reactions)) reactions[node] = { ...r[pick] };
    return { ...base, members, reactions, maxDisplacement: 0 };
  };
  return { max: make('max'), min: make('min') };
}
