import { useState } from 'preact/hooks';
import { TabBar, type Tab } from './components/TabBar';

export function App() {
  const [tab, setTab] = useState<Tab>('shifts');
  return (
    <div class="screen">
      <div class="scroll" />
      <TabBar active={tab} onSelect={setTab} />
    </div>
  );
}
