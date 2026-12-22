import { isPlane, resultSets } from '../model3d';
import { CAMERA_PRESETS, TOGGLES_3D } from './commands';
import { DIAGRAMS_3D, FIELDS_3D, fieldInfo } from './format3d';
import { PLANE_DIAGRAMS, useStore3D } from './store';
import type { ViewOptions3D } from './store';
import { IconButton, Tip } from './ui/IconButton';
import { Glyph, TOGGLE_GLYPHS } from './ui/icons';

/**
 * Which results are shown: one load case, one combination, or the envelope of the
 * combinations. Hidden when the model has a single case and no combinations.
 */
export function ResultsPicker3D({ className = 'results-picker' }: { className?: string }) {
  const { state, dispatch, solution } = useStore3D();
  const project = state.project;
  const sets = resultSets(project);
  if (sets.length <= 1) return null;
  const cases = sets.filter((s) => s.kind === 'case');
  const combos = sets.filter((s) => s.kind === 'combination');
  const value = solution.shown?.key ?? state.view.results;
  return (
    <select
      className={className}
      aria-label="Results shown"
      title="Show the results of one load case, one combination, or the envelope (max / min over the combinations)"
      value={sets.some((s) => s.key === value) || value === 'envelope' ? value : 'auto'}
      onChange={(e) => dispatch({ type: 'view', view: { results: e.target.value } })}
    >
      {!sets.some((s) => s.key === value) && value !== 'envelope' && (
        <option value="auto">Results…</option>
      )}
      <optgroup label="Load cases">
        {cases.map((s) => (
          <option key={s.key} value={s.key}>
            {s.name}
          </option>
        ))}
      </optgroup>
      {combos.length > 0 && (
        <optgroup label="Combinations">
          {combos.map((s) => (
            <option key={s.key} value={s.key}>
              {s.limit === 'service' ? 'SLS' : 'ULS'} · {s.name}
            </option>
          ))}
        </optgroup>
      )}
      <option value="envelope">
        Envelope ({combos.length > 0 ? `${combos.length} combinations` : 'all cases'})
      </option>
    </select>
  );
}

/** What the 3D viewer shows: member diagrams, contours and overlays. */
export function ViewBar3D() {
  const { state, dispatch } = useStore3D();
  const v = state.view;
  const { members, plates, solids } = state.project;
  const plane = isPlane(state.project);
  const diagrams = plane ? DIAGRAMS_3D.filter((d) => PLANE_DIAGRAMS.includes(d.id)) : DIAGRAMS_3D;
  const set = (view: Partial<ViewOptions3D>) => dispatch({ type: 'view', view });
  const groups = [
    { name: 'All', show: plates.length + solids.length > 0 },
    { name: 'Plates', show: plates.length > 0 },
    { name: 'Solids', show: solids.length > 0 },
  ];
  const toggles = TOGGLES_3D.filter((t) => t.key !== 'utilisation' || members.length > 0);
  return (
    <div className="viewbar" role="toolbar" aria-label="View">
      <ResultsPicker3D />
      {members.length > 0 && (
        <div className="segmented" role="group" aria-label="Member force diagram">
          <Tip label="No member diagram" shortcut="0">
            <button
              type="button"
              className={v.diagram === 'none' ? 'active' : ''}
              aria-pressed={v.diagram === 'none'}
              onClick={() => set({ diagram: 'none' })}
            >
              None
            </button>
          </Tip>
          {diagrams.map((d) => (
            <Tip
              key={d.id}
              label={`${d.title} (${d.unit})`}
              shortcut={String(DIAGRAMS_3D.indexOf(d) + 1)}
            >
              <button
                type="button"
                className={v.diagram === d.id ? 'active' : ''}
                aria-pressed={v.diagram === d.id}
                onClick={() => set({ diagram: d.id })}
              >
                {d.label}
              </button>
            </Tip>
          ))}
        </div>
      )}
      {plates.length + solids.length > 0 && (
        <select
          className="contour-picker"
          aria-label="Contour plot"
          value={v.contour}
          onChange={(e) => set({ contour: e.target.value as ViewOptions3D['contour'] })}
        >
          <option value="none">No contours</option>
          {groups
            .filter((g) => g.show)
            .map((g) => (
              <optgroup key={g.name} label={g.name === 'All' ? 'Contours' : g.name}>
                {FIELDS_3D.filter((f) => f.group === g.name).map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.label} ({f.unit})
                  </option>
                ))}
              </optgroup>
            ))}
        </select>
      )}
      <div className="toolbar-group layers" role="group" aria-label="Layers">
        {toggles.map((t) => (
          <IconButton
            key={t.key}
            label={t.label}
            hint={t.title}
            shortcut={t.shortcut}
            className={`toggle${v[t.key] ? ' on' : ''}`}
            pressed={v[t.key]}
            icon={<Glyph>{TOGGLE_GLYPHS[t.key]}</Glyph>}
            onClick={() => set({ [t.key]: !v[t.key] })}
          />
        ))}
      </div>
    </div>
  );
}

export function ViewPresets() {
  const { state, dispatch } = useStore3D();
  // Plane frame mode keeps the orthographic front view; only "Fit" applies.
  const presets = isPlane(state.project)
    ? CAMERA_PRESETS.filter((p) => p.id === 'fit')
    : CAMERA_PRESETS;
  return (
    <div className="viewer-presets" role="group" aria-label="Camera">
      {isPlane(state.project) && (
        <span className="plane-badge" title="Plane frame mode: XY plane, front view">
          Plane XY
        </span>
      )}
      {presets.map((p) => (
        <button
          key={p.id}
          type="button"
          className="ghost"
          title={p.title}
          aria-pressed={p.id !== 'fit' ? state.camera.preset === p.id : undefined}
          onClick={() => dispatch({ type: 'camera', preset: p.id })}
        >
          {p.label}
        </button>
      ))}
    </div>
  );
}

/** Deformation and diagram scale sliders over the bottom-right of the viewer. */
export function ScaleControls() {
  const { state, dispatch } = useStore3D();
  const v = state.view;
  return (
    <div className="canvas-controls">
      <label className="slider" title="Deformation scale">
        <span>Deform ×{v.deformScale.toFixed(1)}</span>
        <input
          type="range"
          min={0}
          max={5}
          step={0.1}
          value={v.deformScale}
          aria-label="Deformation scale"
          onChange={(e) =>
            dispatch({ type: 'view', view: { deformScale: Number(e.target.value) } })
          }
        />
      </label>
      <label className="slider" title="Diagram scale">
        <span>Diagram ×{v.diagramScale.toFixed(1)}</span>
        <input
          type="range"
          min={0.2}
          max={3}
          step={0.1}
          value={v.diagramScale}
          aria-label="Diagram scale"
          onChange={(e) =>
            dispatch({ type: 'view', view: { diagramScale: Number(e.target.value) } })
          }
        />
      </label>
    </div>
  );
}

const VIEW_NAMES: Record<string, string> = { iso: 'Iso', top: 'Top', front: 'Front', side: 'Side' };

/**
 * The viewport caption, CAD style, in the top-left corner: the view, what is drawn and which
 * results are shown, e.g. `[Iso] [Mz kN·m] [ULS 1.5 (D+L)]`.
 */
export function ViewportCaption() {
  const { state, solution } = useStore3D();
  const v = state.view;
  const project = state.project;
  const view = isPlane(project) ? 'Front XY' : (VIEW_NAMES[state.camera.preset] ?? 'Iso');
  const diagram = DIAGRAMS_3D.find((d) => d.id === v.diagram);
  const parts: string[] = [view];
  if (v.contour !== 'none') {
    const f = fieldInfo(v.contour);
    parts.push(`${f.label} ${f.unit}`);
  } else if (diagram && project.members.length > 0) {
    parts.push(`${diagram.label} ${diagram.unit}`);
  }
  if (state.advanced.mode !== null) parts.push(`Mode ${state.advanced.mode + 1}`);
  const shown = solution.shown;
  const sets = resultSets(project);
  if (shown && sets.length > 1) {
    const set = sets.find((s) => s.key === shown.key);
    parts.push(
      shown.kind === 'combination' && set
        ? `${set.limit === 'service' ? 'SLS' : 'ULS'} ${shown.name}`
        : shown.name,
    );
  }
  return (
    <div className="viewport-caption" aria-label="Viewport">
      {parts.map((p, k) => (
        <span key={k}>[{p}]</span>
      ))}
    </div>
  );
}
