// What a form view renders (--forms): the form of a page as the server prepared it, and the status of a submission
// from the query of the page it came back to. No import and no secret: this module runs in the browser too.

/** The kinds of field a form view knows (those of @exponentialcms/forms). */
export type RenderedFieldKind = 'text' | 'textarea' | 'email' | 'integer' | 'checkbox' | 'select';

/** A field as a form view renders it. */
export interface RenderedField {
  identifier: string;
  label: string;
  kind: RenderedFieldKind;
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
  /** The name of the honeypot input (left empty by people; the wrapper is hidden). */
  honeypot: string;
}

/** The status of a submission, from the query of the page it came back to. */
export interface FormStatus {
  state: 'sent' | 'invalid' | 'limited' | 'error';
  message: string;
  fields: { identifier: string; code: string; message: string }[];
}

const MESSAGES: Record<string, string> = {
  REQUIRED: 'Please fill this in.',
  INVALID_EMAIL: 'Please enter a valid e-mail address.',
  NOT_INTEGER: 'Please enter a whole number.',
  OUT_OF_RANGE: 'The number is out of range.',
  TOO_LONG: 'The text is too long.',
  UNKNOWN_OPTION: 'Please choose one of the options.',
  UNKNOWN_FIELD: 'This field cannot be sent any more: please reload the page.',
};

/**
 * The status of the page's last submission (?exp_form=...&exp_fields=<field>:<CODE>,...), or null. It shows codes and
 * fixed messages, never a value.
 */
export function formStatus(search: { get(name: string): string | null }): FormStatus | null {
  const state = search.get('exp_form');
  if (state === 'sent') return { state, message: 'Thank you, your message was sent.', fields: [] };
  if (state === 'limited') return { state, message: 'Too many messages from you: please try again later.', fields: [] };
  if (state === 'error') return { state, message: 'The message could not be sent: please try again later.', fields: [] };
  if (state !== 'invalid') return null;
  const fields = (search.get('exp_fields') ?? '')
    .split(',')
    .map((pair) => /^([a-z0-9_]{1,64}):([A-Z_]{1,32})$/.exec(pair.trim()))
    .filter((m): m is RegExpExecArray => m !== null)
    .map((m) => ({ identifier: m[1] ?? '', code: m[2] ?? '', message: MESSAGES[m[2] ?? ''] ?? 'Please check this field.' }));
  return { state, message: 'Please check the fields marked below.', fields };
}
