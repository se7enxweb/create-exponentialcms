# --sdk-source npm|github

Where the `@exponentialcms/*` packages of the new app come from.

- `npm` (default): `^1.0.0` from the npm registry, once the packages are published.
- `github`: pinned commits, `github:se7enxweb/exponentialcms-<name>#<full sha>`, one pushed commit of version 1.0.0
  per package. The package manager clones and builds each one during the install (slower than npm, the same code).
  Use it until the packages are on npm; CI uses it.

The commits are listed in `src/sdk.ts` (`SDK_COMMITS`) and move only with a release of create-exponentialcms.
A `file:` path is never written.

To switch an app to npm later, replace each `github:...` spec by `^1.0.0` and install again.
