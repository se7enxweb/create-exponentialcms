// The live events of the signed-in user (--realtime). The page itself is static and holds nothing of the user: the
// browser opens /api/exp-live, which answers only with a session.
import { LiveView } from '../../exponential/live-view';

export const metadata = { title: 'Live events' };

export default function LivePage() {
  return (
    <main>
      <h1>Live events</h1>
      <LiveView />
    </main>
  );
}
