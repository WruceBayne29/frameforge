import { Drawer } from '@base-ui/react/drawer';
import { useEffect, useState } from 'react';
import { PANEL_TABS } from './commands';
import { PanelTabs } from './SidePanel3D';
import { useWorkspace } from './workspace';

/** Half the screen, or the full height between the toolbars and the tab bar. */
const SNAP_POINTS = [0.5, 1];

/**
 * Phone: a row of tab buttons along the bottom edge; each opens the panel as a bottom sheet
 * (Base UI Drawer) that snaps to half or nearly full height. The sheet is not modal, so the
 * model stays usable above it.
 */
export default function PhonePanel3D() {
  const ws = useWorkspace();
  const [snap, setSnap] = useState<Drawer.Root.SnapPoint | null>(SNAP_POINTS[0]);
  const { setSheetOpen } = ws;
  // Arriving at phone width (or a narrowed window) shows the whole model first.
  useEffect(() => setSheetOpen(false), [setSheetOpen]);
  return (
    <>
      <aside className="panel sheet-bar" aria-label="Model data and results">
        <div className="tabs" role="toolbar" aria-label="Open a panel">
          {PANEL_TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              className={`tab${ws.sheetOpen && ws.tab === t.id ? ' active' : ''}`}
              aria-pressed={ws.sheetOpen && ws.tab === t.id}
              onClick={() => {
                if (ws.sheetOpen && ws.tab === t.id) ws.setSheetOpen(false);
                else {
                  setSnap(SNAP_POINTS[0]);
                  ws.showTab(t.id);
                }
              }}
            >
              {t.label}
            </button>
          ))}
        </div>
      </aside>
      <Drawer.Root
        open={ws.sheetOpen}
        onOpenChange={ws.setSheetOpen}
        modal={false}
        disablePointerDismissal
        snapPoints={SNAP_POINTS}
        snapPoint={snap}
        onSnapPointChange={setSnap}
      >
        <Drawer.Portal>
          <Drawer.Viewport className="sheet-viewport">
            <Drawer.Popup className="panel sheet" data-testid="panel-sheet">
              <header className="sheet-head">
                <span className="sheet-handle" aria-hidden="true" />
                <Drawer.Title className="sheet-title">
                  {PANEL_TABS.find((t) => t.id === ws.tab)?.label}
                </Drawer.Title>
                <Drawer.Close className="sheet-close icon-btn" aria-label="Close panel">
                  <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
                    <path d="M6 9l6 6 6-6" stroke="currentColor" strokeWidth="1.5" fill="none" />
                  </svg>
                </Drawer.Close>
              </header>
              {/* The tab bar under the sheet switches tabs; the sheet shows only the content. */}
              <PanelTabs list={false} />
            </Drawer.Popup>
          </Drawer.Viewport>
        </Drawer.Portal>
      </Drawer.Root>
    </>
  );
}
