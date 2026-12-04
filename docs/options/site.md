# --url and --siteaccess

```sh
npx github:se7enxweb/create-exponentialcms my-site --sdk-source github --url https://www.example.com --siteaccess site
```

- `--url`: the site's address, `http://` or `https://`, without a user name, password, query or fragment
  (default `http://localhost:8080`, the container of `create-exponentialcms server`).
- `--siteaccess`: the siteaccess the API answers in (header `X-Siteaccess`); empty: the one of the host.

Both are written to `.env.local` (not committed) as `VITE_EXPONENTIAL_URL` and `VITE_EXPONENTIAL_SITEACCESS`, and
`src/exponential.ts` reads them. Change them there and restart `npm run dev`. For a deployed build, set them in the
build environment.

The site must allow the app's origin for browser calls (CORS):
`php bin/php/console exp:graphql:enable --siteaccess=site --origin=https://app.example.com --apply`.

## Keys in the browser

`VITE_EXPONENTIAL_PUBLIC_KEY` is the only key variable the app reads, and only a **public read key** may be set there:
anything starting with `VITE_` is compiled into the bundle every visitor downloads. A public read key has the scope
`graphql:read` only, works only in the siteaccesses it names, belongs to a user who may only read, and has its own
rate limit. Its owner is a dedicated reader user whose role grants content/read and apikey/create, never the
anonymous users ([API keys guide](https://github.com/se7enxweb/exponential/blob/main/doc/eng-us/guides/api-keys.md); `create-exponentialcms server --key-public` makes one where the image has
`exp:graphql:public-key`). Empty: anonymous reads.
