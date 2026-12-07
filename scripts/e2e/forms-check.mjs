// The checks of --forms against the mock site (scripts/e2e/server-check.mjs runs them with --forms): the form of a
// feedback_form page (the fields of the site's definition only, never the hidden recipient, a CSRF token, a hidden
// honeypot), no form on other pages, the refusals of /api/exp-form (405, cross-site 403, no or a wrong token 403, too
// large 413, an unknown form 404, a form that is not apiSubmittable any more 409), a submission stored by the site, an
// invalid e-mail address answered with its code and nothing stored, a field the site refuses (422 unknown_field)
// answered with the field's code and no value, a filled honeypot answered "sent" with nothing
// stored, a recipient value posted by a visitor never forwarded to the site, the same values twice sent once, and the
// per-visitor limit. A live run checks that a page without a form shows none and that the route refuses a post
// without a token (the form itself needs the feature set forms switched on on the site).
import { createHmac } from 'node:crypto';
import { URLSearchParams } from 'node:url';

/** The CSRF key of the e2e apps (at least 32 characters). */
const FORMS_SECRET = 'e2e-forms-secret-0123456789abcdefghijklmnop';
/** The per-visitor limit of the run (the checks below count the posts that reach it). */
const RATE_LIMIT = 6;

/** The variables of a --forms app. */
export function formsEnv() {
  return { FORMS_SECRET, FORMS_RATE_LIMIT: String(RATE_LIMIT), FORMS_RATE_WINDOW: '600' };
}

/** The mock's option forms: a recipient address the site hides (graphql.ini HiddenFieldList[]). */
export function formsOptions() {
  return { fields: { feedback_form: [{ identifier: 'recipient', name: 'Recipient', type: 'ezemail' }] }, hiddenFields: ['feedback_form/recipient'] };
}

/** The example site with two feedback forms below the root: Contact (/contact) and Survey (/survey). */
export function withForms(site) {
  return site
    .content('feedback_form', { name: 'Contact', urlAlias: 'contact', description: '<p>Write to us.</p>' })
    .content('feedback_form', { name: 'Survey', urlAlias: 'survey', description: '<p>Tell us more.</p>' });
}

/** A token as the app makes it (formToken of forms.ts): for a form the test does not render. */
function tokenFor(nodeId, contentId) {
  const payload = `${nodeId}.${contentId}`;
  return `${payload}.${createHmac('sha256', FORMS_SECRET).update(`exp-form/1\n${payload}`).digest('base64url')}`;
}

const attr = (html, name) => new RegExp(`name="${name}"[^>]*value="([^"]*)"|value="([^"]*)"[^>]*name="${name}"`).exec(html);
const valueOf = (html, name) => {
  const m = attr(html, name);
  return (m?.[1] ?? m?.[2] ?? '').replace(/&amp;/g, '&').replace(/&#x2F;|&#47;/g, '/');
};

export async function checkForms({ base, check, get, live, mock, graphql }) {
  const post = async (fields, { origin = base, type = 'application/x-www-form-urlencoded', body, method = 'POST' } = {}) => {
    const response = await fetch(`${base}/api/exp-form`, {
      method,
      redirect: 'manual',
      headers: { ...(origin ? { Origin: origin } : {}), ...(method === 'GET' ? {} : { 'Content-Type': type }) },
      ...(method === 'GET' ? {} : { body: body ?? new URLSearchParams(fields).toString() }),
    });
    return { status: response.status, location: response.headers.get('location') ?? '', text: await response.text() };
  };
  const home = await get('/');
  check('forms: no form on a page of another class', !/id="exp-form"|name="exp_token"/.test(home.text));
  const refusedGet = await post({}, { method: 'GET' });
  check('forms: GET /api/exp-form 405', refusedGet.status === 405, String(refusedGet.status));
  if (live) {
    const noToken = await post({ sender_name: 'Ada' });
    check('forms: a post without a token is refused', noToken.status === 403 || noToken.status === 503, String(noToken.status));
    return;
  }

  const page = await get('/contact');
  check('forms: the form page 200', page.status === 200, String(page.status));
  check('forms: the form is shown', /id="exp-form"/.test(page.text) && /action="\/api\/exp-form"/.test(page.text), page.text.slice(0, 200));
  for (const field of ['sender_name', 'subject', 'message', 'email']) check(`forms: the field ${field}`, new RegExp(`name="${field}"`).test(page.text));
  check('forms: the hidden recipient is never in the page', !/recipient/i.test(page.text));
  const honeypot = /<div hidden(?:="")? aria-hidden="true">([\s\S]*?)<\/div>/.exec(page.text)?.[1] ?? '';
  const honeypotInput = /<input [^>]*name="exp_hp_website"[^>]*>/.exec(honeypot)?.[0] ?? '';
  check('forms: the honeypot is hidden', /tabindex="-1"/i.test(honeypotInput) && /autocomplete="off"/i.test(honeypotInput), honeypot.slice(0, 200));
  const token = valueOf(page.text, 'exp_token');
  check('forms: a CSRF token', /^\d+\.\d+\.[A-Za-z0-9_-]{43}$/.test(token), token);
  check('forms: the return path', valueOf(page.text, 'exp_return') === '/contact', valueOf(page.text, 'exp_return'));
  const [nodeId, contentId] = token.split('.').map(Number);
  const stored = () => mock.collections(contentId).length;
  const valid = { exp_token: token, exp_return: '/contact', sender_name: 'Ada', subject: 'Hello', message: 'A message from the e2e test.', email: 'ada@example.com' };
  const sent = (r) => r.status === 303 && /^\/contact\?exp_form=sent#exp-form$/.test(r.location);

  // refusals: nothing reaches the site
  const before = stored();
  const cross = await post(valid, { origin: 'https://evil.example' });
  check('forms: cross-site Origin 403', cross.status === 403, String(cross.status));
  const noOrigin = await post(valid, { origin: '' });
  check('forms: no Origin 403', noOrigin.status === 403, String(noOrigin.status));
  const noToken = await post({ ...valid, exp_token: '' });
  check('forms: no token 403', noToken.status === 403, String(noToken.status));
  const badToken = await post({ ...valid, exp_token: `${nodeId}.${contentId}.${'A'.repeat(43)}` });
  check('forms: a wrong token 403', badToken.status === 403, String(badToken.status));
  const otherForm = await post({ ...valid, exp_token: `${nodeId}.${contentId + 1}.${token.split('.')[2]}` });
  check('forms: the token of another form 403', otherForm.status === 403, String(otherForm.status));
  const large = await post({ ...valid, message: 'x'.repeat(70 * 1024) });
  check('forms: a body over 64 KiB 413', large.status === 413, String(large.status));
  const json = await post({}, { type: 'application/json', body: JSON.stringify(valid) });
  check('forms: JSON 415 (a form post only)', json.status === 415, String(json.status));
  const unknown = await post({ ...valid, exp_token: tokenFor(999999, 999999) });
  check('forms: an unknown form 404', unknown.status === 404, String(unknown.status));
  check('forms: no refusal reached the site', stored() === before, `${stored() - before} stored`);

  // a form that is not apiSubmittable any more: a required field hidden by the site (*/email)
  const survey = await graphql('query { node(urlAlias: "survey") { id location { id } } }');
  const surveyToken = tokenFor(survey.node.location.id, survey.node.id);
  mock.forms.hiddenFields.push('*/email');
  try {
    const notSubmittable = await post({ ...valid, exp_token: surveyToken, exp_return: '/survey' });
    check('forms: not apiSubmittable any more 409', notSubmittable.status === 409, String(notSubmittable.status));
    const surveyPage = await get('/survey');
    check('forms: a form that is not apiSubmittable is not shown', surveyPage.status === 200 && !/id="exp-form"|name="exp_token"/.test(surveyPage.text), String(surveyPage.status));
  } finally {
    mock.forms.hiddenFields.splice(mock.forms.hiddenFields.indexOf('*/email'), 1);
  }
  check('forms: nothing of the survey stored', mock.collections(survey.node.id).length === 0);

  // posts that reach the per-visitor limit, counted
  let counted = 0;
  const ok = await post(valid);
  counted++;
  check('forms: a valid post 303 sent', sent(ok), `${ok.status} ${ok.location}`);
  const record = mock.collections(contentId).at(-1);
  check('forms: the submission stored by the site', stored() === before + 1 && record?.values['email'] === 'ada@example.com' && record?.values['sender_name'] === 'Ada', `${stored() - before}`);
  const again = await post(valid);
  counted++;
  check('forms: the same values again: sent once', sent(again) && stored() === before + 1, `${again.status} ${stored() - before}`);
  const invalid = await post({ ...valid, email: 'not-an-address', message: 'Another message.' });
  counted++;
  check('forms: an invalid e-mail 303 with its code', invalid.status === 303 && invalid.location === `/contact?exp_form=invalid&exp_fields=${encodeURIComponent('email:INVALID_EMAIL')}#exp-form`, invalid.location);
  check('forms: an invalid post is not stored', stored() === before + 1);
  check('forms: the code, never the value, in the address', !invalid.location.includes('not-an-address'));
  // a field the site stopped offering after the app read the form: 422 unknown_field of the site, shown as the
  // field's code (mock.forms.refuseNext refuses it for the next submission only)
  mock.forms.refuseNext.push('email');
  const gone = await post({ ...valid, message: 'A field the site does not offer any more.' });
  counted++;
  check('forms: a field the site refuses (422 unknown_field) 303 with its code', gone.status === 303 && gone.location === `/contact?exp_form=invalid&exp_fields=${encodeURIComponent('email:UNKNOWN_FIELD')}#exp-form`, `${gone.status} ${gone.location}`);
  check('forms: unknown_field: no value in the address', !gone.location.includes('ada@example.com') && !gone.location.includes('does%20not%20offer'));
  check('forms: unknown_field: nothing stored', stored() === before + 1 && mock.forms.refuseNext.length === 0);
  const goneStatus = await get(`/contact?exp_form=invalid&exp_fields=${encodeURIComponent('email:UNKNOWN_FIELD')}`);
  if (!goneStatus.text.includes('data-exp-form-status')) check('forms: unknown_field: the status is read in the browser', goneStatus.status === 200 && /data-exp-form=/.test(goneStatus.text));
  else check('forms: unknown_field: the field\'s code shown', /data-exp-field-error="email:UNKNOWN_FIELD"/.test(goneStatus.text) && !/ada@example\.com/.test(goneStatus.text));
  const bot = await post({ ...valid, message: 'Buy now.', exp_hp_website: 'https://spam.example' });
  counted++;
  check('forms: a filled honeypot answered "sent"', sent(bot), bot.location);
  check('forms: a filled honeypot stores nothing', stored() === before + 1);
  const submitsBefore = mock.requests.filter((r) => /\/forms\/forms\/\d+\/submissions$/.test(r.path) && r.method === 'POST').length;
  const recipient = await post({ ...valid, message: 'With an address of my own.', recipient: 'attacker@evil.example' });
  counted++;
  const submits = mock.requests.filter((r) => /\/forms\/forms\/\d+\/submissions$/.test(r.path) && r.method === 'POST');
  const last = submits.at(-1);
  check('forms: a post with a recipient value is sent without it', sent(recipient) && submits.length === submitsBefore + 1, `${recipient.status} ${recipient.location}`);
  check('forms: the recipient value never reaches the site', !!last && !/recipient|attacker@evil/.test(last.body ?? '') && mock.collections(contentId).at(-1)?.values['recipient'] === '', last?.body ?? '');
  check('forms: no submission ever carried a recipient', submits.every((r) => !/recipient/.test(r.body ?? '')));

  // the status on the page the route sends back to (Next.js reads it in the browser: its page is cached for everyone)
  const status = await get(`/contact?exp_form=invalid&exp_fields=${encodeURIComponent('email:INVALID_EMAIL,message:<i id=exp-xss>')}`);
  check('forms: the page after a post 200', status.status === 200, String(status.status));
  check('forms: no markup from the address', !/<i id="?exp-xss/.test(status.text));
  if (!status.text.includes('data-exp-form-status')) check('forms: the status is read in the browser', /data-exp-form=/.test(status.text));
  else check('forms: the status of the field shown', /data-exp-form-status="invalid"/.test(status.text) && /data-exp-field-error="email:INVALID_EMAIL"/.test(status.text));

  // the per-visitor limit: the posts above counted
  let limited = null;
  for (let i = counted; i <= RATE_LIMIT; i++) {
    const r = await post({ ...valid, message: `Message ${i}.` });
    if (/exp_form=limited/.test(r.location)) {
      limited = i + 1;
      break;
    }
  }
  check('forms: the per-visitor limit answers "limited"', limited === RATE_LIMIT + 1, `at post ${limited ?? 'none'} of limit ${RATE_LIMIT}`);
}
