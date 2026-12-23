import { describe, expect, it, vi } from 'vitest';
import { EXAMPLES_3D } from '../examples3d';
import { isPlane } from '../model3d';
import {
  buildCommands,
  commandById,
  commandForKey,
  contourCycle,
  modKey,
  paletteScore,
} from './commands';
import type { Command, CommandHost } from './commands';
import { initialState3D, reducer3D } from './state';
import type { Action3D, AppState3D } from './state';

const example = (id: string) => {
  const found = EXAMPLES_3D.find((x) => x.id === id);
  if (!found) throw new Error(id);
  return found.build();
};

function host(): CommandHost {
  return {
    theme: 'dark',
    toggleTheme: vi.fn(),
    showTab: vi.fn(),
    openHelp: vi.fn(),
    openImport: vi.fn(),
    openFile: vi.fn(),
    save: vi.fn(),
    share: vi.fn(),
    report: vi.fn(),
    image: vi.fn(),
    openPalette: vi.fn(),
  };
}

/** Builds the commands over a live state, applying dispatched actions to it. */
function setup(id = 'building-frame', solved = true) {
  const h = host();
  let state: AppState3D = initialState3D(example(id));
  const dispatch = (a: Action3D) => {
    state = reducer3D(state, a);
  };
  const commands = () => buildCommands({ state, dispatch, solved, host: h });
  const run = (cid: string) => {
    const c = commandById(commands(), cid);
    if (!c) throw new Error(`no command ${cid}`);
    c.run();
  };
  return {
    h,
    run,
    commands,
    get state() {
      return state;
    },
  };
}

const key = (
  k: string,
  mods: Partial<Record<'ctrlKey' | 'metaKey' | 'shiftKey' | 'altKey', boolean>> = {},
) => ({
  key: k,
  ctrlKey: false,
  metaKey: false,
  shiftKey: false,
  altKey: false,
  ...mods,
});

describe('command registry', () => {
  it('has unique ids and covers every group the menus and palette use', () => {
    const list = setup().commands();
    const ids = list.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    const groups = new Set(list.map((c) => c.group));
    for (const g of [
      'File',
      'Edit',
      'Tools',
      'View',
      'Diagrams',
      'Results',
      'Analysis',
      'Examples',
      'Settings',
      'Help',
    ]) {
      expect(groups.has(g as Command['group'])).toBe(true);
    }
    expect(list.filter((c) => c.group === 'Examples')).toHaveLength(EXAMPLES_3D.length);
  });

  it('runs the file and help actions through the host', () => {
    const s = setup();
    for (const [id, fn] of [
      ['file.open', 'openFile'],
      ['file.import', 'openImport'],
      ['file.save', 'save'],
      ['file.share', 'share'],
      ['file.report', 'report'],
      ['file.image', 'image'],
      ['settings.theme', 'toggleTheme'],
      ['help.shortcuts', 'openHelp'],
      ['help.palette', 'openPalette'],
    ] as const) {
      s.run(id);
      expect(s.h[fn]).toHaveBeenCalledTimes(1);
    }
    s.run('panel.design');
    expect(s.h.showTab).toHaveBeenCalledWith('design');
    expect(commandById(s.commands(), 'settings.theme')?.label).toBe('Light theme');
  });

  it('disables the report until the model is solved, and undo with no history', () => {
    const s = setup('building-frame', false);
    expect(commandById(s.commands(), 'file.report')?.disabled).toBe(true);
    expect(commandById(s.commands(), 'edit.undo')?.disabled).toBe(true);
    expect(commandById(s.commands(), 'edit.delete')?.disabled).toBe(true);
  });

  it('starts new models, switches tools, toggles layers and picks diagrams', () => {
    const s = setup();
    s.run('tool.member');
    expect(s.state.tool).toBe('member');
    expect(commandById(s.commands(), 'tool.member')?.checked).toBe(true);
    s.run('tool.snap');
    expect(s.state.toolOptions.snap).toBe(false);
    s.run('view.toggle.deformed');
    expect(s.state.view.deformed).toBe(false);
    s.run('view.diagram.N');
    expect(s.state.view.diagram).toBe('N');
    s.run('view.camera.top');
    expect(s.state.camera.preset).toBe('top');
    s.run('results.envelope');
    expect(s.state.view.results).toBe('envelope');
    s.run('analysis.modal');
    expect(s.state.advanced.modal).toBe(true);
    expect(s.h.showTab).toHaveBeenCalledWith('advanced');
    s.run('file.new-plane');
    expect(isPlane(s.state.project)).toBe(true);
    expect(s.state.project.nodes).toHaveLength(0);
    s.run('edit.undo');
    expect(s.state.project.nodes.length).toBeGreaterThan(0);
    s.run('edit.redo');
    expect(s.state.project.nodes).toHaveLength(0);
    s.run('file.new-space');
    expect(isPlane(s.state.project)).toBe(false);
  });

  it('offers load cases, combinations and the envelope only when there are several', () => {
    const many = setup()
      .commands()
      .filter((c) => c.group === 'Results');
    expect(many.some((c) => c.label.startsWith('Load case:'))).toBe(true);
    expect(many.some((c) => c.label.startsWith('ULS combination:'))).toBe(true);
    expect(many.some((c) => c.id === 'results.envelope')).toBe(true);
    const one = setup('solid-cantilever')
      .commands()
      .filter((c) => c.group === 'Results');
    expect(one).toHaveLength(0);
  });

  it('keeps plane frames to their own diagrams and camera', () => {
    const list = setup('plane-portal-frame').commands();
    expect(commandById(list, 'view.diagram.Mz')).toBeDefined();
    expect(commandById(list, 'view.diagram.My')).toBeUndefined();
    expect(commandById(list, 'view.camera.iso')).toBeUndefined();
    expect(commandById(list, 'view.camera.fit')).toBeDefined();
  });

  it('lists contour plots for plates and solids, and runs them', () => {
    const s = setup('slab-on-beams');
    const contours = s.commands().filter((c) => c.id.startsWith('view.contour.'));
    expect(contours.length).toBe(contourCycle(s.state.project).length);
    s.run(contours[1].id);
    expect(s.state.view.contour).toBe(contourCycle(s.state.project)[1]);
    s.run('view.contour.none');
    expect(s.state.view.contour).toBe('none');
    expect(contourCycle(example('building-frame'))).toEqual(['none']);
  });

  it('loads an example and deletes a selection', () => {
    const s = setup();
    s.run('example.tower-25-bar');
    expect(s.state.project.name).toMatch(/tower/i);
    const before = s.state.project.members.length;
    s.run('edit.deselect');
    s.state.selection = { kind: 'member', ids: [s.state.project.members[0].id] };
    s.run('edit.delete');
    expect(s.state.project.members.length).toBe(before - 1);
  });
});

describe('keyboard shortcuts', () => {
  it('maps keys to the same commands as the menus', () => {
    const s = setup();
    const list = s.commands();
    const id = (k: ReturnType<typeof key>) => commandForKey(list, k, s.state)?.id ?? null;
    expect(id(key('k', { ctrlKey: true }))).toBe('help.palette');
    expect(id(key('k', { metaKey: true }))).toBe('help.palette');
    expect(id(key('z', { ctrlKey: true }))).toBe('edit.undo');
    expect(id(key('z', { ctrlKey: true, shiftKey: true }))).toBe('edit.redo');
    expect(id(key('y', { ctrlKey: true }))).toBe('edit.redo');
    expect(id(key('s', { ctrlKey: true }))).toBe('file.save');
    expect(id(key('o', { ctrlKey: true }))).toBe('file.open');
    expect(id(key('q', { ctrlKey: true }))).toBeNull();
    expect(id(key('m', { altKey: true }))).toBeNull();
    expect(id(key('M'))).toBe('tool.member');
    expect(id(key('6'))).toBe('view.diagram.Mz');
    expect(id(key('0'))).toBe('view.diagram.none');
    expect(id(key('d'))).toBe('view.toggle.deformed');
    expect(id(key('r'))).toBe('view.toggle.reactions');
    expect(id(key('u'))).toBe('view.toggle.utilisation');
    expect(id(key('f'))).toBe('view.camera.fit');
    expect(id(key('g'))).toBe('tool.snap');
    expect(id(key('?'))).toBe('help.shortcuts');
    expect(id(key('Delete'))).toBeNull();
    expect(id(key('w'))).toBeNull();
  });

  it('deletes only when something is selected', () => {
    const s = setup();
    s.state.selection = { kind: 'node', ids: ['N1'] };
    expect(commandForKey(s.commands(), key('Backspace'), s.state)?.id).toBe('edit.delete');
  });

  it('shows the platform modifier', () => {
    expect(modKey(true)).toBe('⌘');
    expect(modKey(false)).toBe('Ctrl');
    const mac = buildCommands(
      {
        state: initialState3D(example('building-frame')),
        dispatch: () => {},
        solved: true,
        host: host(),
      },
      true,
    );
    expect(commandById(mac, 'help.palette')?.shortcut).toBe('⌘ K');
  });
});

describe('palette matching', () => {
  it('needs every word and ranks label matches first', () => {
    expect(paletteScore('Save view as PNG file.image', 'envelope', ['export'])).toBe(0);
    expect(paletteScore('Envelope of the combinations results.envelope', 'envelope')).toBe(1);
    expect(paletteScore('Pad footing and column example.pad-footing', 'pad footing')).toBe(1);
    expect(paletteScore('Member tool tool.member', 'tool mem')).toBe(0.8);
    expect(paletteScore('Undo edit.undo', 'do')).toBe(0.6);
    expect(paletteScore('Snap to grid tool.snap', 'tools', ['Tools'])).toBe(0.3);
    expect(paletteScore('Anything', '  ')).toBe(1);
    expect(paletteScore('Contour: σ (MPa)', '(mpa')).toBe(0.8);
  });
});
