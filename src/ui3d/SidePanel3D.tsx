import { Drawer } from '@base-ui/react/drawer';
import { Tabs } from '@base-ui/react/tabs';
import { useState } from 'react';
import { PANEL_TABS } from './commands';
import type { PanelTab } from './commands';
import { Advanced3D } from './panel/Advanced3D';
import { Design3D } from './panel/Design3D';
import { Generate3D } from './panel/Generate3D';
import { LoadCases3D } from './panel/LoadCases3D';
import { Properties3D } from './panel/Properties3D';
import { Results3D } from './panel/Results3D';
import { Tables3D } from './panel/Tables3D';
import { useMediaQuery } from './ui/media';
import { useWorkspace } from './workspace';

/** Below this width the side panel becomes a bottom sheet. */
export const PHONE_QUERY = '(max-width: 860px)';

function TabContent({ tab }: { tab: PanelTab }) {
  switch (tab) {
    case 'properties':
      return <Properties3D />;
    case 'tables':
      return <Tables3D />;
    case 'loads':
      return <LoadCases3D />;
    case 'generate':
      return <Generate3D />;
    case 'results':
      return <Results3D />;
    case 'design':
      return <Design3D />;
    case 'advanced':
      return <Advanced3D />;
  }
}

function TabList() {
  return (
    <Tabs.List className="tabs" aria-label="Panel">
      {PANEL_TABS.map((t) => (
        <Tabs.Tab key={t.id} value={t.id} className="tab">
          {t.label}
        </Tabs.Tab>
      ))}
    </Tabs.List>
  );
}

function PanelTabs() {
  const ws = useWorkspace();
  return (
    <Tabs.Root
      className="panel-tabs"
      value={ws.tab}
      onValueChange={(value) => ws.showTab(value as PanelTab)}
    >
      <TabList />
      {PANEL_TABS.map((t) => (
        <Tabs.Panel key={t.id} value={t.id} className="panel-body">
          {ws.tab === t.id && <TabContent tab={t.id} />}
        </Tabs.Panel>
      ))}
    </Tabs.Root>
  );
}

const SNAP_POINTS = [0.5, 0.92];

/**
 * Phone: a row of tab buttons along the bottom edge; each opens the panel as a bottom sheet
 * (Base UI Drawer) that snaps to half or nearly full height. The sheet is not modal, so the
 * model stays usable above it.
 */
function PhonePanel() {
  const ws = useWorkspace();
  const [snap, setSnap] = useState<Drawer.Root.SnapPoint | null>(SNAP_POINTS[0]);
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
              <div className="sheet-handle" aria-hidden="true" />
              <Drawer.Title className="visually-hidden">
                {PANEL_TABS.find((t) => t.id === ws.tab)?.label}
              </Drawer.Title>
              <PanelTabs />
              <Drawer.Close className="sheet-close icon-btn" aria-label="Close panel">
                <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
                  <path d="M6 9l6 6 6-6" stroke="currentColor" strokeWidth="1.5" fill="none" />
                </svg>
              </Drawer.Close>
            </Drawer.Popup>
          </Drawer.Viewport>
        </Drawer.Portal>
      </Drawer.Root>
    </>
  );
}

export function SidePanel3D() {
  const phone = useMediaQuery(PHONE_QUERY);
  if (phone) return <PhonePanel />;
  return (
    <aside className="panel" aria-label="Model data and results">
      <PanelTabs />
    </aside>
  );
}
