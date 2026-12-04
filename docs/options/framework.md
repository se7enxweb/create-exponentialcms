# --framework react|vue|next|nuxt|sveltekit|astro

Two single-page apps on Vite, and four full-stack starters that render on the server.

## The single-page apps

| | `react` (template `react-vite`) | `vue` (template `vue-vite`) |
|---|---|---|
| Packages | `react`, `react-dom` 19, `@exponentialcms/react` | `vue` 3.5, `@exponentialcms/vue` |
| Entry | `src/main.tsx`: `<ExponentialProvider client={client}>` | `src/main.ts`: `app.use(createExponential(client))` |
| The query | `src/App.tsx`: `useQuery(Home, { alias: '' })` | `src/App.vue`: `useExponentialQuery(Home, { alias: '' })` |
| Typecheck | `tsc --noEmit` | `vue-tsc --noEmit` |
| Vite plugin | `@vitejs/plugin-react` | `@vitejs/plugin-vue` |

Both: TypeScript in strict mode (`noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`), Vite 8, the same
`src/exponential.ts` and `.env.local`. Default: `react`. Both hooks run the query in the browser, so only a public
read key (or none) may be used.

## The full-stack starters

| | `next` | `nuxt` | `sveltekit` | `astro` |
|---|---|---|---|---|
| Framework | Next.js 16, App Router, Cache Components | Nuxt 4 (Nitro) | SvelteKit 3, Svelte 5, adapter-node | Astro 7, `@astrojs/node` |
| Adapter | `@exponentialcms/next` | `@exponentialcms/nuxt` | `@exponentialcms/sveltekit` | `@exponentialcms/astro` |
| Pages | `src/app/[[...path]]/page.tsx` | `app/pages/[...path].vue` | `src/routes/[...path]/` | `src/pages/[...path].astro` |
| Cache | `'use cache'` + `cacheTag()`, `revalidateTag()` | Nitro storage + tag index | `Cache-Tag` header for a CDN | `Cache-Tag` header; content loader at build |
| Webhook route | `/api/revalidate` | `/api/revalidate` | `/api/revalidate` | `/api/revalidate` |
| Preview | `/api/preview`, draft mode, `src/proxy.ts` | `/api/preview` | `/api/preview` | `/api/preview` |
| Generated types | `src/exponential/types.ts` | `shared/exponential/types.ts` | `src/lib/exponential/types.ts` | `src/exponential/types.ts` |
| Typecheck | `next typegen && tsc` | `nuxt typecheck` (vue-tsc) | `svelte-check` | `astro check` |
| Node.js | 20.9+ | 22.22.3+ or 24.15+ | 22.17+ | 22.23.4+ |

All four: TypeScript 6 in strict mode, every Exponential variable read on the server only, a home page and a
catch-all page by URL alias (name, rich text, image alias, the children as links, 404 for an unknown alias), the
webhook route that checks the HMAC signature over the raw body, draft previews with an HttpOnly cookie and pages
marked `private, no-store`, and the generated types of the site. `--codegen` is on by default for them: with a key
(`--key-env`, `--key-file`) and `--install` the scaffolder runs `npm run codegen` once; without a key the types file
is a placeholder with the classes of a standard install, and the app compiles and runs with it. The webhook route is
always there (`--no-webhooks` is refused).

One guide per starter: [Next.js](../frameworks/next.md), [Nuxt](../frameworks/nuxt.md),
[SvelteKit](../frameworks/sveltekit.md), [Astro](../frameworks/astro.md).
