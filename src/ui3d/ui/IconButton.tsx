import { Tooltip } from '@base-ui/react/tooltip';
import type { ReactNode } from 'react';

/** Keyboard shortcut as keycaps: `Ctrl K` becomes two caps. */
export function Keys({ keys }: { keys: string }) {
  return (
    <span className="keys">
      {keys.split(' ').map((k) => (
        <kbd key={k}>{k}</kbd>
      ))}
    </span>
  );
}

/** Tooltip for any trigger element: a label, an optional shortcut and an optional hint. */
export function Tip({
  label,
  shortcut,
  hint,
  side = 'bottom',
  children,
}: {
  label: string;
  shortcut?: string;
  hint?: string;
  side?: 'top' | 'bottom' | 'left' | 'right';
  /** A single element rendered as the trigger. */
  children: React.ReactElement;
}) {
  return (
    <Tooltip.Root>
      <Tooltip.Trigger render={children} />
      <Tooltip.Portal>
        <Tooltip.Positioner side={side} sideOffset={6} className="tip-positioner">
          <Tooltip.Popup className="tooltip">
            <span className="tip-head">
              <span>{label}</span>
              {shortcut && <Keys keys={shortcut} />}
            </span>
            {hint && <span className="tip-hint">{hint}</span>}
          </Tooltip.Popup>
        </Tooltip.Positioner>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}

export interface IconButtonProps {
  label: string;
  icon: ReactNode;
  onClick: () => void;
  shortcut?: string;
  hint?: string;
  disabled?: boolean;
  /** Toggle buttons: pressed state. */
  pressed?: boolean;
  className?: string;
  side?: 'top' | 'bottom' | 'left' | 'right';
  /** Text shown next to the icon. */
  text?: string;
}

/** A square toolbar button with a tooltip; its accessible name is the label. */
export function IconButton({
  label,
  icon,
  onClick,
  shortcut,
  hint,
  disabled,
  pressed,
  className = '',
  side,
  text,
}: IconButtonProps) {
  return (
    <Tip label={label} shortcut={shortcut} hint={hint} side={side}>
      <button
        type="button"
        className={`icon-btn${text ? ' with-text' : ''}${className ? ` ${className}` : ''}`}
        aria-label={text ? undefined : label}
        aria-pressed={pressed}
        disabled={disabled}
        onClick={onClick}
      >
        {icon}
        {text && <span>{text}</span>}
      </button>
    </Tip>
  );
}
