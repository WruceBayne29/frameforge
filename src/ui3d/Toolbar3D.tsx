import { useState } from 'react';
import { addNode, isPlane, projectCases } from '../model3d';
import type { GlobalDirection, SolidFace } from '../model3d';
import { NumberField, RestraintBoxes, SectionSelect3D } from './fields3d';
import { LOAD_TOOL_TARGET, LOAD_TOOL_UNIT, applySupport, applyToolLoad } from './state';
import type { LoadToolKind, SupportPreset } from './state';
import { useStore3D } from './store';
import { notify } from './toast';
import { TOOL_INFO } from './commands';
import { IconButton } from './ui/IconButton';
import { Glyph, TOOL_GLYPHS } from './ui/icons';

const LOAD_KINDS: Array<{ id: LoadToolKind; label: string }> = [
  { id: 'nodal', label: 'Force on a node' },
  { id: 'distributed', label: 'UDL on a member' },
  { id: 'point', label: 'Point load at mid-member' },
  { id: 'pressure', label: 'Pressure on a plate' },
  { id: 'face', label: 'Pressure on a solid face' },
];

/** Adds a node at typed coordinates. */
function NodeInput() {
  const { state, dispatch } = useStore3D();
  const plane = isPlane(state.project);
  const [xyz, setXyz] = useState<[number, number, number]>([0, state.toolOptions.elevation, 0]);
  const add = () => {
    const r = addNode(state.project, xyz[0], xyz[1], plane ? 0 : xyz[2]);
    if (r.project === state.project) notify(`Node ${r.id} is already there.`);
    dispatch({ type: 'edit', project: r.project, selection: { kind: 'node', ids: [r.id] } });
  };
  return (
    <>
      <div className="coord-row">
        {(plane ? (['X', 'Y'] as const) : (['X', 'Y', 'Z'] as const)).map((axis, k) => (
          <NumberField
            key={axis}
            value={xyz[k]}
            label={`New node ${axis} (m)`}
            placeholder={axis}
            onCommit={(v) =>
              setXyz((old) => old.map((o, i) => (i === k ? v : o)) as [number, number, number])
            }
          />
        ))}
      </div>
      <button type="button" className="primary" onClick={add}>
        Add node
      </button>
    </>
  );
}

/** The tool palette: a vertical rail of icon buttons (a horizontal strip on a phone). */
export function Toolbar3D() {
  const { state, dispatch } = useStore3D();
  return (
    <aside className="toolbar" aria-label="Modelling tools">
      <div className="tool-buttons" role="toolbar" aria-orientation="vertical">
        {TOOL_INFO.map((t) => (
          <IconButton
            key={t.id}
            label={t.label}
            shortcut={t.key}
            hint={t.hint}
            side="right"
            className={`tool${state.tool === t.id ? ' active' : ''}`}
            pressed={state.tool === t.id}
            icon={<Glyph size={18}>{TOOL_GLYPHS[t.id]}</Glyph>}
            onClick={() => dispatch({ type: 'tool', tool: t.id })}
          />
        ))}
      </div>
    </aside>
  );
}

/**
 * Settings of the active tool, in a docked box over the top-left of the viewport (the
 * select tool has none; its prompt is in the status bar).
 */
export function ToolOptions3D() {
  const { state, dispatch } = useStore3D();
  const { tool, toolOptions: o, project, selection } = state;
  const set = (options: Partial<typeof o>) => dispatch({ type: 'toolOptions', options });
  const current = TOOL_INFO.find((t) => t.id === tool);
  const target = LOAD_TOOL_TARGET[o.loadKind];
  const plane = tool === 'node' || tool === 'member' || tool === 'plate';
  const planeMode = isPlane(project);

  const applySupportToSelection = () => {
    if (selection?.kind !== 'node') return;
    dispatch({ type: 'edit', project: applySupport(project, selection.ids, o) });
  };
  const applyLoadToSelection = () => {
    if (!selection) return;
    const r = applyToolLoad(project, o, selection.kind, selection.ids);
    if (r) dispatch({ type: 'edit', project: r.project, selection: { kind: 'load', ids: [r.id] } });
  };

  if (tool === 'select') return null;
  return (
    <section className="tool-options" aria-label={`${current?.label ?? 'Tool'} options`}>
      <header className="tool-options-head">
        <Glyph size={14}>{TOOL_GLYPHS[tool]}</Glyph>
        <span>{current?.label}</span>
      </header>
      <div className="tool-options-body">
        {tool === 'node' && <NodeInput />}

        {tool === 'member' && (
          <>
            <label>
              Type
              <select
                value={o.memberType}
                aria-label="Member type"
                onChange={(e) => set({ memberType: e.target.value as 'beam' | 'truss' })}
              >
                <option value="beam">Beam (rigid ends)</option>
                <option value="truss">Truss (axial only)</option>
              </select>
            </label>
            <label>
              Section
              <SectionSelect3D
                project={project}
                value={o.section}
                onChange={(section) => set({ section })}
              />
            </label>
          </>
        )}

        {tool === 'plate' && (
          <label>
            Thickness (mm)
            <NumberField
              value={o.thickness}
              min={1}
              label="Plate thickness (mm)"
              onCommit={(thickness) => set({ thickness })}
            />
          </label>
        )}

        {(tool === 'member' || tool === 'plate') && state.pending.length > 0 && (
          <span className="pending-chip">Picked: {state.pending.join(', ')}</span>
        )}

        {tool === 'support' && (
          <>
            <label>
              Support
              <select
                value={o.supportPreset}
                aria-label="Support type"
                onChange={(e) => set({ supportPreset: e.target.value as SupportPreset })}
              >
                {planeMode ? (
                  <>
                    <option value="fixed">Fixed</option>
                    <option value="pinned">Pinned</option>
                    <option value="rollerX">Roller (rolls along X)</option>
                    <option value="rollerY">Roller (rolls along Y)</option>
                  </>
                ) : (
                  <>
                    <option value="fixed">Fixed (all six)</option>
                    <option value="pinned">Pinned (ux uy uz)</option>
                    <option value="roller">Roller (uy only)</option>
                    <option value="custom">Custom…</option>
                  </>
                )}
                <option value="none">Remove support</option>
              </select>
            </label>
            {o.supportPreset === 'custom' && (
              <RestraintBoxes
                value={o.restraints}
                onChange={(restraints) => set({ restraints })}
                idPrefix="tool"
              />
            )}
            <button
              type="button"
              disabled={selection?.kind !== 'node'}
              title="Apply to every selected node"
              onClick={applySupportToSelection}
            >
              Apply to selected nodes
            </button>
          </>
        )}

        {tool === 'load' && (
          <>
            {projectCases(state.project).length > 1 && (
              <label>
                Load case
                <select
                  value={
                    projectCases(state.project).some((c) => c.id === o.loadCase)
                      ? o.loadCase
                      : projectCases(state.project)[0].id
                  }
                  aria-label="Load case of new loads"
                  onChange={(e) => set({ loadCase: e.target.value })}
                >
                  {projectCases(state.project).map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label>
              Load type
              <select
                value={o.loadKind}
                aria-label="Load type"
                onChange={(e) => set({ loadKind: e.target.value as LoadToolKind })}
              >
                {LOAD_KINDS.filter((l) => !planeMode || l.id !== 'face').map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.label}
                  </option>
                ))}
              </select>
            </label>
            {o.loadKind === 'face' && (
              <label>
                Face
                <select
                  value={o.loadFace}
                  aria-label="Solid face"
                  onChange={(e) => set({ loadFace: Number(e.target.value) as SolidFace })}
                >
                  {[1, 2, 3, 4, 5, 6].map((f) => (
                    <option key={f} value={f}>
                      Face {f}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label>
              Direction
              <select
                value={o.loadDirection}
                aria-label="Load direction"
                onChange={(e) => set({ loadDirection: e.target.value as GlobalDirection })}
              >
                <option value="globalY">Global Y (vertical)</option>
                <option value="globalX">Global X</option>
                {!planeMode && <option value="globalZ">Global Z</option>}
              </select>
            </label>
            <label>
              Value ({LOAD_TOOL_UNIT[o.loadKind]}, + along axis)
              <NumberField
                value={o.loadValue}
                label="Load value"
                onCommit={(loadValue) => set({ loadValue })}
              />
            </label>
            <button
              type="button"
              disabled={selection?.kind !== target}
              title={`Apply to every selected ${target}`}
              onClick={applyLoadToSelection}
            >
              Apply to selected {target}s
            </button>
          </>
        )}

        {plane && (
          <>
            {planeMode ? (
              <p className="tool-hint">Plane frame: new nodes go on the z = 0 plane.</p>
            ) : (
              <label>
                Working elevation Y (m)
                <NumberField
                  value={o.elevation}
                  label="Working elevation (m)"
                  onCommit={(elevation) => set({ elevation })}
                />
              </label>
            )}
            <label className="check">
              <input
                type="checkbox"
                checked={o.snap}
                onChange={(e) => set({ snap: e.target.checked })}
              />
              Snap to grid (G)
            </label>
            <label>
              Grid spacing (m)
              <select
                value={o.grid}
                aria-label="Grid spacing"
                onChange={(e) => set({ grid: Number(e.target.value) })}
              >
                {[0.1, 0.25, 0.5, 1, 2, 5].map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </label>
          </>
        )}
      </div>
    </section>
  );
}
