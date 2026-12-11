/**
 * The SDK packages a new app depends on, and where they come from: the npm registry (the default) or pinned commits
 * on GitHub (`--sdk-source github`, for testing unreleased code; CI uses it).
 */

/** Where the @exponentialcms packages of a new app come from. */
export type SdkSource = 'npm' | 'github';

/** The @exponentialcms packages a template can use. */
export type SdkPackage =
  | 'client'
  | 'react'
  | 'vue'
  | 'richtext'
  | 'query'
  | 'node'
  | 'ai-tools'
  | 'codegen'
  | 'datatypes'
  | 'next'
  | 'nuxt'
  | 'sveltekit'
  | 'astro'
  | 'api'
  | 'layouts'
  | 'auth'
  | 'write'
  | 'forms'
  | 'realtime'
  | 'commerce';

/**
 * The pinned commits of `--sdk-source github`: each is a pushed commit of version 1.0.0 on the main branch of
 * github.com/se7enxweb/exponentialcms-<name>. One exception: `codegen` is the commit @exponentialcms/api pins (its
 * OpenAPI generator, --openapi, is on the branch feature-sets of exponentialcms-codegen until that is merged); it
 * contains everything of the earlier main commit.
 *
 * @example
 * ```ts
 * SDK_COMMITS.client; // '52f5c380db4fa626d5d1f5c5e5f1d897bdd04459'
 * ```
 */
export const SDK_COMMITS: Readonly<Record<SdkPackage, string>> = {
  client: '52f5c380db4fa626d5d1f5c5e5f1d897bdd04459',
  react: '8ab2fa48a4c88f51d0162192db0e26635605a355',
  vue: '1b9454825b63c4c560b868d4436257a3902dc675',
  richtext: 'cfedf3f5220234b7c2fc74589d36d5ad11839131',
  query: '314875af37e711c5534298ac2bdf4ec7089c0bf5',
  node: '2ba40a108b05238fd264d1e89c1c0cae102a7256',
  'ai-tools': '381877af0353e32af7d555aa3fa635f1a3d7061e',
  codegen: '574095be330302442a982642c575ac8805f1a7b5',
  datatypes: '67e50bb28d67122d09b5ba8ef6498d3e69afd5f1',
  next: 'a4818340d4a6745e1effbda5cbbd147669cf87c3',
  nuxt: 'c15474833668de70ea5eb0d68283cc22886e6dc8',
  sveltekit: 'a592e4393a26ed75d98f56053000ab23067b3faf',
  astro: '60e186190ed60a660866cf0448b0d93a335294a1',
  api: '28ab35b92977098e7f0eec575036298550fbc996',
  layouts: '58718e607dd3f32847662eabf599f9e2dba6717c',
  auth: '3e34d1df0551f4b2e4dce892f606f18e80f718d8',
  write: '787a72c77c6c7a9b7e4d83ef50b55deb6be734a1',
  forms: '113c19b89322f37b370a6ac0a93cfe1fbef1f71f',
  realtime: 'cca7cc6f31afaca842af0d1dc88c94dd2b5f2a62',
  commerce: '7ad55556f5a8e20fb730ada0a42ec9b55fd3684c',
};

/** The npm range of every @exponentialcms package (all are on the 1.x line; 1.0.2 is the first on npm). */
export const SDK_RANGE = '^1.0.2';

/**
 * The dependency spec of an SDK package for a package.json.
 *
 * @example
 * ```ts
 * sdkSpec('client', 'npm');    // '^1.0.2'
 * sdkSpec('client', 'github'); // 'github:se7enxweb/exponentialcms-client#52f5c380...'
 * ```
 */
export function sdkSpec(name: SdkPackage, source: SdkSource): string {
  return source === 'github' ? `github:se7enxweb/exponentialcms-${name}#${SDK_COMMITS[name]}` : SDK_RANGE;
}

/**
 * The versions of the other packages a template uses: Vite 8, React 19 and Vue 3.5 for the single-page apps;
 * Next.js 16, Nuxt 4, SvelteKit 3 (Svelte 5) and Astro 7 for the full-stack starters.
 */
export const TOOL_VERSIONS = {
  vite: '^8.4.1',
  '@vitejs/plugin-react': '^6.3.1',
  '@vitejs/plugin-vue': '^6.1.1',
  react: '^19.3.1',
  'react-dom': '^19.3.1',
  '@types/react': '^19.3.3',
  '@types/react-dom': '^19.3.0',
  vue: '^3.5.47',
  'vue-tsc': '^3.3.14',
  typescript: '~5.9.3',
  '@types/node': '^22.19.0',
  // the full-stack starters
  next: '^16.5.0',
  'server-only': '^0.0.1',
  nuxt: '^4.7.1',
  'vue-router': '^5.6.1',
  '@sveltejs/kit': '^3.5.0',
  '@sveltejs/adapter-node': '^6.0.6',
  '@sveltejs/vite-plugin-svelte': '^7.3.3',
  svelte: '^5.60.2',
  'svelte-check': '^4.7.9',
  astro: '^7.4.14',
  '@astrojs/node': '^11.1.15',
  '@astrojs/check': '^0.9.12',
} as const;

/** The TypeScript of the full-stack starters: SvelteKit 3 needs 6 (or 7.1), svelte-check and @astrojs/check take 5 or 6. */
export const FULL_STACK_TYPESCRIPT = '~6.0.3';
