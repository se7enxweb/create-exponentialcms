# --framework react|vue

| | `react` (template `react-vite`) | `vue` (template `vue-vite`) |
|---|---|---|
| Packages | `react`, `react-dom` 19, `@exponentialcms/react` | `vue` 3.5, `@exponentialcms/vue` |
| Entry | `src/main.tsx`: `<ExponentialProvider client={client}>` | `src/main.ts`: `app.use(createExponential(client))` |
| The query | `src/App.tsx`: `useQuery(Home, { alias: '' })` | `src/App.vue`: `useExponentialQuery(Home, { alias: '' })` |
| Typecheck | `tsc --noEmit` | `vue-tsc --noEmit` |
| Vite plugin | `@vitejs/plugin-react` | `@vitejs/plugin-vue` |

Both: TypeScript in strict mode (`noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`), Vite 8, the same
`src/exponential.ts` and `.env.local`. Default: `react`.

Both hooks run the query in the browser. For server rendering use the framework packages (`@exponentialcms/next`,
`@exponentialcms/nuxt`, `@exponentialcms/sveltekit` ...), which run it on the server.
