# create-exponentialcms

[![CI](https://github.com/se7enxweb/create-exponentialcms/actions/workflows/ci.yml/badge.svg)](https://github.com/se7enxweb/create-exponentialcms/actions/workflows/ci.yml) [![Live integration](https://github.com/se7enxweb/create-exponentialcms/actions/workflows/live.yml/badge.svg)](https://github.com/se7enxweb/create-exponentialcms/actions/workflows/live.yml) [![License: MIT OR LGPL-2.1-or-later OR GPL-2.0-or-later](https://img.shields.io/badge/license-MIT%20OR%20LGPL--2.1--or--later%20OR%20GPL--2.0--or--later-blue)](LICENSING.md)

Start a front end on the [Exponential CMS](https://github.com/se7enxweb/exponential) in five minutes: a React or Vue
app on Vite and TypeScript that renders a typed query in about ten lines, full-stack starters for **Next.js, Nuxt,
SvelteKit and Astro** (server rendering, cache tags, a webhook route, draft previews, the generated types of your
site), and one command that runs Exponential 6 with Velocity in a container for them to read.

## Install

Nothing to install: `npm create` fetches the newest version each time.

```sh
npm create exponentialcms@latest my-site
```

`pnpm create exponentialcms`, `yarn create exponentialcms` and `bun create exponentialcms` work the same way, and
the app then uses that package manager. You need Node 20.19 or later (22.12+ recommended); the local Exponential
container needs Docker (or Podman).

> Not on npm yet: until the first npm release, run `npx github:se7enxweb/create-exponentialcms` instead of
> `npm create exponentialcms@latest --` and add `--sdk-source github`, which takes the @exponentialcms packages from
> pinned GitHub commits.

## Quick start: a 5-minute Hello World

```sh
# 1. Exponential 6 with Velocity on http://localhost:8080, the GraphQL API switched on
npm create exponentialcms@latest -- server

# 2. A React app that reads it (or --framework vue)
npm create exponentialcms@latest -- my-site --framework react --url http://localhost:8080 --siteaccess site --yes

# 3. Run it
cd my-site
npm install
npm run dev
```

Open **http://localhost:5173**. You see the name of the site's front page as a heading and the names of the content
below it as a list (on a fresh container: the front page and its folders). Change the query in `src/App.tsx`
(`src/App.vue`) and the page reloads.

The first start of the container installs the site and takes a minute or two; the command waits and prints the lines for `.env.local`. The administration is on
http://localhost:8080/admin, user `admin`; the generated password is in the container:
`docker exec exponential-dev cat var/log/initial-admin-password` (the command never prints it).

This is the whole app, `src/App.tsx`:

```tsx
import { gql } from '@exponentialcms/client';
import { useQuery } from '@exponentialcms/react';

type Item = { id: number; name: string };
const Home = gql<{ node: (Item & { children: { nodes: Item[] } }) | null }, { alias: string }>`
  query Home($alias: String) { node(urlAlias: $alias) { id name children { nodes { id name } } } }`;

export default function App() {
  const { data, loading, error } = useQuery(Home, { alias: '' });
  if (loading && !data) return <p>Loading</p>;
  if (error || !data?.node) return <p>Could not load the page: {error?.message ?? 'not found'}</p>;
  return (
    <main>
      <h1>{data.node.name}</h1>
      <ul>{data.node.children.nodes.map((child) => <li key={child.id}>{child.name}</li>)}</ul>
    </main>
  );
}
```

The Vue variant, the client and the container without Node: [docs/hello-world-snippet.md](docs/hello-world-snippet.md).
More detail, React and Vue side by side, and troubleshooting: [docs/getting-started.md](docs/getting-started.md).

## Full-stack starters

`--framework next|nuxt|sveltekit|astro` writes a complete server-rendered site, pre-wired with:

- **the generated types** of the site's content classes (`npm run codegen`, run once by the wizard when a key is
  given), used by the page query and the pages;
- **pages**: the front page and a catch-all page by URL alias (name, rich text, an image alias, the children as
  links), 404 for an unknown alias;
- **caching by cache tag** and `/api/revalidate`, the webhook route that checks the HMAC signature over the raw
  body and drops exactly the pages a content change concerns;
- **draft previews**: `/api/preview?token=...&to=/path` sets an HttpOnly cookie and redirects on the site only;
  the draft pages are sent `private, no-store`; `/api/preview/exit` leaves.

```sh
EXPONENTIAL_API_KEY=expk_... npm create exponentialcms@latest -- my-site --framework next --url http://localhost:8080 --siteaccess site --key-env EXPONENTIAL_API_KEY --install --yes
```

| Starter | Framework | Cache | Guide |
|---|---|---|---|
| `next` | Next.js 16 App Router | `'use cache'` + `cacheTag()`, `revalidateTag()` | [docs/frameworks/next.md](docs/frameworks/next.md) |
| `nuxt` | Nuxt 4 | Nitro cache storage + tag index | [docs/frameworks/nuxt.md](docs/frameworks/nuxt.md) |
| `sveltekit` | SvelteKit 3, Svelte 5 | `Cache-Tag` from the handle hooks | [docs/frameworks/sveltekit.md](docs/frameworks/sveltekit.md) |
| `astro` | Astro 7 | `Cache-Tag`; a content loader collection at build | [docs/frameworks/astro.md](docs/frameworks/astro.md) |

## Options and configuration

Run it without options to be asked; every question is also a flag, so CI runs it without a terminal.

| Option | What it does | Docs |
|---|---|---|
| `[dir]`, `--dir DIR` | the new app's directory; must be new or empty | [target](docs/options/target.md) |
| `--framework react\|vue\|next\|nuxt\|sveltekit\|astro` | the template: `react-vite`, `vue-vite`, or a full-stack starter (default react) | [framework](docs/options/framework.md) |
| `--url URL`, `--siteaccess NAME` | the site, written to `.env.local` (default http://localhost:8080, the host's siteaccess) | [site](docs/options/site.md) |
| `--codegen`, `--no-codegen` | TypeScript types of the site's content classes; the App uses them (on by default for the starters) | [codegen](docs/options/codegen.md) |
| `--key-env NAME`, `--key-file PATH` | where the signed-in key for `--codegen` is (never the key on the command line) | [codegen](docs/options/codegen.md) |
| `--webhooks` | react, vue: `server/revalidate.ts`, a webhook receiver that purges a CDN by cache tag (the starters always have `/api/revalidate`) | [webhooks](docs/options/webhooks.md) |
| `--ai-tools` | `ai/tools.ts`: the read tools of `@exponentialcms/ai-tools` for AI agents | [ai-tools](docs/options/ai-tools.md) |
| `--layouts` | next, nuxt, sveltekit, astro: Exponential Layouts (a page's zones and blocks) and live edit for signed-in editors: drafts without a reload, a Publish button, the editor sign-in through the site's web form | [layouts](docs/options/layouts.md) ([de](docs/de/options/layouts.md)) |
| `--auth` | next, nuxt, sveltekit, astro: sign-in for everyone through the site's web form, an `/account` page, social sign-in through the site, links to the site's registration, password reset, two-step sign-in and passkey pages, an optional external OpenID Connect provider | [auth](docs/options/auth.md) ([de](docs/de/options/auth.md)) |
| `--forms` | next, nuxt, sveltekit, astro: the forms of the site's pages (`feedback_form`) from the API contract, posted to the app's `/api/exp-form` (CSRF token, Origin check, size limit, per-visitor limit, honeypot); only the fields the site shows, never a hidden one | [forms](docs/options/forms.md) ([de](docs/de/options/forms.md)) |
| `--realtime` | next, nuxt, sveltekit, astro: the live events of the signed-in user on `/live`, the site's event stream proxied by the app's `/api/exp-live` with the user's token added on the server (never in the browser), unbuffered; one user never sees another's events | [realtime](docs/options/realtime.md) ([de](docs/de/options/realtime.md)) |
| `--commerce` | next, nuxt, sveltekit, astro: the list price and an "Add to basket" form on product pages, a private `/basket` whose token stays on the server (an HttpOnly, Secure, SameSite cookie holds only an id), checkout 303 to the payment provider's hosted page (no card data in the app); a signed-in customer's own prices from the site, never from a request (the feature set `commerce` of Exponential 6.0.15 or later; B2B is not in Exponential yet) | [commerce](docs/options/commerce.md) ([de](docs/de/options/commerce.md)) |
| `--package-manager npm\|pnpm\|yarn\|bun` | the install and the commands shown (default: the one that started it) | [package manager](docs/options/package-manager.md) |
| `--sdk-source npm\|github` | the @exponentialcms packages from npm (default) or pinned GitHub commits | [sdk source](docs/options/sdk-source.md) |
| `--install`, `--no-install` | install the dependencies (asked; no with `--yes`) | [target](docs/options/target.md) |
| `--yes`, `-y` | take the defaults, ask nothing | |
| `server [...]` | Exponential 6 in a container: `--engine velocity\|apache`, `--port`, `--key-public`, `--admin-key`, `--dry-run` ... | [server](docs/options/server.md) |

The generated app is configured by its `.env.local` (written from `--url`, `--siteaccess` and the options above;
`.env.example` lists every variable with a comment), so the same app moves between sites without a new scaffold.

### Errors and exit codes

| Exit code | Meaning | What was written |
|---|---|---|
| 0 | done | the app |
| 1 | a step after writing failed: the install or codegen; the message names the command to run again | the app, without that step |
| 2 | a wrong command line (`UsageError`), or a target that cannot be written: not empty, a symbolic link, a file outside it (`TargetError`) | nothing |

`server` exits 2 on a wrong option and 1 when the container engine is missing or not running, a container step
fails, or the GraphQL API does not answer after one restart; the message says which and what to look at. A key
it could not make is only a warning. It never prints the administrator password, and a key it makes is shown once.

## API reference

The command is the interface; its reference is the option table above and the pages in [docs/options/](docs/options).
The same steps are exported as a library for tools and tests (`renderProject`, `runCreate`, `parseCreateArgs`,
`STARTERS` ...): [docs/api-reference.md](docs/api-reference.md), generated from the TSDoc comments of `src/` and
checked in CI.

## What you get

The single-page apps (the starters' layouts are in their guides):

```text
my-site/
  .env.example  .env.local  .gitignore  README.md  index.html  package.json
  tsconfig.json  tsconfig.node.json  vite.config.ts
  src/exponential.ts      the client, from VITE_EXPONENTIAL_URL / _SITEACCESS / _PUBLIC_KEY
  src/main.tsx            ExponentialProvider (Vue: src/main.ts with createExponential)
  src/App.tsx             the typed query (Vue: src/App.vue with useExponentialQuery)
  src/content-types.ts    --codegen: the generated content types
  server/revalidate.ts    --webhooks
  ai/tools.ts             --ai-tools
```

Scripts: `dev`, `build`, `preview`, `typecheck` (`tsc` or `vue-tsc`), and `codegen`, `revalidate`, `ai` with the
options.

## Compatibility

| | Supported | Tested in CI |
|---|---|---|
| Node.js (the command) | 20, 22, 24 | 20, 22, 24 |
| Node.js (the apps; Vite 8) | 20.19+, 22.12+, 24; 22.18+ with `--webhooks` or `--ai-tools` | 22 (end to end) |
| Node.js (the starters) | Next.js 22+, SvelteKit 22.17+, Nuxt 22.22.3+, Astro 22.23.4+ | 24 and 22 (22.23 for Nuxt, SvelteKit, Astro; end to end) |
| Next.js, Nuxt, SvelteKit, Astro | 16 (App Router), 4, 3 (Svelte 5), 7 | the same |
| Vite | 8 (the templates); the code runs on Vite 6 and 7 too | 8 |
| React | 19 (`@exponentialcms/react` supports 18+) | 19 |
| Vue | 3.5 (`@exponentialcms/vue` supports 3.4+) | 3.5 |
| TypeScript | 5.9 (the SPAs), 6.0 (the starters) | 5.9, 6.0 |
| Exponential | 6.0.15 and later (GraphQL API; public read keys: 6.0.15) | the mock daily, a live site daily |
| Package managers | npm, pnpm, yarn, bun | npm |

## Security

- **Keys never go on the command line.** `--key-env NAME` names the environment variable, `--key-file PATH` a file;
  the key is handed to `exponential-codegen` in its environment only and written nowhere. `--key` is refused.
- **The starters keep every key on the server.** All their Exponential variables are read on the server
  (`server-only`, `$app/env/private`, `astro:env/server`, Nitro's `server/`); none has a public prefix, and the
  tests check that no browser code reads one. The webhook secret never leaves the server; previews need a token
  checked by the site, the cookie is HttpOnly, redirects stay on the site and drafts are never cached.
- **Only public read keys in the browser.** Everything that starts with `VITE_` is compiled into the bundle. The app
  reads `VITE_EXPONENTIAL_PUBLIC_KEY` only, and the docs say why: a public read key (of a dedicated reader user) reads, only in
  its siteaccesses, with its own rate limit. Personal, editor and admin keys stay on servers.
- **Safe writes.** The target must be new or empty (a lone `.git` is fine) and not a symbolic link; every file is
  created exclusively (never over a file, never through a link), and no file lands outside the target.
- **Values as variables.** The query sends the URL alias as a GraphQL variable, never pasted into the document.
- **The container** listens on 127.0.0.1 only, uses a generated administrator password it never prints, and allows
  only the Vite development server as a browser origin. It is for development: do not expose it.
- **Webhooks** are checked over the raw body (signature and timestamp) before a purge; the receiver listens on
  127.0.0.1 behind your proxy.

## Development

```sh
npm ci
npm run lint && npm run typecheck && npm test && npm run build
npm run e2e          # scaffolds, installs (--sdk-source github), typechecks, builds and checks every template
```

`npm run e2e` makes the React and Vue apps (rendered in a DOM) and the four starters: each is built and its
production server is started against `@exponentialcms/mock` and checked over HTTP (the front page, a content page,
a 404, a signed and a badly signed webhook and the change it purges, the preview cookie, redirects and the draft).
`E2E_APPS=nuxt npm run e2e` runs one; the starters need Node.js 24 (or 22.23+). The files of the starters live in
`templates/`; after a change run `node scripts/embed-templates.mjs` (the tests fail while `src/generated/starter-files.ts` is
out of date).

`npm run e2e` needs network access to GitHub; `EXPONENTIAL_MOCK_SPEC` overrides where `@exponentialcms/mock` comes
from. `npm run e2e:live` does the same against `EXPONENTIAL_LIVE_URL` (anonymous reads; `EXPONENTIAL_LIVE_KEY` for
codegen).

## Related packages

The apps use these packages; each has its own README and API reference:

- [@exponentialcms/client](https://github.com/se7enxweb/exponentialcms-client#readme): the GraphQL client every app uses
- [@exponentialcms/react](https://github.com/se7enxweb/exponentialcms-react#readme), [@exponentialcms/vue](https://github.com/se7enxweb/exponentialcms-vue#readme): the single-page apps
- [@exponentialcms/next](https://github.com/se7enxweb/exponentialcms-next#readme), [@exponentialcms/nuxt](https://github.com/se7enxweb/exponentialcms-nuxt#readme), [@exponentialcms/sveltekit](https://github.com/se7enxweb/exponentialcms-sveltekit#readme), [@exponentialcms/astro](https://github.com/se7enxweb/exponentialcms-astro#readme): the starters
- [@exponentialcms/codegen](https://github.com/se7enxweb/exponentialcms-codegen#readme): `npm run codegen`
- [@exponentialcms/ai-tools](https://github.com/se7enxweb/exponentialcms-ai-tools#readme), [@exponentialcms/layouts](https://github.com/se7enxweb/exponentialcms-layouts#readme), [@exponentialcms/auth](https://github.com/se7enxweb/exponentialcms-auth#readme), [@exponentialcms/forms](https://github.com/se7enxweb/exponentialcms-forms#readme), [@exponentialcms/realtime](https://github.com/se7enxweb/exponentialcms-realtime#readme), [@exponentialcms/commerce](https://github.com/se7enxweb/exponentialcms-commerce#readme): the options
- [@exponentialcms/mock](https://github.com/se7enxweb/exponentialcms-mock#readme): the site the end-to-end tests run against

## Documentation

- This package: [docs/getting-started.md](docs/getting-started.md), [docs/options/](docs/options), [docs/frameworks/](docs/frameworks)
- Exponential itself, its GraphQL API and API keys: [github.com/se7enxweb/exponential](https://github.com/se7enxweb/exponential)
  and [exponential.earth](https://exponential.earth)
- Contributing: [CONTRIBUTING.md](CONTRIBUTING.md); changes: [CHANGELOG.md](CHANGELOG.md)

## License

Available under the MIT License, the GNU Lesser General Public License v2.1 or later, or the GNU General Public
License v2.0 or later, at your choice: `MIT OR LGPL-2.1-or-later OR GPL-2.0-or-later`.

Copyright (c) 2026 7x (se7enx.com); Copyright (C) Exponential Foundation and 7x. See [LICENSING.md](LICENSING.md)
and the license texts [LICENSE-MIT](LICENSE-MIT), [LICENSE-LGPL-2.1-or-later](LICENSE-LGPL-2.1-or-later) and
[LICENSE-GPL-2.0-or-later](LICENSE-GPL-2.0-or-later).
