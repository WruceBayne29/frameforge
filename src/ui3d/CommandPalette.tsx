import { Dialog } from '@base-ui/react/dialog';
import { Command as Cmdk } from 'cmdk';
import { Check } from 'lucide-react';
import { paletteScore } from './commands';
import type { Command, CommandGroup } from './commands';
import { Keys } from './ui/IconButton';

const ORDER: CommandGroup[] = [
  'Tools',
  'File',
  'Edit',
  'View',
  'Diagrams',
  'Results',
  'Analysis',
  'Examples',
  'Settings',
  'Help',
];

const HEADINGS: Record<CommandGroup, string> = {
  Tools: 'Tools',
  File: 'File and export',
  Edit: 'Edit',
  View: 'View',
  Diagrams: 'Diagrams and contours',
  Results: 'Load cases and combinations',
  Analysis: 'Analysis',
  Examples: 'Examples',
  Settings: 'Settings',
  Help: 'Help',
};

/**
 * Ctrl/⌘ K: every command by name. It opens and closes without animation: it is used many
 * times a day, from the keyboard.
 */
export default function CommandPalette({
  open,
  onOpenChange,
  commands,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  commands: Command[];
}) {
  const run = (c: Command) => {
    onOpenChange(false);
    // Let the dialog close (and focus return) before the command opens anything else.
    window.setTimeout(() => c.run(), 0);
  };
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Backdrop className="palette-backdrop" />
        <Dialog.Popup className="palette" data-testid="command-palette" aria-label="Commands">
          <Dialog.Title className="visually-hidden">Command palette</Dialog.Title>
          <Cmdk label="Commands" loop filter={paletteScore}>
            <div className="palette-input">
              <span className="palette-prompt" aria-hidden="true">
                &gt;
              </span>
              <Cmdk.Input placeholder="Type a command" autoFocus />
              <Keys keys="Esc" />
            </div>
            <Cmdk.List className="palette-list">
              <Cmdk.Empty className="palette-empty">No matching command</Cmdk.Empty>
              {ORDER.map((group) => {
                const items = commands.filter((c) => c.group === group && !c.disabled);
                if (items.length === 0) return null;
                return (
                  <Cmdk.Group key={group} heading={HEADINGS[group]}>
                    {items.map((c) => (
                      <Cmdk.Item
                        key={c.id}
                        value={`${c.label} ${c.id}`}
                        keywords={[HEADINGS[group], ...(c.keywords ?? [])]}
                        onSelect={() => run(c)}
                        className="palette-item"
                      >
                        <span className="menu-check" aria-hidden="true">
                          {c.checked && <Check size={14} strokeWidth={1.5} />}
                        </span>
                        <span className="menu-label">{c.label}</span>
                        {c.shortcut && <Keys keys={c.shortcut} />}
                      </Cmdk.Item>
                    ))}
                  </Cmdk.Group>
                );
              })}
            </Cmdk.List>
          </Cmdk>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
