// The live events in the browser (--realtime): one connection to this app's /api/exp-live (never to the site, and
// without a token: the server adds the user's from the session cookie), through @exponentialcms/realtime, which
// reconnects with backoff and resumes from the last event. A page shows the newest events and the connection's state.
import { createRealtime, sseTransport, type RealtimeStatus } from '@exponentialcms/realtime';

/** An event as a page shows it: its position, kind and content, nothing else. */
export interface LiveItem {
  id: string;
  kind: string;
  objectId: number | null;
}

/** What a page renders: the state of the connection and the newest events (at most `max`). */
export interface LiveState {
  status: RealtimeStatus | 'signed-out';
  items: LiveItem[];
}

/** The address of the stream (same origin). */
export const LIVE_ROUTE = '/api/exp-live';

/** Opens the feed in this window; `onChange` gets every new state. Returns stop(). */
export function startLiveFeed(onChange: (state: LiveState) => void, options: { max?: number; win?: Window } = {}): () => void {
  const win = options.win ?? window;
  const max = options.max ?? 20;
  let state: LiveState = { status: 'connecting', items: [] };
  const emit = (next: LiveState): void => {
    state = next;
    onChange(state);
  };
  const realtime = createRealtime({
    transport: sseTransport({
      url: new URL(LIVE_ROUTE, win.location.href).href,
      // the server ignores the query: it subscribes to LIVE_SUBSCRIPTION itself
      method: 'GET',
      credentials: 'same-origin',
      // a 401: the session ended; no retry until the page is loaded again after signing in
      onUnauthorized: () => {
        emit({ ...state, status: 'signed-out' });
        return false;
      },
    }),
    subscription: { extraKinds: ['mutation'], purgeTags: false },
  });
  const offStatus = realtime.onStatus((status) => {
    if (state.status !== 'signed-out') emit({ ...state, status });
  });
  const offEvent = realtime.onEvent((event) => {
    const item: LiveItem = { id: event.id ?? '', kind: event.kind, objectId: typeof event.event.objectId === 'number' ? event.event.objectId : null };
    emit({ ...state, items: [item, ...state.items].slice(0, max) });
  });
  realtime.connect();
  return () => {
    offStatus();
    offEvent();
    realtime.close();
  };
}
