# --forms

*Deutsch: [de/options/forms.md](../de/options/forms.md)*

For the full-stack starters (`next`, `nuxt`, `sveltekit`, `astro`). Renders the forms of the site's pages (the stock
`feedback_form`, or the classes you name) from the site's API contract and sends them through a route of the app.
Adds `@exponentialcms/forms`, and `@exponentialcms/api` becomes a runtime dependency. Works alone or with `--layouts`
and `--auth`; it needs no sign-in.

```sh
npx github:se7enxweb/create-exponentialcms my-site --sdk-source github --framework next --forms --url http://localhost:8080 --yes
```

The site needs the feature set `forms` of the API contract (`[ApiOperationSettings] EnabledSetList[]=forms`;
se7enxweb/exponential#419). Without it the site answers the definition with 404 and no form is shown.

## What a page shows

A page of a form class asks the site for its form (`formsDefinition`) and renders exactly the fields of the answer:

- **Never a hidden field.** The site leaves out every field graphql.ini hides (`HiddenFieldList[]`,
  `HiddenDatatypeList[]`): the recipient address of a feedback form never reaches the page. `EXPONENTIAL_HIDDEN_FIELDS`
  hides more in the app (`<class>/<attribute>` or `*/<attribute>`).
- **Fail closed.** A form the site marks as not `apiSubmittable` (a required field is hidden), a required field the
  app hides or cannot send, a form that does not take anonymous submissions, or any error of the site: no form.
- Every other page costs nothing: only pages of `EXPONENTIAL_FORM_CLASSES` (default `feedback_form`) ask the site.

The form carries a CSRF token (an HMAC of `FORMS_SECRET` over the form's node and content id; no visitor and no
expiry in it, so the page stays cacheable for everyone) and a honeypot field in a hidden block.

| Starter | The form | The status after a post |
|---|---|---|
| Next.js | `ExpForm`, an async server component in `src/exponential/view.tsx`, cached with the page | `form-status.tsx`, a client component (`useSearchParams`) |
| Nuxt | `app/components/ExpForm.vue`, from `/api/exp-form-definition` | in the same component (`useRoute().query`) |
| SvelteKit | loaded by both variants of `+page.server.ts`, rendered by `src/lib/ExpForm.svelte` | `page.url` of `$app/state` |
| Astro | awaited in `src/components/ContentView.astro` | `Astro.url` |

## The form route

The browser posts to `/api/exp-form` of the app, never to the site. The route (`handleFormPost` in the server
directory's `forms.ts`) answers, in this order:

| Answer | When |
|---|---|
| 405 | another method than POST |
| 503 | `APP_URL` or `FORMS_SECRET` is missing |
| 403 | an Origin other than `APP_URL`'s (SvelteKit and Astro refuse a cross-site form post before the route runs) |
| 415 | not a form post (`application/x-www-form-urlencoded`, `multipart/form-data`) |
| 413 | a body over 64 KiB |
| 403 | no CSRF token, a wrong one, or one of another form |
| 404 | no form at the token's node any more |
| 409 | the form is not `apiSubmittable` any more |
| 303 | back to the page with `?exp_form=sent`, `invalid&exp_fields=<field>:<CODE>,...`, `limited` or `error` |

Then the values are checked (`validateForm` of `@exponentialcms/forms`: required, e-mail, number, length, option),
and **only the fields of the definition** are sent with `formsSubmit`: a value posted for any other field (a
`recipient` a visitor adds) is never forwarded. The site is asked anonymously, as its own form is: never with a key.
The site refuses a value for any field its definition does not offer with 422 `unknown_field`; a field the
site hid after the page was read comes back as `exp_fields=<field>:UNKNOWN_FIELD` ("please reload the page"). The
status in the page's address carries codes, never a value.

- A filled honeypot is answered `sent`, and nothing is sent.
- The same visitor sending the same values to the same form within ten minutes is answered as the first time; the
  site gets them once.
- Each visitor may send `FORMS_RATE_LIMIT` forms per form in `FORMS_RATE_WINDOW` seconds; then `limited`.
- The limits live in the memory of one server process: an app on several instances needs a shared store.
- The visitor's address: Next.js takes the first `X-Forwarded-For` entry (a route has no socket address), so run it
  behind a proxy that sets the header; Nuxt the socket's (`getRequestIP`); SvelteKit `getClientAddress()`
  (adapter-node: `ADDRESS_HEADER`, `XFF_DEPTH` behind a proxy); Astro `clientAddress`.

## Settings

| Variable | What it is |
|---|---|
| `APP_URL` | the app's address as the browser sees it: the only Origin a form post is taken from; Astro reads it at build time too (`security.allowedDomains`) |
| `FORMS_SECRET` | the key of the CSRF tokens: at least 32 random characters (`openssl rand -base64 48`); with `--layouts` or `--auth`, `AUTH_SECRET` is used when it is empty |
| `EXPONENTIAL_FORM_CLASSES` | the classes whose pages show a form, comma-separated (default `feedback_form`) |
| `EXPONENTIAL_HIDDEN_FIELDS` | fields never shown, besides the site's own list |
| `FORMS_RATE_LIMIT`, `FORMS_RATE_WINDOW` | the per-visitor limit (default 5 per 600 seconds) |

## What waits for the kernel

The feature set `forms` (se7enxweb/exponential#419): `formsDefinition` with `apiSubmittable`, `formsSubmit` with its
refusals (409 `not_api_submittable` and `already_submitted`, 422 `invalid` and `unknown_field`; the fixed contract is
@exponentialcms/api dab502b). Until it is on the site's main branch no form is shown. The
starter never sends a hidden field either way: it sends the definition's fields only.

The end-to-end test runs against `@exponentialcms/mock` with the option `forms` (a recipient the site hides) and two
feedback forms: the form of `/contact` (the definition's fields, never the recipient, the token, the hidden honeypot),
no form on other pages, the refusals (405, cross-site and missing Origin 403, no, wrong and another form's token 403,
over 64 KiB 413, JSON 415, an unknown form 404, and 409 after the site hides a required field, whose page then shows
no form), a submission stored, the same values twice stored once, an invalid e-mail answered
`exp_fields=email:INVALID_EMAIL` with nothing stored, a filled honeypot answered `sent` with nothing stored, a posted
`recipient` never forwarded to the site, and the per-visitor limit. The live job checks that other pages show no form
and that the route refuses a post without a token; the rest waits for #419 on the demo site.
