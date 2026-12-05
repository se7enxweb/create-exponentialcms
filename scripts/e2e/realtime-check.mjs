// The checks of --realtime against the mock site (scripts/e2e/server-check.mjs runs them with --realtime): the page
// /live; the stream /api/exp-live refused without a session (401, nothing opened at the site), to another site (403)
// and to another method (405); then two users signed in through the site's form, each with a stream through the proxy:
// the headers of an unbuffered stream (text/event-stream, no-store, X-Accel-Buffering: no) and no token anywhere; the
// site opened with each user's own token; an event for everyone reaches both; a recipient-only event reaches its
// recipient only, never the other user: a notification (notification.created with id, type, source, reference, as
// se7enxweb/exponential#441 declares it; EXPONENTIAL_LIVE_NOTIFICATIONS=true) and no recipient field in it; a reconnect
// with Last-Event-ID resumes after the last event seen. A live run checks the page and the refusals only (PENDING #441).
import { URLSearchParams } from 'node:url';
import { TextDecoder } from 'node:util';
import { Jar } from './layouts-check.mjs';

/** The second user of the mock's sign-in (the first is the editor of layouts-check, user 14). */
export const MEMBER = { login: 'member', password: 'e2e-member-password', userId: 15 };

export async function signIn(base, login, password) {
  const jar = new Jar();
  const start = await fetch(`${base}/auth/login?returnTo=%2Flive`, { redirect: 'manual' });
  jar.take(start.headers);
  const authorize = new URL(start.headers.get('location') ?? '', base);
  const form = await fetch(authorize, { redirect: 'manual' });
  const html = await form.text();
  const fields = new URLSearchParams();
  for (const m of html.matchAll(/<input type="hidden" name="([^"]+)" value="([^"]*)">/g)) fields.set(m[1], m[2].replace(/&#(\d+);/g, (_, c) => String.fromCharCode(Number(c))));
  fields.set('login', login);
  fields.set('password', password);
  const signedIn = await fetch(authorize.origin + authorize.pathname, { method: 'POST', redirect: 'manual', body: fields });
  const callback = new URL(signedIn.headers.get('location') ?? '', base);
  const done = await fetch(`${base}${callback.pathname}${callback.search}`, { redirect: 'manual', headers: { Cookie: jar.header() } });
  jar.take(done.headers);
  return { jar, ok: done.status >= 300 && done.status < 400 && jar.size > 0 };
}

/** A stream of /api/exp-live read as it comes: its answer, the events seen (id of the SSE frame and the payload). */
async function openStream(base, headers) {
  const abort = new globalThis.AbortController();
  const response = await fetch(`${base}/api/exp-live`, { headers: { Accept: 'text/event-stream', ...headers }, signal: abort.signal, redirect: 'manual' });
  const stream = { response, events: [], text: '', closed: false, abort: () => abort.abort() };
  if (response.status === 200 && response.body) {
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    (async () => {
      let buffer = '';
      try {
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          const chunk = decoder.decode(value, { stream: true });
          stream.text += chunk;
          buffer += chunk;
          let at;
          while ((at = buffer.indexOf('\n\n')) >= 0) {
            const frame = buffer.slice(0, at);
            buffer = buffer.slice(at + 2);
            const id = /^id: (.*)$/m.exec(frame)?.[1];
            const data = /^data: (.*)$/m.exec(frame)?.[1];
            if (/^event: next$/m.test(frame) && data) {
              try {
                stream.events.push({ sseId: id, event: JSON.parse(data).data?.contentEvents ?? null });
              } catch {
                stream.events.push({ sseId: id, event: null });
              }
            }
          }
        }
      } catch {
        // aborted
      }
      stream.closed = true;
    })();
  } else {
    await response.body?.cancel().catch(() => undefined);
  }
  return stream;
}

async function until(test, ms = 5000) {
  const end = Date.now() + ms;
  while (!test() && Date.now() < end) await new Promise((r) => setTimeout(r, 25));
  return test();
}

export async function checkRealtime({ base, check, get, live, mock }) {
  const page = await get('/live');
  check('realtime: the page /live 200', page.status === 200, String(page.status));
  check('realtime: no token in the page', !/mockat_|mockrt_|e2e-auth-secret/.test(page.text));
  const subscribes = () => (mock ? mock.requests.filter((r) => r.path.endsWith('/api/graphql/subscribe')).length : 0);
  const before = subscribes();
  const anonymous = await openStream(base, {});
  check('realtime: no stream without a session (401)', anonymous.response.status === 401 || (live && anonymous.response.status === 503), String(anonymous.response.status));
  const posted = await fetch(`${base}/api/exp-live`, { method: 'POST', redirect: 'manual', headers: { Origin: base } });
  check('realtime: POST /api/exp-live 405', posted.status === 405, String(posted.status));
  const crossSite = await openStream(base, { 'Sec-Fetch-Site': 'cross-site' });
  check('realtime: a request of another site 403', crossSite.response.status === 403, String(crossSite.response.status));
  const otherOrigin = await openStream(base, { Origin: 'https://evil.example' });
  check('realtime: another Origin 403', otherOrigin.response.status === 403, String(otherOrigin.response.status));
  if (live) return;
  check('realtime: no refusal opened a stream at the site', subscribes() === before, `${subscribes() - before}`);

  // two users, each signed in through the site's form
  const editor = await signIn(base, 'editor', 'e2e-editor-password');
  const member = await signIn(base, MEMBER.login, MEMBER.password);
  check('realtime: two users signed in', editor.ok && member.ok);
  const a = await openStream(base, { Cookie: editor.jar.header() });
  const b = await openStream(base, { Cookie: member.jar.header() });
  try {
    for (const [name, s] of [['editor', a], ['member', b]]) {
      const h = s.response.headers;
      check(`realtime: the ${name}'s stream 200`, s.response.status === 200, String(s.response.status));
      check(`realtime: ${name}: text/event-stream`, (h.get('content-type') ?? '').startsWith('text/event-stream'), h.get('content-type') ?? '');
      check(`realtime: ${name}: Cache-Control no-store`, /no-store/.test(h.get('cache-control') ?? ''), h.get('cache-control') ?? '');
      check(`realtime: ${name}: X-Accel-Buffering no`, h.get('x-accel-buffering') === 'no', h.get('x-accel-buffering') ?? '');
      check(`realtime: ${name}: no token in the answer's headers`, ![...h.values()].some((v) => /mockat_|mockrt_|Bearer/.test(v)));
    }
    check('realtime: both streams open at the site', await until(() => mock.openSubscriptions >= 2), String(mock.openSubscriptions));
    const opened = mock.requests.filter((r) => r.path.endsWith('/api/graphql/subscribe')).slice(-2);
    check('realtime: the site was asked with each user\'s own token', opened.map((r) => r.user?.id).sort().join(',') === '14,15', JSON.stringify(opened.map((r) => r.user)));

    const forMember = mock.notify(MEMBER.userId, { id: 901, type: 'e2e.test', source: 'e2eForMember', reference: 'e2e/member' });
    const forEditor = mock.notify(14, { id: 902, type: 'e2e.test', source: 'e2eForEditor', reference: 'e2e/editor' });
    const everyone = mock.emitEvent({ event: 'mutation', mutation: 'e2eForEveryone' });
    const ids = (s) => s.events.map((e) => e.event?.id);
    const seen = await until(() => ids(a).includes(everyone.id) && ids(b).includes(everyone.id));
    check('realtime: an event for everyone reaches both, through the proxy', seen, `${ids(a).length} ${ids(b).length}`);
    check('realtime: the member gets the member\'s event', ids(b).includes(forMember.id));
    check('realtime: the editor gets the editor\'s event', ids(a).includes(forEditor.id));
    check('realtime: the editor never sees the member\'s event', !ids(a).includes(forMember.id) && !a.text.includes('e2eForMember'));
    check('realtime: the member never sees the editor\'s event', !ids(b).includes(forEditor.id) && !b.text.includes('e2eForEditor'));
    check('realtime: no token in a stream', !/mockat_|mockrt_/.test(a.text + b.text));
    const notification = b.events.find((e) => e.event?.id === forMember.id)?.event;
    check('realtime: the member\'s notification is notification_created with id, type, source, reference', notification?.event === 'notification_created' && JSON.stringify((notification?.data ?? []).map(({ name, value }) => ({ name, value }))) === JSON.stringify([{ name: 'id', value: '901' }, { name: 'type', value: 'e2e.test' }, { name: 'source', value: 'e2eForMember' }, { name: 'reference', value: 'e2e/member' }]), JSON.stringify(notification));
    check('realtime: no recipient field in a stream', !/recipient/i.test(a.text + b.text));

    // a reconnect resumes after the last event seen (Last-Event-ID passed through to the site)
    const last = a.events.find((e) => e.event?.id === forEditor.id)?.sseId;
    a.abort();
    const later = mock.emitEvent({ event: 'mutation', mutation: 'e2eWhileAway' });
    const again = await openStream(base, { Cookie: editor.jar.header(), 'Last-Event-ID': last ?? '' });
    try {
      const resumed = await until(() => ids(again).includes(later.id));
      check('realtime: Last-Event-ID resumes with what was missed', resumed && ids(again).includes(everyone.id) && !ids(again).includes(forEditor.id), JSON.stringify(ids(again)));
      check('realtime: the resumed stream never has the member\'s event', !ids(again).includes(forMember.id));
    } finally {
      again.abort();
    }
  } finally {
    a.abort();
    b.abort();
  }
}
