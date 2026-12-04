# Changelog

## 1.0.0 (not released yet)

- Added: the wizard `create-exponentialcms` (`npm create exponentialcms@latest`): readline prompts, and a flag for
  every prompt (`--framework`, `--url`, `--siteaccess`, `--codegen`, `--key-env`, `--key-file`, `--webhooks`,
  `--ai-tools`, `--dir`, `--package-manager`, `--sdk-source`, `--install`, `--yes`).
- Added: the templates `react-vite` and `vue-vite` (TypeScript, Vite 8, React 19 / Vue 3.5): a typed query of the
  front page and its children in about ten lines, `.env.example`, and a README with the 5-minute Hello World.
- Added: `--codegen` (content types from the site, the App switched to them), `--webhooks` (`server/revalidate.ts`,
  a CDN purge by cache tag) and `--ai-tools` (`ai/tools.ts`, the read tools for agents).
- Added: `--sdk-source github`, the SDK packages pinned to their pushed GitHub commits until they are on npm.
- Added: `create-exponentialcms server`: Exponential 6 with Velocity (or Apache) in a container, the GraphQL API
  switched on for the Vite origin, and the lines for `.env.local`; the keys are optional steps whose failure is a
  warning (a public read key through the kernel's `exp:graphql:public-key` where the image has it), re-runs list
  the keys made before, and an existing container is used with its own port and image.
- Added: safe writes (a new or empty target, no symbolic links, exclusive creates), keys never on the command line.
- Added: the end-to-end test `npm run e2e` (scaffold, install from GitHub, typecheck, `vite build`, render against
  `@exponentialcms/mock`) and the daily live render test.
