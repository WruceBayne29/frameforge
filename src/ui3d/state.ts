/**
 * State of the 3D workspace and its reducer. Pure (no React), so it is unit-tested directly.
 */
import {
  addLoad,
  deleteLoad,
  deleteMember,
  deleteNode,
  deletePlate,
  deleteSolid,
  DEFAULT_PLATE_THICKNESS,
  DEFAULT_SECTION_3D,
  analyzeProjectCases,
  defaultLoadPath3D,
  designProject3D,
  influenceProject3D,
  modalProject3D,
  FIXED_SUPPORT,
  isPlane,
  PINNED_SUPPORT,
  ROLLER_SUPPORT,
  setSupport,
  SUPPORT_2D_RESTRAINTS,
} from '../model3d';
import type {
  DiagramKind3D,
  FieldKind,
  MemberDesign3D,
  ProjectResults3D,
  GlobalDirection,
  MemberType3D,
  NewLoad3D,
  Project3D,
  Restraints6,
  SolidFace,
} from '../model3d';
import { SolverError } from '../solver3d';
import type {
  AnalysisResult3D,
  Envelope3D,
  InfluenceLine3D,
  InfluenceTarget3D,
  ModalResult3D,
} from '../solver3d';

export type Tool3D = 'select' | 'node' | 'member' | 'plate' | 'support' | 'load' | 'delete';
export type SelectionKind = 'node' | 'member' | 'plate' | 'solid' | 'load';

export interface Selection3D {
  kind: SelectionKind;
  ids: string[];
}

/** One thing under the pointer. */
export interface Pick3D {
  kind: SelectionKind;
  id: string;
}

/**
 * Support presets. `roller` is the 3D roller (free to slide horizontally in X and Z);
 * `rollerX` / `rollerY` are the plane-frame rollers that roll along X / Y.
 */
export type SupportPreset =
  'fixed' | 'pinned' | 'roller' | 'rollerX' | 'rollerY' | 'custom' | 'none';

/** Presets offered in plane frame mode (the 2D support kinds). */
export const PLANE_SUPPORT_PRESETS: readonly SupportPreset[] = [
  'fixed',
  'pinned',
  'rollerX',
  'rollerY',
  'none',
];
export type LoadToolKind = 'nodal' | 'distributed' | 'point' | 'pressure' | 'face';
export type CameraPreset = 'iso' | 'top' | 'front' | 'side' | 'fit';

export interface ViewOptions3D {
  diagram: 'none' | DiagramKind3D;
  contour: 'none' | FieldKind;
  deformed: boolean;
  reactions: boolean;
  loads: boolean;
  supports: boolean;
  labels: boolean;
  grid: boolean;
  /** Multipliers applied on top of the automatic scales. */
  deformScale: number;
  diagramScale: number;
  /** Colour members by their IS 800 utilisation ratio. */
  utilisation: boolean;
  /**
   * Results shown: `auto` (the first combination, else the first case), a set key
   * (`case:<id>` / `combo:<id>`) or `envelope`.
   */
  results: string;
  /** Load cases whose loads are hidden in the view. */
  hiddenCases: string[];
}

export interface ToolOptions3D {
  snap: boolean;
  /** Snap spacing on the working plane, m. */
  grid: number;
  /** Height (global Y) of the horizontal working plane new nodes are placed on, m. */
  elevation: number;
  memberType: MemberType3D;
  section: string;
  /** Plate thickness for the plate tool, mm. */
  thickness: number;
  supportPreset: SupportPreset;
  /** Restraints used by the "custom" support preset. */
  restraints: Restraints6;
  loadKind: LoadToolKind;
  /** kN, kN/m or kN/m² depending on the kind; positive acts along the + axis. */
  loadValue: number;
  loadDirection: GlobalDirection;
  /** Face used by solid face loads. */
  loadFace: SolidFace;
  /** Load case new loads go to ('' : the first case). */
  loadCase: string;
}

/** Optional analyses beyond statics, shown in the Advanced tab. */
export interface AdvancedState3D {
  /** Compute natural frequencies and mode shapes. */
  modal: boolean;
  /** Index of the mode drawn (animated) in the viewer, or null. */
  mode: number | null;
  /** Response whose influence line is computed and drawn, or null. */
  influence: InfluenceTarget3D | null;
}

export interface AppState3D {
  project: Project3D;
  past: Project3D[];
  future: Project3D[];
  selection: Selection3D | null;
  tool: Tool3D;
  /** Nodes clicked so far by the member / plate tool. */
  pending: string[];
  toolOptions: ToolOptions3D;
  view: ViewOptions3D;
  /** Latest camera request; `count` changes whenever the viewer should act on it. */
  camera: { preset: CameraPreset; count: number };
  advanced: AdvancedState3D;
}

export type Action3D =
  | { type: 'load'; project: Project3D }
  | { type: 'edit'; project: Project3D; selection?: Selection3D | null; pending?: string[] }
  /** Start of a node drag: the current model goes on the undo stack once. */
  | { type: 'dragStart'; node: string }
  /** A step of a node drag: replaces the model without adding to the undo history. */
  | { type: 'drag'; project: Project3D }
  | { type: 'undo' }
  | { type: 'redo' }
  | { type: 'select'; selection: Selection3D | null }
  | { type: 'pick'; pick: Pick3D | null; additive: boolean }
  | { type: 'tool'; tool: Tool3D }
  | { type: 'pending'; pending: string[] }
  | { type: 'toolOptions'; options: Partial<ToolOptions3D> }
  | { type: 'view'; view: Partial<ViewOptions3D> }
  | { type: 'camera'; preset: CameraPreset }
  | { type: 'advanced'; advanced: Partial<AdvancedState3D> };

export const HISTORY_LIMIT = 100;

export const DEFAULT_VIEW_3D: ViewOptions3D = {
  diagram: 'Mz',
  contour: 'none',
  deformed: true,
  reactions: true,
  loads: true,
  supports: true,
  labels: true,
  grid: true,
  deformScale: 1,
  diagramScale: 1,
  utilisation: false,
  results: 'auto',
  hiddenCases: [],
};

export const DEFAULT_TOOL_OPTIONS_3D: ToolOptions3D = {
  snap: true,
  grid: 0.5,
  elevation: 0,
  memberType: 'beam',
  section: DEFAULT_SECTION_3D,
  thickness: DEFAULT_PLATE_THICKNESS,
  supportPreset: 'fixed',
  restraints: [true, true, true, false, false, false],
  loadKind: 'nodal',
  loadValue: -10,
  loadDirection: 'globalY',
  loadFace: 2,
  loadCase: '',
};

/** View defaults that suit a model: what to plot depends on what it is made of. */
export function viewFor(project: Project3D, current: ViewOptions3D): ViewOptions3D {
  const { members, plates, solids } = project;
  const allTruss = members.length > 0 && members.every((m) => m.type === 'truss');
  const elements = elementCount(project);
  return {
    ...current,
    diagram: members.length === 0 ? 'none' : allTruss ? 'N' : 'Mz',
    contour: plates.length > 0 ? 'plateVonMisesTop' : solids.length > 0 ? 'solidVonMises' : 'none',
    labels: elements <= 40 && project.nodes.length <= 40,
    results: 'auto',
    hiddenCases: [],
  };
}

const elementCount = (p: Project3D) => p.members.length + p.plates.length + p.solids.length;

/**
 * Adjusts the view when an edit changes what the model is made of: the first plates or
 * solids switch a contour plot on, the first members a diagram, and id labels go off when the
 * model grows past the size where they are readable.
 */
export function adaptView(before: Project3D, after: Project3D, view: ViewOptions3D): ViewOptions3D {
  const defaults = viewFor(after, view);
  let next = view;
  const surfaces = (p: Project3D) => p.plates.length + p.solids.length;
  if (surfaces(before) === 0 && surfaces(after) > 0 && view.contour === 'none') {
    next = { ...next, contour: defaults.contour };
  }
  if (before.members.length === 0 && after.members.length > 0 && view.diagram === 'none') {
    next = { ...next, diagram: defaults.diagram };
  }
  const big = (p: Project3D) => elementCount(p) > 40 || p.nodes.length > 40;
  if (view.labels && !big(before) && big(after)) next = { ...next, labels: false };
  return next;
}

/**
 * Tool options that suit a model: plane frames get the 2D support kinds and in-plane load
 * directions.
 */
export function optionsFor(project: Project3D, current: ToolOptions3D): ToolOptions3D {
  if (isPlane(project)) {
    const next = { ...current };
    if (!PLANE_SUPPORT_PRESETS.includes(current.supportPreset)) next.supportPreset = 'fixed';
    if (current.loadDirection === 'globalZ') next.loadDirection = 'globalY';
    if (current.loadKind === 'face') next.loadKind = 'nodal';
    return next;
  }
  if (current.supportPreset === 'rollerX' || current.supportPreset === 'rollerY') {
    return { ...current, supportPreset: 'roller' };
  }
  return current;
}

export function initialState3D(project: Project3D): AppState3D {
  return {
    project,
    past: [],
    future: [],
    selection: null,
    tool: 'select',
    pending: [],
    toolOptions: optionsFor(project, DEFAULT_TOOL_OPTIONS_3D),
    view: viewFor(project, DEFAULT_VIEW_3D),
    camera: { preset: isPlane(project) ? 'front' : 'iso', count: 0 },
    advanced: { modal: false, mode: null, influence: null },
  };
}

function idsOf(project: Project3D, kind: SelectionKind): Array<{ id: string }> {
  switch (kind) {
    case 'node':
      return project.nodes;
    case 'member':
      return project.members;
    case 'plate':
      return project.plates;
    case 'solid':
      return project.solids;
    case 'load':
      return project.loads;
  }
}

/** Drops selected ids that no longer exist in the project. */
export function validSelection(
  project: Project3D,
  selection: Selection3D | null,
): Selection3D | null {
  if (!selection) return null;
  const known = new Set(idsOf(project, selection.kind).map((item) => item.id));
  const ids = selection.ids.filter((id) => known.has(id));
  if (ids.length === selection.ids.length) return selection.ids.length > 0 ? selection : null;
  return ids.length > 0 ? { kind: selection.kind, ids } : null;
}

/**
 * Selection after clicking something. A plain click selects just that item (or nothing when
 * the click hit empty space). An additive (shift) click toggles the item in a selection of
 * the same kind, starts a new selection for another kind and keeps the selection on a miss.
 */
export function pickSelection(
  current: Selection3D | null,
  pick: Pick3D | null,
  additive: boolean,
): Selection3D | null {
  if (!pick) return additive ? current : null;
  if (!additive || !current || current.kind !== pick.kind) {
    return { kind: pick.kind, ids: [pick.id] };
  }
  const ids = current.ids.includes(pick.id)
    ? current.ids.filter((id) => id !== pick.id)
    : [...current.ids, pick.id];
  return ids.length > 0 ? { kind: pick.kind, ids } : null;
}

export function isSelected(selection: Selection3D | null, kind: SelectionKind, id: string) {
  return !!selection && selection.kind === kind && selection.ids.includes(id);
}

/** Every item of one kind, as a selection. */
export function selectAll(project: Project3D, kind: SelectionKind): Selection3D | null {
  const ids = idsOf(project, kind).map((item) => item.id);
  return ids.length > 0 ? { kind, ids } : null;
}

/** Deletes everything in the selection. */
export function deleteSelection(project: Project3D, selection: Selection3D | null): Project3D {
  if (!selection) return project;
  const remove = {
    node: deleteNode,
    member: deleteMember,
    plate: deletePlate,
    solid: deleteSolid,
    load: deleteLoad,
  }[selection.kind];
  return selection.ids.reduce((p, id) => remove(p, id), project);
}

export function restraintsForPreset(
  preset: SupportPreset,
  custom: Restraints6,
): Restraints6 | null {
  switch (preset) {
    case 'fixed':
      return [...FIXED_SUPPORT];
    case 'pinned':
      return [...PINNED_SUPPORT];
    case 'roller':
      return [...ROLLER_SUPPORT];
    case 'rollerX':
    case 'rollerY':
      return [...SUPPORT_2D_RESTRAINTS[preset]];
    case 'custom':
      return [...custom];
    case 'none':
      return null;
  }
}

/** Which support preset a set of restraints is, for display. */
export function presetOf(restraints: Restraints6 | undefined, plane = false): SupportPreset {
  if (!restraints || !restraints.some(Boolean)) return 'none';
  if (plane) {
    // Only the in-plane restraints (ux, uy, rz) matter in plane frame mode.
    const [ux, uy, , , , rz] = restraints;
    if (ux && uy) return rz ? 'fixed' : 'pinned';
    if (!rz && uy) return 'rollerX';
    if (!rz && ux) return 'rollerY';
    return ux || uy || rz ? 'custom' : 'none';
  }
  const same = (other: Restraints6) => other.every((v, k) => v === restraints[k]);
  if (same(FIXED_SUPPORT)) return 'fixed';
  if (same(PINNED_SUPPORT)) return 'pinned';
  if (same(ROLLER_SUPPORT)) return 'roller';
  return 'custom';
}

/** Applies the support tool to nodes: sets the preset, or removes supports for "none". */
export function applySupport(
  project: Project3D,
  nodes: readonly string[],
  options: Pick<ToolOptions3D, 'supportPreset' | 'restraints'>,
): Project3D {
  const restraints = restraintsForPreset(options.supportPreset, options.restraints);
  return nodes.reduce((p, node) => setSupport(p, node, restraints), project);
}

/** The kind of element a load-tool kind is applied to. */
export const LOAD_TOOL_TARGET: Record<LoadToolKind, SelectionKind> = {
  nodal: 'node',
  distributed: 'member',
  point: 'member',
  pressure: 'plate',
  face: 'solid',
};

export const LOAD_TOOL_UNIT: Record<LoadToolKind, string> = {
  nodal: 'kN',
  distributed: 'kN/m',
  point: 'kN',
  pressure: 'kN/m²',
  face: 'kN/m²',
};

/** The load the load tool would put on the given targets, or null when the kind mismatches. */
export function toolLoad(
  project: Project3D,
  options: Pick<ToolOptions3D, 'loadKind' | 'loadValue' | 'loadDirection' | 'loadFace'>,
  kind: SelectionKind,
  ids: string[],
): NewLoad3D | null {
  if (ids.length === 0 || LOAD_TOOL_TARGET[options.loadKind] !== kind) return null;
  const { loadValue: value, loadDirection: direction } = options;
  switch (options.loadKind) {
    case 'nodal':
      return {
        kind: 'nodal',
        nodes: ids,
        fx: direction === 'globalX' ? value : 0,
        fy: direction === 'globalY' ? value : 0,
        fz: direction === 'globalZ' ? value : 0,
        mx: 0,
        my: 0,
        mz: 0,
      };
    case 'distributed':
      return { kind: 'distributed', members: ids, direction, w1: value };
    case 'point': {
      // Mid-span of the first member; edit the position afterwards in Properties.
      const member = project.members.find((m) => m.id === ids[0]);
      const a = project.nodes.find((n) => n.id === member?.i);
      const b = project.nodes.find((n) => n.id === member?.j);
      const length = a && b ? Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) : 0;
      return { kind: 'point', members: ids, direction, P: value, a: length / 2 };
    }
    case 'pressure':
      return { kind: 'pressure', plates: ids, direction, p: value };
    case 'face':
      return { kind: 'face', solids: ids, face: options.loadFace, direction, p: value };
  }
}

/** Adds the load tool's load to the targets; returns null when nothing can be added. */
export function applyToolLoad(
  project: Project3D,
  options: ToolOptions3D,
  kind: SelectionKind,
  ids: string[],
): { project: Project3D; id: string } | null {
  const load = toolLoad(project, options, kind, ids);
  // New loads go to the chosen case (addLoad falls back to the first case).
  return load ? addLoad(project, { ...load, case: options.loadCase || undefined }) : null;
}

/**
 * Switching plane frame mode on or off (by an edit, undo or redo) also switches the camera,
 * the tool options and the default diagram.
 */
function followPlane(before: AppState3D, after: AppState3D): AppState3D {
  const plane = isPlane(after.project);
  if (plane === isPlane(before.project)) return after;
  const view =
    plane && !PLANE_DIAGRAMS.includes(after.view.diagram)
      ? viewFor(after.project, after.view)
      : after.view;
  return {
    ...after,
    view,
    toolOptions: optionsFor(after.project, after.toolOptions),
    camera: { preset: plane ? 'front' : 'iso', count: after.camera.count + 1 },
  };
}

/** Member diagrams that exist in plane frame mode. */
export const PLANE_DIAGRAMS: ReadonlyArray<ViewOptions3D['diagram']> = ['none', 'N', 'Vy', 'Mz'];

export function reducer3D(state: AppState3D, action: Action3D): AppState3D {
  return followPlane(state, reduce(state, action));
}

function reduce(state: AppState3D, action: Action3D): AppState3D {
  switch (action.type) {
    case 'load':
      return {
        ...state,
        project: action.project,
        // Loading is undoable, so opening an example never destroys unsaved work.
        past: [...state.past, state.project].slice(-HISTORY_LIMIT),
        future: [],
        selection: null,
        pending: [],
        tool: 'select',
        view: viewFor(action.project, state.view),
        camera: {
          preset: isPlane(action.project) ? 'front' : 'iso',
          count: state.camera.count + 1,
        },
        toolOptions: optionsFor(action.project, state.toolOptions),
        advanced: { ...state.advanced, mode: null, influence: null },
      };
    case 'edit': {
      if (action.project === state.project) {
        if (action.selection === undefined && action.pending === undefined) return state;
        return {
          ...state,
          selection:
            action.selection === undefined
              ? state.selection
              : validSelection(state.project, action.selection),
          pending: action.pending ?? state.pending,
        };
      }
      const selection = action.selection === undefined ? state.selection : action.selection;
      const nodes = new Set(action.project.nodes.map((n) => n.id));
      return {
        ...state,
        view: adaptView(state.project, action.project, state.view),
        project: action.project,
        past: [...state.past, state.project].slice(-HISTORY_LIMIT),
        future: [],
        selection: validSelection(action.project, selection),
        pending: (action.pending ?? state.pending).filter((id) => nodes.has(id)),
      };
    }
    case 'dragStart':
      return {
        ...state,
        past: [...state.past, state.project].slice(-HISTORY_LIMIT),
        future: [],
        selection: { kind: 'node', ids: [action.node] },
      };
    case 'drag':
      return action.project === state.project ? state : { ...state, project: action.project };
    case 'undo': {
      const previous = state.past[state.past.length - 1];
      if (!previous) return state;
      return {
        ...state,
        project: previous,
        past: state.past.slice(0, -1),
        future: [state.project, ...state.future],
        selection: validSelection(previous, state.selection),
        pending: [],
      };
    }
    case 'redo': {
      const next = state.future[0];
      if (!next) return state;
      return {
        ...state,
        project: next,
        past: [...state.past, state.project],
        future: state.future.slice(1),
        selection: validSelection(next, state.selection),
        pending: [],
      };
    }
    case 'select':
      return { ...state, selection: validSelection(state.project, action.selection) };
    case 'pick':
      return {
        ...state,
        selection: pickSelection(state.selection, action.pick, action.additive),
      };
    case 'tool':
      return state.tool === action.tool && state.pending.length === 0
        ? state
        : { ...state, tool: action.tool, pending: [] };
    case 'pending':
      return { ...state, pending: action.pending };
    case 'toolOptions':
      return { ...state, toolOptions: { ...state.toolOptions, ...action.options } };
    case 'view':
      return { ...state, view: { ...state.view, ...action.view } };
    case 'camera':
      return { ...state, camera: { preset: action.preset, count: state.camera.count + 1 } };
    case 'advanced': {
      const advanced = { ...state.advanced, ...action.advanced };
      if (!advanced.modal) advanced.mode = null;
      return { ...state, advanced };
    }
  }
}

export interface SolveError3D {
  message: string;
  nodeId?: string;
  /** Id of the member, plate or solid the solver blames, when it names one. */
  elementId?: string;
}

/** The results being shown. */
export interface ShownSet3D {
  key: string;
  name: string;
  kind: 'case' | 'combination' | 'envelope';
}

export interface Solution3D {
  /** The project this solution belongs to. */
  project: Project3D;
  /**
   * Results of the shown case or combination. With the envelope shown: the first enveloped
   * set (for displacements, which are not enveloped).
   */
  result: AnalysisResult3D | null;
  /** Every case and combination, and the envelope. */
  all: ProjectResults3D | null;
  /** What `result` is. */
  shown: ShownSet3D | null;
  /** The envelope, when it is what is shown. */
  envelope: Envelope3D | null;
  /** IS 800 checks of the rolled-steel members (empty without a result). */
  design: Record<string, MemberDesign3D>;
  error: SolveError3D | null;
  /** True while a large model waits to be re-analysed. */
  pending: boolean;
}

export interface Extras3D {
  modal: ModalResult3D | null;
  modalError: string | null;
  influence: InfluenceLine3D | null;
  influenceError: string | null;
  /** Members the moving unit load travels along. */
  influencePath: string[];
}

const message = (e: unknown) => (e instanceof Error ? e.message : 'The calculation failed.');

/** Runs the optional analyses that are switched on; never throws. */
export function solveExtras3D(project: Project3D, advanced: AdvancedState3D): Extras3D {
  const extras: Extras3D = {
    modal: null,
    modalError: null,
    influence: null,
    influenceError: null,
    influencePath: [],
  };
  if (project.members.length + project.plates.length + project.solids.length === 0) return extras;
  if (advanced.modal) {
    try {
      extras.modal = modalProject3D(project, 6);
    } catch (e) {
      extras.modalError = message(e);
    }
  }
  if (advanced.influence && project.members.length > 0) {
    extras.influencePath = defaultLoadPath3D(project);
    try {
      extras.influence = influenceProject3D(project, advanced.influence, extras.influencePath);
    } catch (e) {
      extras.influenceError = message(e);
    }
  }
  return extras;
}

/** Rough number of equations, used to decide whether to analyse immediately. */
export function estimatedEquations(project: Project3D): number {
  const shells = project.members.some((m) => m.type === 'beam') || project.plates.length > 0;
  return project.nodes.length * (shells ? 6 : 3);
}

/** The set `results` (a view setting) stands for, if the solution has it. */
export function resolveShown(all: ProjectResults3D, results: string): ShownSet3D {
  if (results === 'envelope') return { key: 'envelope', name: 'Envelope', kind: 'envelope' };
  const set =
    all.sets.find((s) => s.key === results) ??
    all.sets.find((s) => s.kind === 'combination') ??
    all.sets[0];
  return { key: set.key, name: set.name, kind: set.kind };
}

/** A solution showing another case, combination or the envelope (no re-analysis). */
export function selectResults(solution: Solution3D, results: string): Solution3D {
  const all = solution.all;
  if (!all) return solution;
  const shown = resolveShown(all, results);
  if (shown.kind === 'envelope') {
    return { ...solution, shown, envelope: all.envelope, result: all.results[all.envelopeKeys[0]] };
  }
  return { ...solution, shown, envelope: null, result: all.results[shown.key] };
}

/**
 * Runs the analysis of every load case and combination, and the design checks; never
 * throws. `results` picks what `result` holds (see `ViewOptions3D.results`).
 */
export function solveProject3D(project: Project3D, results = 'auto'): Solution3D {
  const empty = project.members.length + project.plates.length + project.solids.length === 0;
  const none = {
    project,
    result: null,
    all: null,
    shown: null,
    envelope: null,
    design: {},
    pending: false,
  };
  if (project.nodes.length === 0 || empty) return { ...none, error: null };
  try {
    const all = analyzeProjectCases(project);
    return selectResults(
      {
        ...none,
        all,
        design: designProject3D(project, all),
        error: null,
      },
      results,
    );
  } catch (e) {
    if (e instanceof SolverError) {
      return { ...none, error: { message: e.message, nodeId: e.nodeId, elementId: e.memberId } };
    }
    return {
      ...none,
      error: { message: e instanceof Error ? e.message : 'Unexpected error during analysis.' },
    };
  }
}
