/**
 * The SDK packages a new app depends on, and where they come from: the npm registry (the default, once they are
 * published) or pinned commits on GitHub (`--sdk-source github`, until then; CI uses it).
 */

/** Where the @exponentialcms packages of a new app come from. */
export type SdkSource = 'npm' | 'github';

/** The @exponentialcms packages a template can use. */
export type SdkPackage = 'client' | 'react' | 'vue' | 'richtext' | 'query' | 'node' | 'ai-tools' | 'codegen' | 'datatypes';

/**
 * The pinned commits of `--sdk-source github`: each is a pushed commit of version 1.0.0 on the main branch of
 * github.com/se7enxweb/exponentialcms-<name>.
 *
 * @example
 * ```ts
 * SDK_COMMITS.client; // '52f5c380db4fa626d5d1f5c5e5f1d897bdd04459'
 * ```
 */
export const SDK_COMMITS: Readonly<Record<SdkPackage, string>> = {
  client: '52f5c380db4fa626d5d1f5c5e5f1d897bdd04459',
  react: '7d445095879952fd6e0bc5ad9bde768e0a702e48',
  vue: '1b9454825b63c4c560b868d4436257a3902dc675',
  richtext: 'cfedf3f5220234b7c2fc74589d36d5ad11839131',
  query: '314875af37e711c5534298ac2bdf4ec7089c0bf5',
  node: '2ba40a108b05238fd264d1e89c1c0cae102a7256',
  'ai-tools': '381877af0353e32af7d555aa3fa635f1a3d7061e',
  codegen: '5517248d33756286287fcbbc401d4300f46280ba',
  datatypes: '67e50bb28d67122d09b5ba8ef6498d3e69afd5f1',
};

/** The npm range of every @exponentialcms package (all are on the 1.x line). */
export const SDK_RANGE = '^1.0.0';

/**
 * The dependency spec of an SDK package for a package.json.
 *
 * @example
 * ```ts
 * sdkSpec('client', 'npm');    // '^1.0.0'
 * sdkSpec('client', 'github'); // 'github:se7enxweb/exponentialcms-client#52f5c380...'
 * ```
 */
export function sdkSpec(name: SdkPackage, source: SdkSource): string {
  return source === 'github' ? `github:se7enxweb/exponentialcms-${name}#${SDK_COMMITS[name]}` : SDK_RANGE;
}

/** The versions of the other packages a template uses (Vite 8, React 19, Vue 3.5, TypeScript 5.9). */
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
} as const;
