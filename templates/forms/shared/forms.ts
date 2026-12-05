// The forms of this app (server only): information collection through the API contract's feature set forms
// (formsDefinition, formsSubmit of @exponentialcms/api; Exponential with [ApiOperationSettings] EnabledSetList[]=forms).
//
// A page shows a form only when the site's definition says apiSubmittable, and only the fields the definition lists:
// the site leaves out what graphql.ini HiddenFieldList[] and HiddenDatatypeList[] hide (the recipient and sender
// addresses of the standard forms), and EXPONENTIAL_HIDDEN_FIELDS hides more here. Without the feature set (404) or
// with any other answer no form is shown (fail closed).
//
// The browser posts to /api/exp-form, never to the site. The route checks, in this order: POST only (405), Origin =
// APP_URL (403), a body of at most 64 KiB (413), the CSRF token (HMAC of FORMS_SECRET over the node and content id of
// the form, 403), the form (404; 409 when it is not apiSubmittable any more). Then it answers 303 back to the page:
// ?exp_form=sent, invalid&exp_fields=<field>:<CODE>,..., limited or error, never a value. A filled honeypot is
// answered "sent" and nothing is sent; the same visitor sending the same values to the same form within ten minutes
// (the idempotency key: a hash of address, form and values) is answered as the first time without a second
// submission; each visitor (address) may send FORMS_RATE_LIMIT forms per form in FORMS_RATE_WINDOW seconds.
//
// The limits and idempotency keys live in this process's memory: an app on several instances needs a shared store.
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { createFormsApi } from '@exponentialcms/api';
import { createClient, anonymous, apiKey, gql } from '@exponentialcms/client';
import {
  HONEYPOT_FIELD,
  formFromContract,
  parseFormData,
  submitContractForm,
  validateForm,
  type FieldKind,
  type FormDefinition,
} from '@exponentialcms/forms';

/** The variables the forms read (all server-side; none has a public prefix). */
export interface FormsEnv {
  EXPONENTIAL_URL?: string | undefined;
  EXPONENTIAL_SITEACCESS?: string | undefined;
  /** A read key for the definitions (empty: anonymous). Submissions are sent without a key, as the site's form. */
  EXPONENTIAL_READ_KEY?: string | undefined;
  /** The address of this app as the browser sees it: the only Origin a form post is taken from. */
  APP_URL?: string | undefined;
  /** The key of the CSRF tokens: random, at least 32 characters (AUTH_SECRET is used when it is empty). */
  FORMS_SECRET?: string | undefined;
  AUTH_SECRET?: string | undefined;
  /** The classes whose pages may show a form, comma-separated (default feedback_form). */
  EXPONENTIAL_FORM_CLASSES?: string | undefined;
  /** Fields never shown here besides the site's own list: <class>/<attribute> or */<attribute>, comma-separated. */
  EXPONENTIAL_HIDDEN_FIELDS?: string | undefined;
  /** Forms one visitor may send to one form per window (default 5) and the window in seconds (default 600). */
  FORMS_RATE_LIMIT?: string | undefined;
  FORMS_RATE_WINDOW?: string | undefined;
}

/** The largest body /api/exp-form reads. */
export const FORM_BODY_LIMIT = 64 * 1024;
/** The address the forms post to. */
export const FORM_ACTION = '/api/exp-form';
const IDEMPOTENCY_MS = 10 * 60 * 1000;

/** A field as a form view renders it. */
export interface RenderedField {
  identifier: string;
  label: string;
  kind: FieldKind;
  required: boolean;
  /** The type of an input element (text, email, number, checkbox); textarea and select have their own element. */
  inputType: 'text' | 'email' | 'number' | 'checkbox';
  options: { value: string; label: string }[];
}

/** A form as a page renders it: no value, no secret but the CSRF token of this form. */
export interface RenderedForm {
  action: string;
  name: string;
  nodeId: number;
  contentId: number;
  token: string;
  returnTo: string;
  fields: RenderedField[];
  honeypot: string;
}

/** The status of a submission, from the query of the page it came back to. */
export interface FormStatus {
  state: 'sent' | 'invalid' | 'limited' | 'error';
  message: string;
  fields: { identifier: string; code: string; message: string }[];
}

function list(text: string | undefined): string[] {
  return (text ?? '').split(',').map((s) => s.trim()).filter(Boolean);
}

function secretOf(env: FormsEnv): string | undefined {
  const secret = env.FORMS_SECRET || env.AUTH_SECRET;
  return secret && secret.length >= 32 ? secret : undefined;
}

function sign(secret: string, payload: string): string {
  return createHmac('sha256', secret).update(`exp-form/1\n${payload}`).digest('base64url');
}

/** The CSRF token of a form: its node and content id, signed. A page that is cached keeps it valid. */
export function formToken(secret: string, nodeId: number, contentId: number): string {
  const payload = `${nodeId}.${contentId}`;
  return `${payload}.${sign(secret, payload)}`;
}

/** The node and content id of a valid token, or undefined. */
export function readFormToken(secret: string, token: string): { nodeId: number; contentId: number } | undefined {
  const m = /^([1-9][0-9]{0,9})\.([1-9][0-9]{0,9})\.([A-Za-z0-9_-]{43})$/.exec(token);
  if (!m) return undefined;
  const expected = Buffer.from(sign(secret, `${m[1]}.${m[2]}`));
  const given = Buffer.from(m[3] ?? '');
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return undefined;
  return { nodeId: Number(m[1]), contentId: Number(m[2]) };
}

/** A path of this app to go back to: one leading slash, no scheme, no host, no backslash; else /. */
export function safeReturnPath(value: string | undefined | null): string {
  const path = (value ?? '').split(/[?#]/)[0] ?? '';
  return /^\/(?![/\\])[^\s\\]*$/.test(path) ? path : '/';
}

function api(env: FormsEnv) {
  if (!env.EXPONENTIAL_URL) throw new Error('EXPONENTIAL_URL is not set');
  return createFormsApi({ baseUrl: env.EXPONENTIAL_URL, ...(env.EXPONENTIAL_SITEACCESS ? { siteaccess: env.EXPONENTIAL_SITEACCESS } : {}) });
}

function readApi(env: FormsEnv) {
  if (!env.EXPONENTIAL_URL) throw new Error('EXPONENTIAL_URL is not set');
  return createFormsApi({
    baseUrl: env.EXPONENTIAL_URL,
    ...(env.EXPONENTIAL_SITEACCESS ? { siteaccess: env.EXPONENTIAL_SITEACCESS } : {}),
    ...(env.EXPONENTIAL_READ_KEY ? { apiKey: env.EXPONENTIAL_READ_KEY } : {}),
  });
}

/** The form of the site at a node, or null (not a form, not apiSubmittable, a required field it cannot send, an error). */
async function definitionAt(env: FormsEnv, nodeId: number): Promise<{ form: FormDefinition; contentId: number; name: string; status: 'ok' } | { status: 'none' | 'not_api_submittable' }> {
  let definition;
  try {
    definition = await readApi(env).formsDefinition({ nodeId });
  } catch {
    return { status: 'none' };
  }
  if (!definition.anonymous) return { status: 'none' };
  const { form, reason } = formFromContract(definition, { hiddenFields: list(env.EXPONENTIAL_HIDDEN_FIELDS) });
  if (!form) return { status: reason === 'not_api_submittable' ? 'not_api_submittable' : 'none' };
  return { form, contentId: definition.objectId, name: definition.name, status: 'ok' };
}

const NODE_QUERY = gql<{ node: { location: { id: number } | null } | null }, { alias: string }>`
  query ExpFormNode($alias: String!) { node(urlAlias: $alias) { location { id } } }`;

const INPUT_TYPE: Partial<Record<FieldKind, RenderedField['inputType']>> = { email: 'email', integer: 'number', checkbox: 'checkbox' };

/**
 * The form of a page, or null. Only pages of EXPONENTIAL_FORM_CLASSES ask the site (one small query for the node,
 * one for the definition); every other page costs nothing.
 */
export async function formForPage(env: FormsEnv, classIdentifier: string, path: string): Promise<RenderedForm | null> {
  const classes = list(env.EXPONENTIAL_FORM_CLASSES);
  if (!(classes.length ? classes : ['feedback_form']).includes(classIdentifier)) return null;
  const secret = secretOf(env);
  if (!secret || !env.APP_URL || !env.EXPONENTIAL_URL) return null;
  const alias = path.split('/').filter(Boolean).map((s) => decodeURIComponent(s)).join('/');
  const client = createClient({
    url: env.EXPONENTIAL_URL,
    ...(env.EXPONENTIAL_SITEACCESS ? { siteaccess: env.EXPONENTIAL_SITEACCESS } : {}),
    auth: env.EXPONENTIAL_READ_KEY ? apiKey(env.EXPONENTIAL_READ_KEY) : anonymous(),
  });
  let nodeId: number | undefined;
  try {
    nodeId = (await client.execute(NODE_QUERY, { alias })).data.node?.location?.id;
  } catch {
    return null;
  }
  if (!nodeId) return null;
  const loaded = await definitionAt(env, nodeId);
  if (loaded.status !== 'ok') return null;
  return {
    action: FORM_ACTION,
    name: loaded.name,
    nodeId,
    contentId: loaded.contentId,
    token: formToken(secret, nodeId, loaded.contentId),
    returnTo: safeReturnPath(path),
    honeypot: HONEYPOT_FIELD,
    fields: loaded.form.fields.map((f) => ({
      identifier: f.identifier,
      label: f.name,
      kind: f.kind,
      required: f.required,
      inputType: INPUT_TYPE[f.kind] ?? 'text',
      options: f.options.map((o) => ({ value: String(o.id), label: o.name })),
    })),
  };
}

const MESSAGES: Record<string, string> = {
  REQUIRED: 'Please fill this in.',
  INVALID_EMAIL: 'Please enter a valid e-mail address.',
  NOT_INTEGER: 'Please enter a whole number.',
  OUT_OF_RANGE: 'The number is out of range.',
  TOO_LONG: 'The text is too long.',
  UNKNOWN_OPTION: 'Please choose one of the options.',
};

/** The status of the page's last submission (?exp_form=...&exp_fields=...), or null. Shows codes, never a value. */
export function formStatus(search: URLSearchParams): FormStatus | null {
  const state = search.get('exp_form');
  if (state === 'sent') return { state, message: 'Thank you, your message was sent.', fields: [] };
  if (state === 'limited') return { state, message: 'Too many messages from you: please try again later.', fields: [] };
  if (state === 'error') return { state, message: 'The message could not be sent: please try again later.', fields: [] };
  if (state !== 'invalid') return null;
  const fields = list(search.get('exp_fields') ?? '')
    .map((pair) => /^([a-z0-9_]{1,64}):([A-Z_]{1,32})$/.exec(pair))
    .filter((m): m is RegExpExecArray => m !== null)
    .map((m) => ({ identifier: m[1] ?? '', code: m[2] ?? '', message: MESSAGES[m[2] ?? ''] ?? 'Please check this field.' }));
  return { state, message: 'Please check the fields marked below.', fields };
}

// the per-visitor limits and the idempotency keys of this process
const hits = new Map<string, number[]>();
const answered = new Map<string, { at: number; location: string }>();

function limited(env: FormsEnv, key: string, now: number): boolean {
  const limit = Math.max(1, Number(env.FORMS_RATE_LIMIT) || 5);
  const windowMs = Math.max(1, Number(env.FORMS_RATE_WINDOW) || 600) * 1000;
  if (hits.size > 10_000) for (const [k, t] of hits) if (t.every((x) => now - x >= windowMs)) hits.delete(k);
  const times = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  if (times.length >= limit) {
    hits.set(key, times);
    return true;
  }
  times.push(now);
  hits.set(key, times);
  return false;
}

function plain(status: number, text: string, headers: Record<string, string> = {}): Response {
  return new Response(`${text}\n`, { status, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', ...headers } });
}

function back(returnTo: string, query: string): Response {
  return new Response(null, { status: 303, headers: { Location: `${returnTo}?${query}#exp-form`, 'Cache-Control': 'no-store' } });
}

async function readBody(request: Request): Promise<Uint8Array | 'too_large'> {
  const declared = Number(request.headers.get('content-length') ?? '0');
  if (declared > FORM_BODY_LIMIT) return 'too_large';
  if (!request.body) return new Uint8Array();
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > FORM_BODY_LIMIT) {
      await reader.cancel();
      return 'too_large';
    }
    chunks.push(value);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const c of chunks) {
    out.set(c, at);
    at += c.byteLength;
  }
  return out;
}

/**
 * The route /api/exp-form: `address` is the visitor's address as the framework knows it (for the limits only).
 */
export async function handleFormPost(env: FormsEnv, request: Request, address: string): Promise<Response> {
  if (request.method !== 'POST') return plain(405, 'Method not allowed', { Allow: 'POST' });
  const secret = secretOf(env);
  if (!secret || !env.APP_URL || !env.EXPONENTIAL_URL) return plain(503, 'The forms are not configured');
  if (request.headers.get('origin') !== new URL(env.APP_URL).origin) return plain(403, 'Forbidden');
  const type = (request.headers.get('content-type') ?? '').toLowerCase();
  if (!type.startsWith('application/x-www-form-urlencoded') && !type.startsWith('multipart/form-data')) return plain(415, 'Unsupported media type');
  const body = await readBody(request);
  if (body === 'too_large') return plain(413, 'Payload too large');
  let posted: FormData;
  try {
    posted = await new Response(body, { headers: { 'Content-Type': request.headers.get('content-type') ?? '' } }).formData();
  } catch {
    return plain(400, 'Bad request');
  }
  const token = readFormToken(secret, String(posted.get('exp_token') ?? ''));
  if (!token) return plain(403, 'Forbidden');
  const returnTo = safeReturnPath(String(posted.get('exp_return') ?? '/'));
  const loaded = await definitionAt(env, token.nodeId);
  if (loaded.status === 'not_api_submittable') return plain(409, 'This form cannot be sent here: please use the site');
  if (loaded.status !== 'ok' || loaded.contentId !== token.contentId) return plain(404, 'Not found');
  const { values, honeypot } = parseFormData(loaded.form, posted);
  const now = Date.now();
  if (limited(env, `${address}|${token.nodeId}`, now)) return back(returnTo, 'exp_form=limited');
  // a bot that filled the honeypot is answered as a person is; nothing is sent
  if (honeypot !== '') return back(returnTo, 'exp_form=sent');
  const errors = Object.values(validateForm(loaded.form, values));
  if (errors.length > 0) return back(returnTo, `exp_form=invalid&exp_fields=${encodeURIComponent(errors.map((e) => `${e.field}:${e.code}`).join(','))}`);
  const key = createHash('sha256').update(JSON.stringify([address, token.nodeId, values])).digest('hex');
  for (const [k, v] of answered) if (now - v.at > IDEMPOTENCY_MS) answered.delete(k);
  const earlier = answered.get(key);
  if (earlier) return back(returnTo, earlier.location);
  const answer = await submitContractForm(api(env), token.nodeId, loaded.form, values);
  let query: string;
  if (answer.ok) query = 'exp_form=sent';
  else if (answer.code === 'invalid' && answer.fieldErrors.length > 0) query = `exp_form=invalid&exp_fields=${encodeURIComponent(answer.fieldErrors.map((e) => `${e.field}:${e.code}`).join(','))}`;
  else if (answer.code === 'rate_limited') query = 'exp_form=limited';
  else if (answer.code === 'not_api_submittable') return plain(409, 'This form cannot be sent here: please use the site');
  else query = 'exp_form=error';
  if (answer.ok) answered.set(key, { at: now, location: query });
  return back(returnTo, query);
}

