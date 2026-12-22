/**
 * Workspace-level state shared by the menu bar, toolbars, command palette and side panel:
 * which panel tab is shown, which dialogs are open, the theme, and the file actions.
 */
import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import type { ReactNode, RefObject } from 'react';
import { detectFormat } from '../import';
import { openProjectText } from '../io/migrate';
import { ProjectFormatError } from '../io/projectFile';
import { serializeProject3D } from '../io/projectFile3d';
import { shareUrl3D } from '../io/share3d';
import { buildCommands } from './commands';
import type { Command, CommandHost, PanelTab } from './commands';
import { fieldTitle, slug } from './format3d';
import type { ImportSource } from './ImportDialog';
import { useStore3D } from './store';
import type { Theme } from './theme';
import { notify } from './toast';

interface WorkspaceValue {
  theme: Theme;
  toggleTheme: () => void;
  tab: PanelTab;
  /** Shows a panel tab (on a phone, also opens the bottom sheet). */
  showTab: (tab: PanelTab) => void;
  /** Phone bottom sheet open. */
  sheetOpen: boolean;
  setSheetOpen: (open: boolean) => void;
  openHelp: () => void;
  openImport: (source: ImportSource | null) => void;
  paletteOpen: boolean;
  setPaletteOpen: (open: boolean) => void;
  fileInput: RefObject<HTMLInputElement | null>;
  reportBusy: boolean;
  setReportBusy: (busy: boolean) => void;
}

const WorkspaceContext = createContext<WorkspaceValue | null>(null);

export function WorkspaceProvider({
  theme,
  toggleTheme,
  openHelp,
  openImport,
  children,
}: {
  theme: Theme;
  toggleTheme: () => void;
  openHelp: () => void;
  openImport: (source: ImportSource | null) => void;
  children: ReactNode;
}) {
  const [tab, setTab] = useState<PanelTab>('properties');
  const [sheetOpen, setSheetOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [reportBusy, setReportBusy] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const showTab = useCallback((next: PanelTab) => {
    setTab(next);
    setSheetOpen(true);
  }, []);
  const value = useMemo(
    () => ({
      theme,
      toggleTheme,
      tab,
      showTab,
      sheetOpen,
      setSheetOpen,
      openHelp,
      openImport,
      paletteOpen,
      setPaletteOpen,
      fileInput,
      reportBusy,
      setReportBusy,
    }),
    [theme, toggleTheme, tab, showTab, sheetOpen, openHelp, openImport, paletteOpen, reportBusy],
  );
  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspace(): WorkspaceValue {
  const value = useContext(WorkspaceContext);
  if (!value) throw new Error('useWorkspace must be used inside <WorkspaceProvider>');
  return value;
}

export function download(name: string, blob: Blob | string): void {
  const url = typeof blob === 'string' ? blob : URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  if (typeof blob !== 'string') window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Open, save, share, PDF report and image export. */
export function useFileActions() {
  const { state, dispatch, solution, extras } = useStore3D();
  const ws = useWorkspace();
  const project = state.project;
  const { openImport, setReportBusy } = ws;

  const openFile = async (file: File) => {
    try {
      const text = await file.text();
      // STAAD files and CSV bundles go through the Import dialog, which shows any warnings.
      if (!/\.json$/i.test(file.name) && detectFormat(text, file.name) !== 'json') {
        openImport({ text, filename: file.name });
        return;
      }
      const opened = openProjectText(text);
      dispatch({ type: 'load', project: opened.project });
      notify(
        opened.converted
          ? `Opened the 2D model ${file.name}, converted to a plane frame`
          : `Opened ${file.name}`,
      );
    } catch (e) {
      notify(e instanceof ProjectFormatError ? e.message : 'Could not read that file', 'error');
    }
  };

  const save = () =>
    download(
      `${slug(project.name)}.json`,
      new Blob([serializeProject3D(project)], { type: 'application/json' }),
    );

  const share = async () => {
    try {
      const url = await shareUrl3D(project, window.location.href);
      window.history.replaceState(null, '', url);
      try {
        await navigator.clipboard.writeText(url);
        notify('Share link copied to the clipboard');
      } catch {
        notify('Share link is in the address bar — copy it from there');
      }
    } catch {
      notify('Could not create a share link', 'error');
    }
  };

  const report = async () => {
    if (!solution.result) {
      notify('Fix the model so it can be analysed before exporting a report', 'error');
      return;
    }
    setReportBusy(true);
    try {
      // The PDF library is loaded on demand so it does not slow down the first page load.
      const [{ buildReport3D, reportFileName }, link] = await Promise.all([
        import('../io/report'),
        shareUrl3D(project, window.location.href).catch(() => undefined),
      ]);
      // Plates and solids: add a picture of the live view (contour plots are raster only).
      const images = [];
      if (project.plates.length + project.solids.length > 0) {
        const dataUrl = window.frameforgeViewer3D?.capture();
        const box = document.querySelector('[data-testid="viewer3d"]')?.getBoundingClientRect();
        if (dataUrl && box && box.height > 0) {
          const title =
            state.view.contour !== 'none'
              ? `Contour plot - ${fieldTitle(state.view.contour)} (as shown in the app)`
              : '3D view (as shown in the app)';
          images.push({ title, dataUrl, aspect: box.width / box.height });
        }
      }
      buildReport3D({
        project,
        result: solution.result,
        design: solution.design,
        modal: extras.modal,
        shownSet:
          solution.shown && solution.shown.kind !== 'envelope' ? solution.shown.name : undefined,
        images,
        shareUrl: link,
      }).save(reportFileName(project));
      notify('PDF report downloaded');
    } catch {
      notify('Could not create the PDF report', 'error');
    } finally {
      setReportBusy(false);
    }
  };

  const image = () => {
    const url = window.frameforgeViewer3D?.capture();
    if (!url) {
      notify('Could not capture the view', 'error');
      return;
    }
    download('frameforge-3d.png', url);
  };

  return { openFile, save, share, report, image };
}

export function isMac(): boolean {
  return typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);
}

/** The command list for the current state (menus, palette and shortcuts use it). */
export function useCommands(): Command[] {
  const { state, dispatch, solution } = useStore3D();
  const ws = useWorkspace();
  const files = useFileActions();
  const host: CommandHost = {
    theme: ws.theme,
    toggleTheme: ws.toggleTheme,
    showTab: ws.showTab,
    openHelp: ws.openHelp,
    openImport: () => ws.openImport(null),
    openFile: () => ws.fileInput.current?.click(),
    save: files.save,
    share: () => void files.share(),
    report: () => void files.report(),
    image: files.image,
    openPalette: () => ws.setPaletteOpen(true),
  };
  return buildCommands({ state, dispatch, solved: !!solution.result, host }, isMac());
}
