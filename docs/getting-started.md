# Getting started

The golden path of the Exponential TypeScript SDK in detail: Exponential 6 in a container, a React or Vue app on
Vite, and a typed query on the page. Every command here is meant to be copied as it is.

> Status: 1.0.0, not published yet; use `--sdk-source github` until the packages are on npm.

## What you need

- **Node.js 20.19 or later** (22.12+ recommended; Vite 8 needs one of these). `node --version` shows it.
- **Docker** (Docker Desktop, or the Docker engine on Linux) or **Podman**, for the local site. You can also point
  the app at a site you already run; then skip step 1.
- A browser.

## Step 1: Exponential 6 in a container

```sh
npx github:se7enxweb/create-exponentialcms server
```

What it does, in order:

1. `docker run` of `ghcr.io/se7enxweb/exponential:edge-velocity` (Exponential 6 served by Velocity) as
   `exponential-dev`, on `127.0.0.1:8080`, with a SQLite database and the data on three named volumes.
2. Waits until the container reports healthy. The first start installs the site: a minute or two.
3. `php bin/php/console exp:graphql:enable --siteaccess=site --origin=http://localhost:5173 --apply` inside it: the
   GraphQL API answers in the public siteaccess `site`, and the Vite development server may call it from a browser.
4. Checks that the API answers (and restarts the container once if Velocity still has the old settings).
5. Prints the lines for `.env.local`.

```text
Exponential 6 runs on http://localhost:8080 (administration: http://localhost:8080/admin, user admin).
The administrator's password: docker exec exponential-dev cat var/log/initial-admin-password

VITE_EXPONENTIAL_URL=http://localhost:8080
VITE_EXPONENTIAL_SITEACCESS=site
```

Useful options: `--engine apache` (Apache with PHP-FPM instead of Velocity), `--port 8081`, `--key-public` (a public
read key for the browser), `--admin-key` (a read key for `--codegen`), `--dry-run` (print the commands only). All of
them: [options/server.md](options/server.md).

## Step 2: the app

React:

```sh
npx github:se7enxweb/create-exponentialcms my-site --sdk-source github --framework react --url http://localhost:8080 --siteaccess site --yes
```

Vue:

```sh
npx github:se7enxweb/create-exponentialcms my-site --sdk-source github --framework vue --url http://localhost:8080 --siteaccess site --yes
```

After the npm release: `npm create exponentialcms@latest my-site -- --framework react --url http://localhost:8080 --siteaccess site --yes`
(no `--sdk-source github`). Without `--yes` it asks for what is missing.
It writes the files and `.env.local` with the site's address; with `--install` it also installs.

## Step 3: run it

```sh
cd my-site
npm install
npm run dev
```

Open http://localhost:5173. A heading with the front page's name, a list of the content below it.

## The code, side by side

| | React | Vue |
|---|---|---|
| The client | `src/exponential.ts` (the same file) | `src/exponential.ts` |
| Given to the app | `<ExponentialProvider client={client}>` in `src/main.tsx` | `app.use(createExponential(client))` in `src/main.ts` |
| The query | `useQuery(Home, { alias: '' })` in `src/App.tsx` | `useExponentialQuery(Home, { alias: '' })` in `src/App.vue` |
| Its state | `data`, `loading`, `error`, `refetch()` | refs `data`, `pending`, `error`, `refresh()` |
| Types | `gql<Data, Variables>` | `gql<Data, Variables>` |

The query is a typed document: `gql<{ node: ... | null }, { alias: string }>` types both the answer and the variables,
so `data.node.children.nodes[0].name` is checked by the compiler and `useQuery(Home, { alias: 1 })` is an error. The
alias travels as a GraphQL variable: never paste values into the query text.

To show another page, change the alias (`{ alias: 'about' }`); to show more fields, add them to the query and to the
type. With `--codegen` the types come from the site itself ([options/codegen.md](options/codegen.md)).

Rich text and images: `<RichText>` and `<ExpImage>` of `@exponentialcms/react`, `<ExpRichText>` and `<ExpImage>` of
`@exponentialcms/vue`, both already installed (see their READMEs).

## Keys

Anonymous reads are enough for public content. A front end that wants its own rate limit uses a **public read key**:

```sh
npx github:se7enxweb/create-exponentialcms server --key-public     # prints VITE_EXPONENTIAL_PUBLIC_KEY=expk_... where the image can
```

The key belongs to a dedicated reader user (content/read, apikey/create, scope graphql:read), never to the anonymous
users. Where the image has no `exp:graphql:public-key` yet, the command warns and prints the manual steps; see the
[API keys guide](https://github.com/se7enxweb/exponential/blob/main/doc/eng-us/guides/api-keys.md). Put that line into `.env.local`. Only a public read key may go into a `VITE_` variable: the build copies it into the
JavaScript every visitor downloads. A key of a signed-in user (for `--codegen`, `ai/tools.ts` or a server) belongs in
the environment of a server or your shell, never in the app.

## Troubleshooting

| You see | Why | Do |
|---|---|---|
| `VITE_EXPONENTIAL_URL is not set` | no `.env.local` | copy `.env.example` to `.env.local`, fill it in, restart `npm run dev` |
| `Could not load the page: Failed to fetch` | the browser may not call the site (CORS), or the site is down | `exp:graphql:enable --siteaccess=site --origin=http://localhost:5173 --apply` on the site; `curl http://localhost:8080/api/graphql` |
| `Could not load the page: ... DISABLED` | the GraphQL API is off for that siteaccess | `exp:graphql:enable --siteaccess=site --apply`; with Velocity also `docker restart exponential-dev` |
| `401 invalid_token` | the key is unknown, revoked, or limited to another siteaccess | check `VITE_EXPONENTIAL_SITEACCESS` against the key's siteaccess; make a new key |
| `not found` | no node has the URL alias `''` in that siteaccess | check the siteaccess; try `{ alias: 'about' }` |
| The container stays `starting` | the first install is still running | `docker logs -f exponential-dev` |
| `unhealthy` | the install failed | `docker logs --tail 80 exponential-dev`; start over: `docker rm -f exponential-dev` and `docker volume rm exponential-dev-var exponential-dev-override exponential-dev-siteaccess` |
| `port is already allocated` | another program has 8080 | `npx github:se7enxweb/create-exponentialcms server --port 8081`, and that address in `.env.local` |
| `is not empty` | the wizard never writes into a directory with files | choose a new directory |
| `npm install` fails on `@exponentialcms/...` | the packages are not on npm yet | scaffold again with `--sdk-source github` |
| `codegen` fails with `INTROSPECTION_DISABLED` or 401 | a public key or no key | a key of a signed-in user: `--admin-key` of the server command |

## Next

- [hello-world-snippet.md](hello-world-snippet.md): the same in one page to copy
- [options/](options/): every option
- [@exponentialcms/client](https://github.com/se7enxweb/exponentialcms-client): requests, errors, cache tags, previews
