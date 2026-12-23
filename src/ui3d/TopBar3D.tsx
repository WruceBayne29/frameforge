import {
  CircleHelp,
  FileText,
  FolderOpen,
  ImageDown,
  Import,
  Link,
  Moon,
  Redo2,
  Save,
  Search,
  Sun,
  Undo2,
} from 'lucide-react';
import { EXAMPLES_3D, PLANE_CATEGORY } from '../examples3d';
import type { Command } from './commands';
import { commandById } from './commands';
import { MenuBar3D } from './MenuBar3D';
import { useStore3D } from './store';
import { IconButton, Keys, Tip } from './ui/IconButton';
import { isMac, useFileActions, useWorkspace } from './workspace';

const CATEGORIES = ['Frames', 'Trusses', 'Plates', 'Solids', 'Mixed', PLANE_CATEGORY] as const;
const ICON = { size: 16, strokeWidth: 1.5, 'aria-hidden': true } as const;

export function TopBar3D({ commands }: { commands: Command[] }) {
  const { state, dispatch } = useStore3D();
  const ws = useWorkspace();
  const files = useFileActions();
  const project = state.project;
  const run = (id: string) => commandById(commands, id)?.run();
  const mod = isMac() ? '⌘' : 'Ctrl';

  return (
    <header className="topbar">
      <div className="brand">
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" className="brand-mark">
          <path d="M5 17V8l7-4 7 4v9l-7 4z M5 8l7 4 7-4 M12 12v9" />
        </svg>
        <span>FrameForge</span>
      </div>
      <MenuBar3D commands={commands} />
      <div className="toolbar-group file-actions" role="toolbar" aria-label="File">
        <IconButton
          label="Open"
          hint="A saved .json model (older 2D files open as plane frames), a STAAD .std file or a CSV bundle"
          shortcut={`${mod} O`}
          icon={<FolderOpen {...ICON} />}
          onClick={() => ws.fileInput.current?.click()}
        />
        <IconButton
          label="Save"
          hint="Download the model as a .json file"
          shortcut={`${mod} S`}
          icon={<Save {...ICON} />}
          onClick={files.save}
        />
        <IconButton
          label="Import"
          hint="Nodes, members, supports and loads from tables (CSV / Excel) or a STAAD.Pro file"
          icon={<Import {...ICON} />}
          onClick={() => ws.openImport(null)}
        />
        <IconButton
          label="Share"
          hint="Copy a link that opens this exact model"
          icon={<Link {...ICON} />}
          onClick={() => void files.share()}
        />
        <IconButton
          label={ws.reportBusy ? 'Building report' : 'PDF report'}
          hint="Calculation report: inputs, results, diagrams and design checks"
          icon={<FileText {...ICON} />}
          disabled={ws.reportBusy}
          onClick={() => void files.report()}
        />
        <IconButton label="Save view as PNG" icon={<ImageDown {...ICON} />} onClick={files.image} />
        <input
          ref={ws.fileInput}
          type="file"
          accept=".json,.std,.csv,.txt,application/json"
          hidden
          aria-label="Open a model file"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void files.openFile(file);
            e.target.value = '';
          }}
        />
      </div>
      <div className="toolbar-group history" role="toolbar" aria-label="History">
        <IconButton
          label="Undo"
          shortcut={`${mod} Z`}
          icon={<Undo2 {...ICON} />}
          disabled={state.past.length === 0}
          onClick={() => dispatch({ type: 'undo' })}
        />
        <IconButton
          label="Redo"
          shortcut={`${mod} ⇧ Z`}
          icon={<Redo2 {...ICON} />}
          disabled={state.future.length === 0}
          onClick={() => dispatch({ type: 'redo' })}
        />
      </div>
      <select
        className="example-picker"
        aria-label="Load an example"
        value=""
        onChange={(e) => {
          const example = EXAMPLES_3D.find((x) => x.id === e.target.value);
          if (example) dispatch({ type: 'load', project: example.build() });
          e.target.blur();
        }}
      >
        <option value="" disabled>
          Examples
        </option>
        {CATEGORIES.map((category) => (
          <optgroup key={category} label={category}>
            {EXAMPLES_3D.filter((x) => x.category === category).map((x) => (
              <option key={x.id} value={x.id}>
                {x.name} — {x.summary}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
      <span className="project-name" title={project.description}>
        {project.name}
      </span>
      <div className="spacer" />
      <Tip label="Command palette" hint="Every tool, view, example and export by name">
        <button
          type="button"
          className="palette-button"
          aria-label="Command palette"
          onClick={() => ws.setPaletteOpen(true)}
        >
          <Search {...ICON} />
          <span className="palette-button-text">Commands</span>
          <Keys keys={`${mod} K`} />
        </button>
      </Tip>
      <IconButton
        label={ws.theme === 'dark' ? 'Light theme' : 'Dark theme'}
        icon={ws.theme === 'dark' ? <Sun {...ICON} /> : <Moon {...ICON} />}
        onClick={ws.toggleTheme}
        className="theme-toggle"
      />
      <IconButton
        label="Help"
        hint="Keyboard shortcuts and conventions"
        shortcut="?"
        icon={<CircleHelp {...ICON} />}
        onClick={() => run('help.shortcuts')}
        className="help-button"
      />
    </header>
  );
}
