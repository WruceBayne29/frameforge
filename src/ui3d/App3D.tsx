import { Tooltip } from '@base-ui/react/tooltip';
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { EXAMPLES_3D } from '../examples3d';
import { LEGACY_2D_PROJECT_KEY, LEGACY_WORKSPACE_KEY, openShareHash, startUp } from '../io/migrate';
import type { StartUp } from '../io/migrate';
import { serializeProject3D } from '../io/projectFile3d';
import { isPlane, resultSets } from '../model3d';
import { readStored, removeStored, writeStored } from './storage';
import { useTheme } from './theme';
import { notify, Toasts } from './toast';
import { commandById, commandForKey, contourCycle } from './commands';
import type { Command } from './commands';
import { useCursorPoint } from './cursor';
import { mm } from './format3d';
import { toolHint } from './interaction';
import { Help3D } from './Help3D';
import { ImportDialog } from './ImportDialog';
import type { ImportSource } from './ImportDialog';
import { ApiBridge3D, UrlModel3D } from './Integration3D';
import { SidePanel3D } from './SidePanel3D';
import { StoreProvider3D, useStore3D } from './store';
import { Toolbar3D, ToolOptions3D } from './Toolbar3D';
import { TopBar3D } from './TopBar3D';
import { Viewer } from './Viewer';
import { ScaleControls, ViewBar3D, ViewportCaption, ViewPresets } from './ViewBar3D';
import { useCommands, useWorkspace, WorkspaceProvider } from './workspace';
import './styles.css';
import './styles3d.css';

// cmdk (and the Radix dialog it brings) is loaded the first time the palette opens.
const CommandPalette = lazy(() => import('./CommandPalette'));

export const STORAGE_KEY_3D = 'frameforge-project-3d';

/** What to open on start-up: the last 3D model and, once, the former 2D workspace's model. */
function readStartUp(): StartUp {
  return startUp({
    project3d: readStored(STORAGE_KEY_3D),
    project2d: readStored(LEGACY_2D_PROJECT_KEY),
    workspace: readStored(LEGACY_WORKSPACE_KEY),
  });
}

/**
 * Opens share links (`#s=`, and former 2D `#m=` links, converted to plane frames), finishes
 * the one-off migration of the 2D autosave and keeps the model in local storage.
 */
function Persistence3D({ start }: { start: StartUp }) {
  const { state, dispatch } = useStore3D();
  const migrated = useRef(false);
  useEffect(() => {
    if (migrated.current) return;
    migrated.current = true;
    if (start.then) dispatch({ type: 'load', project: start.then });
    if (start.message) notify(start.message);
    // The former 2D workspace's autosave has been converted: do not convert it again.
    removeStored(LEGACY_2D_PROJECT_KEY);
    removeStored(LEGACY_WORKSPACE_KEY);
  }, [start, dispatch]);
  const opened = useRef<string | null>(null);
  useEffect(() => {
    const load = () => {
      const hash = window.location.hash;
      // A link is opened once (effects can run twice, and the hash stays in the address bar).
      if (!hash || hash === opened.current) return;
      opened.current = hash;
      openShareHash(hash)
        .then((opened) => {
          if (!opened) return;
          dispatch({ type: 'load', project: opened.project });
          notify(
            opened.converted
              ? `Opened the 2D model "${opened.project.name}", converted to a plane frame.`
              : `Opened shared model "${opened.project.name}".`,
          );
        })
        .catch((e: unknown) =>
          notify(e instanceof Error ? e.message : 'Could not open that link.', 'error'),
        );
    };
    load();
    window.addEventListener('hashchange', load);
    return () => window.removeEventListener('hashchange', load);
  }, [dispatch]);
  useEffect(() => {
    const timer = window.setTimeout(
      () => writeStored(STORAGE_KEY_3D, serializeProject3D(state.project)),
      400,
    );
    return () => window.clearTimeout(timer);
  }, [state.project]);
  const latest = useRef(state.project);
  useEffect(() => {
    latest.current = state.project;
  }, [state.project]);
  useEffect(() => () => writeStored(STORAGE_KEY_3D, serializeProject3D(latest.current)), []);
  return null;
}

/** Where the tool prompt, the cursor coordinates, counts, results shown and units live. */
function StatusBar3D() {
  const { state, solution } = useStore3D();
  const cursor = useCursorPoint();
  const p = state.project;
  const r = solution.result;
  const prompt =
    toolHint(state) ??
    (isPlane(p)
      ? 'Select · click an item, drag a node to move it'
      : 'Select · click an item, Shift+click to add');
  const sets = resultSets(p);
  const shown = solution.shown;
  const shownSet = shown && sets.find((s) => s.key === shown.key);
  const shownText = !shown
    ? null
    : shown.kind === 'envelope'
      ? 'Envelope'
      : shown.kind === 'combination'
        ? `${shownSet?.limit === 'service' ? 'SLS' : 'ULS'} ${shown.name}`
        : shown.name;
  const coord = (v: number | undefined) => (v === undefined ? '—' : v.toFixed(3));
  return (
    <footer className="statusbar">
      <span className="status-prompt" title={prompt}>
        {prompt}
      </span>
      <span className="status-coords" aria-label="Cursor coordinates (m)">
        <span>X {coord(cursor?.[0])}</span>
        <span>Y {coord(cursor?.[1])}</span>
        <span>Z {coord(cursor?.[2])}</span>
      </span>
      <span className="status-counts">
        {p.nodes.length} nodes · {p.members.length} members · {p.plates.length} plates ·{' '}
        {p.solids.length} solids · {p.loads.length} loads
      </span>
      {r && (
        <span className="status-solve">
          {r.dofCount} equations · δmax {mm(r.maxDisplacement)} mm
        </span>
      )}
      {solution.pending && <span>Analysing…</span>}
      {solution.error && <span className="status-error">Not solved</span>}
      <span className="spacer" />
      {shownText && sets.length > 1 && (
        <span className="status-set" title="Results shown">
          {shownText}
        </span>
      )}
      <span className="status-units">kN · m · MPa</span>
    </footer>
  );
}

function Shortcuts3D({ commands }: { commands: Command[] }) {
  const { state, dispatch } = useStore3D();
  const { paletteOpen } = useWorkspace();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const mod = e.metaKey || e.ctrlKey;
      // Ctrl/⌘ K works everywhere, even in a form field.
      if (mod && e.key.toLowerCase() === 'k' && !paletteOpen) {
        e.preventDefault();
        commandById(commands, 'help.palette')?.run();
        return;
      }
      if (target && /^(INPUT|SELECT|TEXTAREA)$/.test(target.tagName)) return;
      if (target?.isContentEditable) return;
      if (paletteOpen || document.querySelector('.modal')) return;
      const key = e.key.toLowerCase();
      if (!mod && !e.altKey && key === 'escape') {
        if (state.pending.length > 0) dispatch({ type: 'pending', pending: [] });
        else {
          dispatch({ type: 'tool', tool: 'select' });
          dispatch({ type: 'select', selection: null });
        }
        return;
      }
      if (!mod && !e.altKey && key === 'c') {
        const cycle = contourCycle(state.project);
        const next = cycle[(cycle.indexOf(state.view.contour) + 1) % cycle.length];
        dispatch({ type: 'view', view: { contour: next } });
        return;
      }
      const command = commandForKey(commands, e, state);
      if (!command || command.disabled) {
        // Keep the browser's own save / open dialogs out of the way.
        if (mod && (key === 's' || key === 'o' || key === 'z' || key === 'y')) e.preventDefault();
        return;
      }
      e.preventDefault();
      command.run();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [state, dispatch, commands, paletteOpen]);
  return null;
}

function Stage3D() {
  const { state, solution } = useStore3D();
  const empty = state.project.nodes.length === 0;
  return (
    <section className="stage">
      <ViewBar3D />
      <div className="canvas-wrap">
        <Viewer />
        <ViewportCaption />
        <ToolOptions3D />
        <ViewPresets />
        {!empty && <ScaleControls />}
        {empty && (
          <div className="empty-hint">
            <strong>Empty model</strong>
            <span>
              Press <kbd>N</kbd> to add nodes, <kbd>M</kbd> to draw members, use the Generate tab,
              or pick a structure from Examples
            </span>
          </div>
        )}
        {solution.error && (
          <div className="error-banner" role="alert">
            <strong>Cannot analyse this structure.</strong> {solution.error.message}
            {solution.error.nodeId && <> (node {solution.error.nodeId})</>}
            {solution.error.elementId && <> (element {solution.error.elementId})</>}
          </div>
        )}
      </div>
    </section>
  );
}

/** Everything inside the store and workspace providers. */
function Workspace3D({ start }: { start: StartUp }) {
  const commands = useCommands();
  const ws = useWorkspace();
  return (
    <div className="app app3d">
      <TopBar3D commands={commands} />
      <Shortcuts3D commands={commands} />
      <Persistence3D start={start} />
      <ApiBridge3D />
      <UrlModel3D onProblem={ws.openImport} />
      <div className="main">
        <Toolbar3D />
        <Stage3D />
        <SidePanel3D />
      </div>
      <StatusBar3D />
      {ws.paletteOpen && (
        <Suspense fallback={null}>
          <CommandPalette open onOpenChange={ws.setPaletteOpen} commands={commands} />
        </Suspense>
      )}
    </div>
  );
}

function Import3D({ source, onClose }: { source: ImportSource | null; onClose: () => void }) {
  const { dispatch } = useStore3D();
  return (
    <ImportDialog
      initial={source}
      onClose={onClose}
      onImport={(project, result) => {
        dispatch({ type: 'load', project });
        const warn = result.warnings.length;
        notify(
          `Imported "${project.name}": ${project.nodes.length} nodes, ${project.members.length} members` +
            (warn > 0 ? `, ${warn} warning${warn === 1 ? '' : 's'}.` : '.'),
        );
        onClose();
      }}
    />
  );
}

export default function App3D() {
  const [theme, toggleTheme] = useTheme();
  const [help, setHelp] = useState(false);
  // false: closed; null: open empty; a source: open with that file.
  const [importing, setImporting] = useState<ImportSource | null | false>(false);
  const openImport = useCallback((source: ImportSource | null) => setImporting(source), []);
  const [start] = useState(readStartUp);
  const [initial] = useState(() => start.initial ?? EXAMPLES_3D[0].build());
  const openHelp = useCallback(() => setHelp(true), []);
  return (
    <StoreProvider3D initial={initial}>
      <WorkspaceProvider
        theme={theme}
        toggleTheme={toggleTheme}
        openHelp={openHelp}
        openImport={openImport}
      >
        <Tooltip.Provider delay={500} closeDelay={0} timeout={400}>
          <Workspace3D start={start} />
          <Toasts theme={theme} />
          {help && <Help3D onClose={() => setHelp(false)} />}
          {importing !== false && (
            <Import3D source={importing} onClose={() => setImporting(false)} />
          )}
        </Tooltip.Provider>
      </WorkspaceProvider>
    </StoreProvider3D>
  );
}
