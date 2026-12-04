// Pages render on the server from /api/page (server/api/page.get.ts), which keeps answers in Nitro's cache storage
// with a tag index; /api/revalidate drops exactly the entries of the tags a content change names.
export default defineNuxtConfig({
  compatibilityDate: '2026-12-01',
  devtools: { enabled: false },
  typescript: {
    strict: true,
    tsConfig: { compilerOptions: { noUncheckedIndexedAccess: true } },
  },
});
