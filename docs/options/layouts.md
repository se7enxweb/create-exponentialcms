# --layouts

*Deutsch: [de/options/layouts.md](../de/options/layouts.md)*

For the full-stack starters (`next`, `nuxt`, `sveltekit`, `astro`). Adds Exponential Layouts, the page builder of
Exponential: a page that a layout rule gives a layout shows its zones and blocks, and a signed-in editor edits it live.
Adds `@exponentialcms/layouts`, `@exponentialcms/auth`, `@exponentialcms/write` and `@exponentialcms/query`.

```sh
npx github:se7enxweb/create-exponentialcms my-site --sdk-source github --framework next --layouts --url http://localhost:8080 --yes
```

## Rendering

The page query reads the page's layout with `fetchLayout()` and draws it below the content, block by block, with the
component registered for the block's definition (or `definition:viewType`). The starters register `title`, `text`,
`list` and `single` (a manual collection, each item linked) and `two_columns` (a container with `left` and `right`).
A block without a component shows nothing on a public page; add one for every block definition of your site. Blocks
of a linked zone (a shared header or footer) come from the shared layout. Every value is written as text: a block's
HTML parameter is never set as HTML.

The cached page carries `exp-layout-<id>` of the layout and of every layout its linked zones come from, besides the
content's tags, so `/api/revalidate` purges it when a layout changes. A site whose API has no layouts shows its pages
without one.

## Live edit

`/exp-edit/<path>` shows the layout of `/<path>` with the `<exp-live-edit>` overlay, for signed-in editors only (anyone
else goes to the sign-in first). Click a text of a block's item (an article's title) and type: a moment later it is
saved as a **draft** of that content, and the page updates **without a reload**. Nothing is public until the editor
presses **Publish**; Discard drops the drafts of the session. Before publishing, the session checks that nobody
published the content in between. The edit page is `private, no-store`.

What waits for the kernel's layout editing API: editing block parameters and view types, drafts of the layout itself
and their publishing, and a server-side preview of a layout draft. Until then the edit page shows the published layout
and edits the text fields of its items (that works on Exponential 6.0.15 today).

## The editor sign-in

Editors sign in through the site's own web form (authorization code with PKCE): login, **two-step sign-in**, passkeys
and social login are the site's, never the app's, and no password or one-time code passes through the app. The app
is a back end for front end (`@exponentialcms/auth/server`): the tokens stay in an encrypted HttpOnly cookie on the
server, and the routes are `/auth/login?returnTo=/exp-edit`, `/auth/callback`, `POST /auth/logout`, `/auth/refresh`
and `/auth/session`.

1. Register the app in Exponential (Setup, oAuth admin) as a confidential client with `APP_URL/auth/callback` as its
   end point.
2. Set the variables in `.env.local` (Nuxt: `.env`):

| Variable | What it is |
|---|---|
| `APP_URL` | the app's address as the browser sees it (https; http only on localhost) |
| `EXPONENTIAL_OAUTH_CLIENT_ID`, `EXPONENTIAL_OAUTH_CLIENT_SECRET` | the registered application |
| `AUTH_SECRET` | the key of the session cookie: at least 32 random characters (`openssl rand -base64 48`) |

Until all four are set, `/auth/*` and `/exp-edit` answer 503; the published pages work without them. Astro also
reads `APP_URL` at build time (its trusted host, `security.allowedDomains`): set it before `npm run build`.

## Security

- **No key or token in the browser.** The edit page writes through `/api/exp-edit`, a proxy of the app that adds the
  editor's token on the server. It takes requests of the app's own pages only: the `Origin` must be `APP_URL`'s and
  the header `X-Exp-Edit` must be there (a form or script of another site cannot send it), the body must be a JSON
  GraphQL request of at most 256 KiB, and subscriptions are refused. The site checks the editor's own rights for
  every write; the proxy adds none.
- **Drafts before Publish.** An edit never publishes by itself.
- **Private edit pages.** `/exp-edit` is never cached by the app or a shared cache, and the public pages carry no edit
  attributes.
- `/exp-edit` and `/auth` are reserved paths of the app: content at those URL aliases is not reachable.

The end-to-end test runs the whole way against `@exponentialcms/mock`: the layout rendered, `/exp-edit` refused
without a session, the sign-in through the mock's login form, a draft written through the proxy (not public), Publish
(public), and the refusals of the proxy. The live job against the public demo checks the rendering and the refusals;
the editor's way there waits for the kernel's layout editing API on its main branch.
