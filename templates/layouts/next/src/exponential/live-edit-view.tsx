'use client';
// The edit page in the browser: the layout with the overlay's attributes, re-rendered from the live store after
// every edit (no reload). Saving drafts and the Publish button are the overlay's (src/exponential/live-edit.ts).
import { useEffect, useState } from 'react';
import type { Layout, LiveLayout } from '@exponentialcms/layouts';
import { useLiveLayout } from '@exponentialcms/layouts/react';
import { LayoutView } from './blocks';
import type { LayoutEntry } from './layout';
import { startLiveEdit } from './live-edit';

function Live({ live }: { live: LiveLayout<LayoutEntry> }) {
  return <LayoutView layout={useLiveLayout(live)} edit />;
}

export function LiveEditView({ layout }: { layout: Layout<LayoutEntry> }) {
  const [live, setLive] = useState<LiveLayout<LayoutEntry> | null>(null);
  useEffect(() => {
    const running = startLiveEdit(layout);
    setLive(running.live);
    return () => running.stop();
  }, [layout]);
  return live ? <Live live={live} /> : <LayoutView layout={layout} edit />;
}
