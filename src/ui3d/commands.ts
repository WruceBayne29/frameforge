/**
 * Every action the workspace offers, in one list: the menu bar, the command palette and the
 * keyboard shortcuts are built from it, so they cannot drift apart. Pure (no React), so it is
 * unit tested in Node.
 */
import { EXAMPLES_3D } from '../examples3d';
import { emptyProject3D, isPlane, resultSets } from '../model3d';
import type { FieldKind, Project3D } from '../model3d';
import { DIAGRAMS_3D, FIELDS_3D } from './format3d';
import { deleteSelection, PLANE_DIAGRAMS } from './state';
import type { Action3D, AppState3D, CameraPreset, Tool3D, ViewOptions3D } from './state';

/** Side panel tabs. */
export type PanelTab =
  'properties' | 'tables' | 'loads' | 'generate' | 'results' | 'design' | 'advanced';

export const PANEL_TABS: Array<{ id: PanelTab; label: string }> = [
  { id: 'properties', label: 'Properties' },
  { id: 'tables', label: 'Tables' },
  { id: 'loads', label: 'Load cases' },
  { id: 'generate', label: 'Generate' },
  { id: 'results', label: 'Results' },
  { id: 'design', label: 'Design' },
  { id: 'advanced', label: 'Advanced' },
];

export const TOOL_INFO: Array<{ id: Tool3D; label: string; key: string; hint: string }> = [
  {
    id: 'select',
    label: 'Select',
    key: 'V',
    hint: 'Click to select, Shift+click to add; drag to orbit, right-drag to pan',
  },
  {
    id: 'node',
    label: 'Node',
    key: 'N',
    hint: 'Type coordinates, or click the grid at the working elevation',
  },
  {
    id: 'member',
    label: 'Member',
    key: 'M',
    hint: 'Click two nodes (or grid points); keep clicking to chain',
  },
  {
    id: 'plate',
    label: 'Plate',
    key: 'P',
    hint: 'Click four corner nodes in order around the plate',
  },
  {
    id: 'support',
    label: 'Support',
    key: 'S',
    hint: 'Click a node, or apply to the selected nodes',
  },
  { id: 'load', label: 'Load', key: 'L', hint: 'Click an element, or apply to the selection' },
  { id: 'delete', label: 'Delete', key: 'X', hint: 'Click anything to delete it' },
];

export const DIAGRAM_KEYS: Record<string, ViewOptions3D['diagram']> = {
  '0': 'none',
  '1': 'N',
  '2': 'Vy',
  '3': 'Vz',
  '4': 'T',
  '5': 'My',
  '6': 'Mz',
};

export type Toggle3D =
  'deformed' | 'reactions' | 'loads' | 'supports' | 'labels' | 'grid' | 'utilisation';

export const TOGGLES_3D: Array<{ key: Toggle3D; label: string; title: string; shortcut?: string }> =
  [
    { key: 'deformed', label: 'Deformed', title: 'Deflected shape', shortcut: 'D' },
    { key: 'reactions', label: 'Reactions', title: 'Support reactions', shortcut: 'R' },
    { key: 'loads', label: 'Loads', title: 'Applied loads' },
    { key: 'supports', label: 'Supports', title: 'Support symbols' },
    { key: 'labels', label: 'Labels', title: 'Node and element ids' },
    { key: 'grid', label: 'Grid', title: 'Ground grid' },
    {
      key: 'utilisation',
      label: 'Utilisation',
      title: 'Colour members by IS 800 utilisation',
      shortcut: 'U',
    },
  ];

export const CAMERA_PRESETS: Array<{ id: CameraPreset; label: string; title: string }> = [
  { id: 'iso', label: 'Iso', title: 'Isometric view' },
  { id: 'top', label: 'Top', title: 'View from above (plan)' },
  { id: 'front', label: 'Front', title: 'View along −Z (elevation)' },
  { id: 'side', label: 'Side', title: 'View along −X (side elevation)' },
  { id: 'fit', label: 'Fit', title: 'Fit the model to the window' },
];

/** Contour plots that make sense for the model, in menu order. */
export function contourCycle(project: Project3D): Array<'none' | FieldKind> {
  const groups = new Set<string>();
  if (project.plates.length + project.solids.length > 0) groups.add('All');
  if (project.plates.length > 0) groups.add('Plates');
  if (project.solids.length > 0) groups.add('Solids');
  return ['none', ...FIELDS_3D.filter((f) => groups.has(f.group)).map((f) => f.id)];
}

export type CommandGroup =
  | 'File'
  | 'Edit'
  | 'Tools'
  | 'View'
  | 'Diagrams'
  | 'Results'
  | 'Analysis'
  | 'Examples'
  | 'Settings'
  | 'Help';

export interface Command {
  id: string;
  group: CommandGroup;
  label: string;
  /** Extra words the palette matches on. */
  keywords?: string[];
  /** Shown as keycaps, e.g. `Ctrl K` or `D`. */
  shortcut?: string;
  disabled?: boolean;
  /** For on / off settings and the current choice of a set. */
  checked?: boolean;
  run: () => void;
}

/** What the commands act on besides the model store. */
export interface CommandHost {
  theme: 'light' | 'dark';
  toggleTheme: () => void;
  showTab: (tab: PanelTab) => void;
  openHelp: () => void;
  openImport: () => void;
  openFile: () => void;
  save: () => void;
  share: () => void;
  report: () => void;
  image: () => void;
  openPalette?: () => void;
}

export interface CommandInput {
  state: AppState3D;
  dispatch: (action: Action3D) => void;
  /** The analysis succeeded (a report can be made). */
  solved: boolean;
  host: CommandHost;
}

/** Shortcut text with the platform's modifier key. */
export function modKey(mac: boolean): string {
  return mac ? '⌘' : 'Ctrl';
}

export function buildCommands(
  { state, dispatch, solved, host }: CommandInput,
  mac = false,
): Command[] {
  const mod = modKey(mac);
  const p = state.project;
  const v = state.view;
  const plane = isPlane(p);
  const view = (patch: Partial<ViewOptions3D>) => dispatch({ type: 'view', view: patch });
  const out: Command[] = [];
  const add = (c: Command) => out.push(c);

  // ---- File ----
  add({
    id: 'file.new-space',
    group: 'File',
    label: 'New 3D model',
    keywords: ['empty', 'space frame'],
    run: () => dispatch({ type: 'load', project: emptyProject3D() }),
  });
  add({
    id: 'file.new-plane',
    group: 'File',
    label: 'New plane frame (2D)',
    keywords: ['empty', '2d', 'plane'],
    run: () => dispatch({ type: 'load', project: { ...emptyProject3D(), plane: 'XY' } }),
  });
  add({
    id: 'file.open',
    group: 'File',
    label: 'Open model file…',
    keywords: ['json', 'std', 'load'],
    shortcut: `${mod} O`,
    run: host.openFile,
  });
  add({
    id: 'file.import',
    group: 'File',
    label: 'Import tables or STAAD file…',
    keywords: ['csv', 'excel', 'staad', 'paste'],
    run: host.openImport,
  });
  add({
    id: 'file.save',
    group: 'File',
    label: 'Save as .json',
    keywords: ['download', 'export'],
    shortcut: `${mod} S`,
    run: host.save,
  });
  add({
    id: 'file.share',
    group: 'File',
    label: 'Copy share link',
    keywords: ['url', 'link', 'export'],
    run: host.share,
  });
  add({
    id: 'file.report',
    group: 'File',
    label: 'PDF calculation report',
    keywords: ['export', 'print', 'pdf'],
    disabled: !solved,
    run: host.report,
  });
  add({
    id: 'file.image',
    group: 'File',
    label: 'Save view as PNG',
    keywords: ['export', 'screenshot', 'picture'],
    run: host.image,
  });

  // ---- Edit ----
  add({
    id: 'edit.undo',
    group: 'Edit',
    label: 'Undo',
    shortcut: `${mod} Z`,
    disabled: state.past.length === 0,
    run: () => dispatch({ type: 'undo' }),
  });
  add({
    id: 'edit.redo',
    group: 'Edit',
    label: 'Redo',
    shortcut: `${mod} ⇧ Z`,
    disabled: state.future.length === 0,
    run: () => dispatch({ type: 'redo' }),
  });
  add({
    id: 'edit.delete',
    group: 'Edit',
    label: 'Delete selection',
    shortcut: 'Del',
    disabled: !state.selection,
    run: () => {
      if (!state.selection) return;
      dispatch({
        type: 'edit',
        project: deleteSelection(p, state.selection),
        selection: null,
      });
    },
  });
  add({
    id: 'edit.deselect',
    group: 'Edit',
    label: 'Clear selection',
    shortcut: 'Esc',
    disabled: !state.selection,
    run: () => dispatch({ type: 'select', selection: null }),
  });

  // ---- Tools ----
  for (const t of TOOL_INFO) {
    add({
      id: `tool.${t.id}`,
      group: 'Tools',
      label: `${t.label} tool`,
      keywords: [t.hint],
      shortcut: t.key,
      checked: state.tool === t.id,
      run: () => dispatch({ type: 'tool', tool: t.id }),
    });
  }
  add({
    id: 'tool.snap',
    group: 'Tools',
    label: 'Snap to grid',
    shortcut: 'G',
    checked: state.toolOptions.snap,
    run: () => dispatch({ type: 'toolOptions', options: { snap: !state.toolOptions.snap } }),
  });

  // ---- View ----
  for (const c of plane ? CAMERA_PRESETS.filter((x) => x.id === 'fit') : CAMERA_PRESETS) {
    add({
      id: `view.camera.${c.id}`,
      group: 'View',
      label: c.id === 'fit' ? 'Fit model to window' : `${c.label} view`,
      keywords: [c.title, 'camera'],
      shortcut: c.id === 'fit' ? 'F' : undefined,
      run: () => dispatch({ type: 'camera', preset: c.id }),
    });
  }
  for (const t of TOGGLES_3D) {
    if (t.key === 'utilisation' && p.members.length === 0) continue;
    add({
      id: `view.toggle.${t.key}`,
      group: 'View',
      label: t.label,
      keywords: [t.title, 'show', 'hide'],
      shortcut: t.shortcut,
      checked: v[t.key],
      run: () => view({ [t.key]: !v[t.key] }),
    });
  }

  // ---- Diagrams and contours ----
  if (p.members.length > 0) {
    add({
      id: 'view.diagram.none',
      group: 'Diagrams',
      label: 'No member diagram',
      shortcut: '0',
      checked: v.diagram === 'none',
      run: () => view({ diagram: 'none' }),
    });
    const diagrams = plane ? DIAGRAMS_3D.filter((d) => PLANE_DIAGRAMS.includes(d.id)) : DIAGRAMS_3D;
    for (const d of diagrams) {
      add({
        id: `view.diagram.${d.id}`,
        group: 'Diagrams',
        label: `${d.label} diagram`,
        keywords: [d.title, d.unit],
        shortcut: String(DIAGRAMS_3D.indexOf(d) + 1),
        checked: v.diagram === d.id,
        run: () => view({ diagram: d.id }),
      });
    }
  }
  for (const c of contourCycle(p)) {
    if (c === 'none') {
      if (p.plates.length + p.solids.length === 0) continue;
      add({
        id: 'view.contour.none',
        group: 'Diagrams',
        label: 'No contours',
        checked: v.contour === 'none',
        run: () => view({ contour: 'none' }),
      });
      continue;
    }
    const f = FIELDS_3D.find((x) => x.id === c);
    if (!f) continue;
    add({
      id: `view.contour.${c}`,
      group: 'Diagrams',
      label: `Contour: ${f.label} (${f.unit})`,
      keywords: [f.group, 'contour', 'stress'],
      checked: v.contour === c,
      run: () => view({ contour: c }),
    });
  }

  // ---- Results: load cases, combinations, envelope ----
  const sets = resultSets(p);
  if (sets.length > 1) {
    for (const s of sets) {
      add({
        id: `results.${s.key}`,
        group: 'Results',
        label:
          s.kind === 'case'
            ? `Load case: ${s.name}`
            : `${s.limit === 'service' ? 'SLS' : 'ULS'} combination: ${s.name}`,
        keywords: ['show', 'results', s.kind],
        checked: v.results === s.key,
        run: () => view({ results: s.key }),
      });
    }
    add({
      id: 'results.envelope',
      group: 'Results',
      label: 'Envelope of the combinations',
      keywords: ['max', 'min', 'results'],
      checked: v.results === 'envelope',
      run: () => view({ results: 'envelope' }),
    });
  }

  // ---- Analysis: panels ----
  const panel = (id: string, tab: PanelTab, label: string, keywords: string[]) =>
    add({ id, group: 'Analysis', label, keywords, run: () => host.showTab(tab) });
  panel('panel.properties', 'properties', 'Properties of the selection', ['edit', 'project']);
  panel('panel.tables', 'tables', 'Model tables', ['nodes', 'members', 'supports', 'spreadsheet']);
  panel('panel.loads', 'loads', 'Load cases and combinations', ['IS 800', 'table 4', 'factors']);
  panel('panel.generate', 'generate', 'Generate frames, meshes and blocks', ['materials']);
  panel('panel.results', 'results', 'Results tables', ['displacements', 'reactions', 'forces']);
  panel('panel.design', 'design', 'IS 800 steel design check', ['utilisation', 'steel']);
  panel('panel.advanced', 'advanced', 'Modal analysis and influence lines', [
    'frequency',
    'dynamics',
    'mode',
  ]);
  add({
    id: 'analysis.modal',
    group: 'Analysis',
    label: 'Natural frequencies (modal analysis)',
    keywords: ['modes', 'dynamics'],
    checked: state.advanced.modal,
    run: () => {
      dispatch({ type: 'advanced', advanced: { modal: !state.advanced.modal, mode: null } });
      host.showTab('advanced');
    },
  });

  // ---- Examples ----
  for (const x of EXAMPLES_3D) {
    add({
      id: `example.${x.id}`,
      group: 'Examples',
      label: x.name,
      keywords: [x.category, x.summary],
      run: () => dispatch({ type: 'load', project: x.build() }),
    });
  }

  // ---- Settings and help ----
  add({
    id: 'settings.theme',
    group: 'Settings',
    label: host.theme === 'dark' ? 'Light theme' : 'Dark theme',
    keywords: ['theme', 'colour', 'dark', 'light'],
    run: host.toggleTheme,
  });
  add({
    id: 'help.shortcuts',
    group: 'Help',
    label: 'Keyboard shortcuts and conventions',
    keywords: ['help', 'keys', 'sign convention'],
    shortcut: '?',
    run: host.openHelp,
  });
  if (host.openPalette) {
    add({
      id: 'help.palette',
      group: 'Help',
      label: 'Command palette',
      shortcut: `${mod} K`,
      run: host.openPalette,
    });
  }
  return out;
}

/** Looks a command up by id (menus pick their items from the list this way). */
export function commandById(commands: Command[], id: string): Command | undefined {
  return commands.find((c) => c.id === id);
}

/**
 * The single-key and modifier shortcuts. Returns the command to run for a key press, or null.
 * Keys typed into form fields never reach here.
 */
export function commandForKey(
  commands: Command[],
  e: { key: string; ctrlKey: boolean; metaKey: boolean; shiftKey: boolean; altKey: boolean },
  state: AppState3D,
): Command | null {
  const key = e.key.toLowerCase();
  const mod = e.metaKey || e.ctrlKey;
  const pick = (id: string) => commandById(commands, id) ?? null;
  if (mod) {
    if (key === 'z') return pick(e.shiftKey ? 'edit.redo' : 'edit.undo');
    if (key === 'y') return pick('edit.redo');
    if (key === 'k') return pick('help.palette');
    if (key === 'o') return pick('file.open');
    if (key === 's') return pick('file.save');
    return null;
  }
  if (e.altKey) return null;
  if (key === 'delete' || key === 'backspace') return state.selection ? pick('edit.delete') : null;
  if (key === '?') return pick('help.shortcuts');
  const tool = TOOL_INFO.find((t) => t.key.toLowerCase() === key);
  if (tool) return pick(`tool.${tool.id}`);
  if (key in DIAGRAM_KEYS) return pick(`view.diagram.${DIAGRAM_KEYS[key]}`);
  if (key === 'd') return pick('view.toggle.deformed');
  if (key === 'r') return pick('view.toggle.reactions');
  if (key === 'u') return pick('view.toggle.utilisation');
  if (key === 'f') return pick('view.camera.fit');
  if (key === 'g') return pick('tool.snap');
  return null;
}

const escapeRe = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Every typed word must appear in the command (its label, group or keywords); commands whose
 * label starts with the words, or whose label words start with them, rank first. Stricter than
 * cmdk's default fuzzy match, which lets "envelope" match "Save view as PNG".
 */
export function paletteScore(value: string, search: string, keywords: string[] = []): number {
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return 1;
  const label = value.toLowerCase();
  const all = `${label} ${keywords.join(' ').toLowerCase()}`;
  if (!words.every((w) => all.includes(w))) return 0;
  if (label.startsWith(words.join(' '))) return 1;
  if (words.every((w) => new RegExp(`(^|[^a-z0-9])${escapeRe(w)}`).test(label))) return 0.8;
  if (words.every((w) => label.includes(w))) return 0.6;
  return 0.3;
}
