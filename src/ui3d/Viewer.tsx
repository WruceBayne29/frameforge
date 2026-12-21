import { envelopeResults } from './envelope';
import { useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import type { Ref } from 'react';
import { colorMapCss, modeAsResult, moveNode, nodalField, resultPeaks3D } from '../model3d';
import type { AnalysisResult3D } from '../solver3d';
import { DIAGRAMS_3D, fieldInfo, fieldTitle, fmt, legendTicks } from './format3d';
import { clickAction, toolHint } from './interaction';
import { useStore3D } from './store';
import type { Pick3D, Solution3D } from './store';
import type { Vec3 } from './viewer/build';
import { readPalette } from './viewer/palette';
import { ViewerEngine } from './viewer/scene';

export interface ViewerHandle {
  /** The current view as a PNG data URL (null when WebGL is unavailable). */
  capture: () => string | null;
  /** Page coordinates of a node, or null when it is not visible. */
  nodeScreenPosition: (id: string) => { x: number; y: number } | null;
}

declare global {
  interface Window {
    /** The mounted 3D viewer, for scripts (reports, end-to-end tests). */
    frameforgeViewer3D?: ViewerHandle;
  }
}

const GRADIENT = `linear-gradient(to top, ${[0, 0.25, 0.5, 0.75, 1].map((t) => colorMapCss(t)).join(', ')})`;

/** Contour colour scale and diagram key, over the top-right of the viewer. */
function Legend({
  result,
  diagrams,
  envelope = 0,
}: {
  result: AnalysisResult3D | null;
  diagrams: boolean;
  /** Number of enveloped combinations when the envelope is shown. */
  envelope?: number;
}) {
  const { state } = useStore3D();
  const { project, view } = state;
  const field = useMemo(
    () => (result && view.contour !== 'none' ? nodalField(project, result, view.contour) : null),
    [project, result, view.contour],
  );
  const peaks = useMemo(() => (result ? resultPeaks3D(result) : null), [result]);
  const diagram = DIAGRAMS_3D.find((d) => d.id === view.diagram);
  const showField = field && Object.keys(field.values).length > 0;
  const showDiagram = diagrams && diagram && peaks && project.members.length > 0;
  if (envelope > 0) {
    return (
      <div className="legend3d" aria-label="Legend">
        <strong>
          Envelope{diagram && diagrams ? ` of ${diagram.label} (${diagram.unit})` : ''}
        </strong>
        <span className="muted">
          max and min over {envelope} {envelope === 1 ? 'set' : 'combinations'}; no deflected shape
          or contours
        </span>
      </div>
    );
  }
  if (!showField && !showDiagram) return null;
  const info = field ? fieldInfo(field.kind) : null;
  return (
    <div className="legend3d" aria-label="Legend">
      {showField && info && (
        <>
          <strong>{fieldTitle(field.kind)}</strong>
          <div className="legend3d-body">
            <div className="legend3d-bar" style={{ background: GRADIENT }} />
            <div className="legend3d-ticks">
              {legendTicks(field.min, field.max, info.factor).map((t, k) => (
                <span key={k}>{t}</span>
              ))}
            </div>
          </div>
          <span className="muted">
            min {fmt(field.min * info.factor)} · max {fmt(field.max * info.factor)}
          </span>
        </>
      )}
      {showDiagram && (
        <span className="diagram-key" title={diagram.title}>
          <strong>
            {diagram.label} ({diagram.unit})
          </strong>
          <span className="muted">peak {fmt(peaks[diagram.id])}</span>
        </span>
      )}
    </div>
  );
}

/** Period of one cycle of the mode-shape animation, s. */
const MODE_PERIOD = 1.6;

export function Viewer({ ref }: { ref?: Ref<ViewerHandle> }) {
  const { state, dispatch, solution, extras } = useStore3D();
  const container = useRef<HTMLDivElement>(null);
  const engine = useRef<ViewerEngine | null>(null);
  const [failed, setFailed] = useState(false);
  const [palette, setPalette] = useState(readPalette);
  const [cursor, setCursor] = useState<Vec3 | null>(null);
  const stateRef = useRef(state);
  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  // While a large model is being re-analysed, keep showing the last results.
  const lastResult = useRef<AnalysisResult3D | null>(null);
  useEffect(() => {
    if (!solution.pending) lastResult.current = solution.result;
  }, [solution]);
  const result = solution.pending ? lastResult.current : solution.result;
  const lastDesign = useRef<Solution3D['design'] | null>(null);
  useEffect(() => {
    if (!solution.pending) lastDesign.current = solution.design;
  }, [solution]);
  const design = solution.pending ? lastDesign.current : solution.design;
  // The envelope as max / min results; while pending, the last one shown.
  const lastEnvelope = useRef<Solution3D['envelope']>(null);
  useEffect(() => {
    if (!solution.pending) lastEnvelope.current = solution.envelope;
  }, [solution]);
  const envelopeSource = solution.pending ? lastEnvelope.current : solution.envelope;
  const envelope = useMemo(
    () => (envelopeSource && result ? envelopeResults(envelopeSource, result) : null),
    [envelopeSource, result],
  );

  useEffect(() => {
    const observer = new MutationObserver(() => setPalette(readPalette()));
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme'],
    });
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const element = container.current;
    if (!element) return;
    let created: ViewerEngine;
    try {
      created = new ViewerEngine(element, {
        onClick: (hit, additive) => {
          const action = clickAction(stateRef.current, { ...hit, additive });
          if (action) dispatch(action);
        },
        onHover: (hit) => setCursor(hit.plane),
        onDragStart: (node) => dispatch({ type: 'dragStart', node }),
        onDrag: (node, point) => {
          const project = stateRef.current.project;
          dispatch({ type: 'drag', project: moveNode(project, node, ...point) });
          setCursor(point);
        },
      });
    } catch {
      setFailed(true);
      return;
    }
    engine.current = created;
    return () => {
      created.dispose();
      engine.current = null;
    };
  }, [dispatch]);

  const problem = useMemo<Pick3D | null>(() => {
    const e = solution.error;
    if (!e) return null;
    if (e.nodeId) return { kind: 'node', id: e.nodeId };
    if (e.elementId) {
      const p = state.project;
      if (p.members.some((m) => m.id === e.elementId)) return { kind: 'member', id: e.elementId };
      if (p.plates.some((x) => x.id === e.elementId)) return { kind: 'plate', id: e.elementId };
      if (p.solids.some((x) => x.id === e.elementId)) return { kind: 'solid', id: e.elementId };
    }
    return null;
  }, [solution.error, state.project]);

  // The mode shape being animated, drawn as a deflected shape.
  const modeIndex = state.advanced.mode;
  const mode = modeIndex !== null ? (extras.modal?.modes[modeIndex] ?? null) : null;
  const modeResult = useMemo(
    () => (mode ? modeAsResult(state.project, mode) : null),
    [mode, state.project],
  );

  const influence = state.advanced.influence ? extras.influence : null;

  useEffect(() => {
    // While an influence line is shown the member diagrams and reactions step aside.
    const base = influence
      ? { ...state.view, diagram: 'none' as const, reactions: false }
      : state.view;
    // The envelope has no deflected shape or stress contours: only forces and reactions.
    const view = envelope ? { ...base, deformed: false, contour: 'none' as const } : base;
    const input = {
      project: state.project,
      result,
      design,
      influence,
      envelope: influence ? null : envelope,
      view,
      selection: state.selection,
      pending: state.pending,
      tool: state.tool,
      toolOptions: state.toolOptions,
      palette,
      problem,
    };
    if (!modeResult) {
      engine.current?.update(input);
      return;
    }
    // Animate: scale the mode shape by sin(2πt / T) every frame.
    const modeView = {
      ...state.view,
      deformed: true,
      diagram: 'none' as const,
      contour: 'none' as const,
      reactions: false,
      utilisation: false,
    };
    const start = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const phase = Math.sin((((now - start) / 1000) * 2 * Math.PI) / MODE_PERIOD);
      engine.current?.update({
        ...input,
        result: modeResult,
        design: null,
        view: { ...modeView, deformScale: 2.2 * state.view.deformScale * phase },
      });
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [
    state.project,
    result,
    design,
    state.view,
    state.selection,
    state.pending,
    state.tool,
    state.toolOptions,
    palette,
    problem,
    modeResult,
    influence,
    envelope,
  ]);

  const { preset, count } = state.camera;
  useEffect(() => {
    engine.current?.setCamera(preset);
  }, [preset, count]);

  const handle = useMemo<ViewerHandle>(
    () => ({
      capture: () => engine.current?.capture() ?? null,
      nodeScreenPosition: (id) => engine.current?.nodeScreenPosition(id) ?? null,
    }),
    [],
  );
  useImperativeHandle(ref, () => handle, [handle]);
  useEffect(() => {
    window.frameforgeViewer3D = handle;
    return () => {
      if (window.frameforgeViewer3D === handle) delete window.frameforgeViewer3D;
    };
  }, [handle]);

  const hint = toolHint(state);
  return (
    <div className="viewer3d" ref={container} data-testid="viewer3d">
      {failed && (
        <div className="empty-hint">
          <strong>3D view unavailable</strong>
          <span>This browser could not start WebGL. The tables and results still work.</span>
        </div>
      )}
      {hint && <div className="canvas-hint">{hint}</div>}
      {mode && modeIndex !== null ? (
        <div className="legend3d" aria-label="Mode shape">
          <strong>Mode {modeIndex + 1}</strong>
          <span className="muted">
            f = {fmt(mode.frequency)} Hz · T = {fmt(mode.period)} s
          </span>
        </div>
      ) : (
        <Legend
          result={envelope ? null : result}
          diagrams={!influence}
          envelope={envelope ? (solution.all?.envelopeKeys.length ?? 0) : 0}
        />
      )}
      {cursor && (
        <div className="canvas-readout">
          x {fmt(cursor[0])} · y {fmt(cursor[1])} · z {fmt(cursor[2])} m
        </div>
      )}
    </div>
  );
}
