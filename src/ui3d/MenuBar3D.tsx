import { Menu } from '@base-ui/react/menu';
import { Menubar } from '@base-ui/react/menubar';
import { Check } from 'lucide-react';
import { commandById } from './commands';
import type { Command, CommandGroup } from './commands';
import { Keys } from './ui/IconButton';

type Entry = string | '-' | { label: string; group: CommandGroup };

/** The menus and the commands in each, by id; `-` is a separator. */
const MENUS: Array<{ label: string; items: Entry[] }> = [
  {
    label: 'File',
    items: [
      'file.new-space',
      'file.new-plane',
      '-',
      'file.open',
      'file.import',
      'file.save',
      '-',
      'file.share',
      'file.report',
      'file.image',
    ],
  },
  {
    label: 'Edit',
    items: [
      'edit.undo',
      'edit.redo',
      '-',
      'edit.delete',
      'edit.deselect',
      '-',
      { label: 'Tools', group: 'Tools' },
    ],
  },
  {
    label: 'View',
    items: [
      'view.camera.fit',
      'view.camera.iso',
      'view.camera.top',
      'view.camera.front',
      'view.camera.side',
      '-',
      'view.toggle.deformed',
      'view.toggle.reactions',
      'view.toggle.utilisation',
      'view.toggle.loads',
      'view.toggle.supports',
      'view.toggle.labels',
      'view.toggle.grid',
      '-',
      { label: 'Diagrams and contours', group: 'Diagrams' },
      '-',
      'settings.theme',
    ],
  },
  {
    label: 'Analysis',
    items: [
      { label: 'Show results for', group: 'Results' },
      '-',
      'panel.loads',
      'panel.results',
      'panel.design',
      'panel.advanced',
      'analysis.modal',
      '-',
      'panel.tables',
      'panel.generate',
      'panel.properties',
    ],
  },
  {
    label: 'Help',
    items: ['help.palette', 'help.shortcuts'],
  },
];

function Item({ command }: { command: Command }) {
  const body = (
    <>
      <span className="menu-check" aria-hidden="true">
        {command.checked && <Check size={14} strokeWidth={1.5} />}
      </span>
      <span className="menu-label">{command.label}</span>
      {command.shortcut && <Keys keys={command.shortcut} />}
    </>
  );
  if (command.checked !== undefined) {
    return (
      <Menu.CheckboxItem
        className="menu-item"
        checked={command.checked}
        disabled={command.disabled}
        closeOnClick
        onCheckedChange={() => command.run()}
      >
        {body}
      </Menu.CheckboxItem>
    );
  }
  return (
    <Menu.Item className="menu-item" disabled={command.disabled} onClick={() => command.run()}>
      {body}
    </Menu.Item>
  );
}

function Popup({ children }: { children: React.ReactNode }) {
  return (
    <Menu.Portal>
      <Menu.Positioner className="menu-positioner" sideOffset={2} align="start">
        <Menu.Popup className="menu-popup">{children}</Menu.Popup>
      </Menu.Positioner>
    </Menu.Portal>
  );
}

export function MenuBar3D({ commands }: { commands: Command[] }) {
  return (
    <Menubar className="menubar" aria-label="Main menu">
      {MENUS.map((menu) => (
        <Menu.Root key={menu.label}>
          <Menu.Trigger className="menubar-trigger">{menu.label}</Menu.Trigger>
          <Popup>
            {menu.items.map((entry, k) => {
              if (entry === '-') return <Menu.Separator key={k} className="menu-sep" />;
              if (typeof entry === 'string') {
                const command = commandById(commands, entry);
                return command ? <Item key={entry} command={command} /> : null;
              }
              const items = commands.filter((c) => c.group === entry.group);
              if (items.length === 0) return null;
              return (
                <Menu.SubmenuRoot key={entry.label}>
                  <Menu.SubmenuTrigger className="menu-item">
                    <span className="menu-check" aria-hidden="true" />
                    <span className="menu-label">{entry.label}</span>
                    <span className="menu-more" aria-hidden="true">
                      ›
                    </span>
                  </Menu.SubmenuTrigger>
                  <Menu.Portal>
                    <Menu.Positioner className="menu-positioner" sideOffset={0} alignOffset={-4}>
                      <Menu.Popup className="menu-popup">
                        {items.map((c) => (
                          <Item key={c.id} command={c} />
                        ))}
                      </Menu.Popup>
                    </Menu.Positioner>
                  </Menu.Portal>
                </Menu.SubmenuRoot>
              );
            })}
          </Popup>
        </Menu.Root>
      ))}
    </Menubar>
  );
}
