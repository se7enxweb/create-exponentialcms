# --codegen, --key-env, --key-file

```sh
EXPONENTIAL_API_KEY=expk_... npm create exponentialcms@latest -- my-site --codegen --key-env EXPONENTIAL_API_KEY --install
npm create exponentialcms@latest -- my-site --codegen --key-file ~/.config/exponential/read-key --install
```

`--codegen` adds `@exponentialcms/codegen` and `@exponentialcms/datatypes`, a `codegen` script
(`exponential-codegen --url <url> --siteaccess <siteaccess> --out src/content-types.ts`), and switches the App to the
generated types: the query also asks for `classIdentifier`, and its type is `Pick<AnyContent, 'id' | 'name' |
'classIdentifier'>`, so `classIdentifier` is the union of your site's class identifiers.

After the install the wizard runs the generator against the site. It needs a key of a **signed-in user**:
`contentClasses` is not readable anonymously or with a public read key (`INTROSPECTION_DISABLED` / 401). Make one with
`npm create exponentialcms@latest -- server --admin-key`, in the administration (My account, API keys), or with
`exp:graphql:enable --siteaccess=site --key-for=<login> --apply`.

- The key is **never** a command-line argument (`--key` is refused): `--key-env NAME` names the variable that holds
  it, `--key-file PATH` a file whose first line it is. The wizard hands it to the generator in its environment only
  (`EXPONENTIAL_API_KEY`) and writes it nowhere.
- Without a key, or without `--install`, `src/content-types.ts` is a placeholder (`AnyContent` with `id`, `name`,
  `classIdentifier`) that compiles; run the generator later:

  ```sh
  EXPONENTIAL_API_KEY=expk_... npm run codegen
  ```

- Regenerate when the classes change. In CI, `exponential-codegen ... --check` fails when the file is stale.

## The full-stack starters

`next`, `nuxt`, `sveltekit` and `astro` always carry the codegen script, `@exponentialcms/codegen`,
`@exponentialcms/datatypes` and the types file: `src/exponential/types.ts` (Next.js, Astro),
`shared/exponential/types.ts` (Nuxt), `src/lib/exponential/types.ts` (SvelteKit). The page query's types (`Page`,
`ChildItem`) are built from it, so the pages are checked against your classes. `--codegen` is on by default for them:
with a key and `--install` the wizard runs the generator once. Without a key (or with `--no-codegen`) the file is a
placeholder with what the generator writes for a standard install (folder, article, image, user), and the app
compiles and runs with it.

## The typed API client: codegen:api

`--codegen` (and every full-stack starter) also adds `@exponentialcms/api` and a `codegen:api` script
(`node scripts/codegen-api.mjs`). It writes a typed client of every operation of the Exponential API contract (health,
search, media, taxonomy, SEO, the ezjscore server functions a site opts in to ...) with `exponential-codegen --openapi`,
and needs **no key**:

```sh
npm run codegen:api
npm run codegen:api -- --check     # CI: exit 1 when the file is out of date
```

| Where the client goes | |
|---|---|
| `src/exponential-api.ts` | react, vue |
| `src/exponential/api.ts` | Next.js, Astro |
| `server/exponential/api.ts` | Nuxt (server only) |
| `src/lib/exponential/api.ts` | SvelteKit |

| The OpenAPI document | When |
|---|---|
| the site's own `/api/openapi.json` | when the site serves it (the contract pull requests of Exponential, not yet on main) |
| the reference document of `@exponentialcms/api` | otherwise: **the default for now** |

The script tries `<EXPONENTIAL_URL>/api/openapi.json` (the URL given to the wizard when `EXPONENTIAL_URL` is not set)
for ten seconds and takes the reference document when the site answers anything but an OpenAPI 3 document. A site
answers only the feature sets it switched on (`rest.ini [ApiOperationSettings] EnabledSetList[]`); a call of another
set answers 404 or 403 (`ExponentialApiError`). The site's own document holds only those sets too, so a client
made from it has no `healthReady()` when the site did not switch on health; `getVersion()` is in every document.

`@exponentialcms/codegen` is pinned to the commit `@exponentialcms/api` itself pins, so the client of a new app is
made exactly as the package's own. CI generates the client from the head of `exponentialcms-api`'s main branch and
type-checks it in a React app and the Next.js starter, on every push and daily (workflow "API contract"), so a feature
set added there is covered the day it lands.
