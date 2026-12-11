# --sdk-source npm|github

Where the `@exponentialcms/*` packages of the new app come from.

- `npm` (default): `^1.0.2` from the npm registry.
- `github`: pinned commits, `github:se7enxweb/exponentialcms-<name>#<full sha>`, one pushed commit of version 1.0.0
  per package. The package manager clones and builds each one during the install (slower than npm, the same code).
  For testing an unreleased commit; CI uses it next to the npm run.

The commits are listed in `src/sdk.ts` (`SDK_COMMITS`) and move only with a release of create-exponentialcms.
A `file:` path is never written.

To switch an app to npm later, replace each `github:...` spec by `^1.0.2` and install again.
