# --package-manager npm|pnpm|yarn|bun

Decides the install command (`--install`) and the commands the wizard and the app's README show:

| | install | run a script |
|---|---|---|
| npm | `npm install` | `npm run dev` |
| pnpm | `pnpm install` | `pnpm dev` |
| yarn | `yarn install` | `yarn dev` |
| bun | `bun install` | `bun run dev` |

Default: the package manager that started the wizard (`npm create`, `pnpm create`, `yarn create`, `bun create`, read
from `npm_config_user_agent`), else npm. The `github:` specs of `--sdk-source github` work with all four.
