'use client';
// The live events in the browser (--realtime): live-feed.ts connects to /api/exp-live; this shows its state and the
// newest events. Signed out: a link to the sign-in.
import { useEffect, useState } from 'react';
import { startLiveFeed, type LiveState } from './live-feed';

export function LiveView() {
  const [state, setState] = useState<LiveState>({ status: 'connecting', items: [] });
  useEffect(() => startLiveFeed(setState), []);
  return (
    <section className="exp-live" data-exp-live={state.status} aria-live="polite">
      {state.status === 'signed-out' ? (
        <p>
          <a href="/auth/login?returnTo=/live">Sign in</a> to see your live events.
        </p>
      ) : (
        <p>Connection: {state.status}</p>
      )}
      <ul>
        {state.items.map((item) => (
          <li key={item.id} data-exp-live-event={item.id}>
            {item.kind}
            {item.objectId !== null ? ` (content ${item.objectId})` : ''}
          </li>
        ))}
      </ul>
    </section>
  );
}
