import { Tabs } from '@base-ui/react/tabs';
import { lazy, Suspense } from 'react';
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
// The bottom sheet (Base UI Drawer) is only loaded at phone width.
const PhonePanel = lazy(() => import('./PhonePanel3D'));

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

export function PanelTabs({ list = true }: { list?: boolean }) {
  const ws = useWorkspace();
  return (
    <Tabs.Root
      className="panel-tabs"
      value={ws.tab}
      onValueChange={(value) => ws.showTab(value as PanelTab)}
    >
      {list && <TabList />}
      {PANEL_TABS.map((t) => (
        <Tabs.Panel key={t.id} value={t.id} className="panel-body">
          {ws.tab === t.id && <TabContent tab={t.id} />}
        </Tabs.Panel>
      ))}
    </Tabs.Root>
  );
}

export function SidePanel3D() {
  const phone = useMediaQuery(PHONE_QUERY);
  if (phone) {
    return (
      <Suspense fallback={<aside className="panel sheet-bar" />}>
        <PhonePanel />
      </Suspense>
    );
  }
  return (
    <aside className="panel" aria-label="Model data and results">
      <PanelTabs />
    </aside>
  );
}
