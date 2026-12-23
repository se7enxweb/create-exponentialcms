#!/usr/bin/env bash
# End-to-end test of create-exponentialcms: scaffolds apps with the built command into .e2e/ (ignored by git),
# installs them (--sdk-source github, or E2E_SDK_SOURCE=npm) and runs their typecheck and build. The single-page apps (react, vue) render
# their own entry in a DOM against a site; the full-stack starters (next, nuxt, sveltekit, astro) start their
# production server against a site and are checked over HTTP: pages, 404, the webhook route, previews
# (scripts/e2e/server-check.mjs).
#
#   scripts/e2e.sh            against @exponentialcms/mock (its example site, started here on 127.0.0.1)
#   scripts/e2e.sh --live     against EXPONENTIAL_LIVE_URL (anonymous reads, or EXPONENTIAL_LIVE_KEY for codegen);
#                             skipped when EXPONENTIAL_LIVE_URL is empty
#
# Environment:
#   E2E_APPS                apps to make (default: react vue react-full vue-full next-full nuxt sveltekit astro;
#                           --live: react vue next nuxt sveltekit astro)
#                           react, vue: the golden path; react-full, vue-full: --codegen --webhooks --ai-tools;
#                           next, nuxt, sveltekit, astro: the starter with codegen run against the site;
#                           next-full ...: the same with --ai-tools; next-layouts ...: with --layouts (the layout
#                           rendered, and against the mock the editor's sign-in, a draft and Publish); next-auth ...:
#                           with --auth (the account page, social sign-in through the site, sign-in and sign-out);
#                           next-forms ...: with --forms (the form of a feedback_form page, the refusals of the form
#                           route, submissions, the honeypot, the per-visitor limit; never a hidden field);
#                           next-realtime ...: with --realtime (the live events of two signed-in users through
#                           /api/exp-live: unbuffered, refused without a session, one user's events never another's);
#                           next-commerce ...: with --commerce (prices, an anonymous basket whose token stays on the
#                           server, checkout 303 to the hosted payment page, two customers with their own discount
#                           prices of the API contract (B2B is not in Exponential yet), the refusals of the basket and checkout
#                           routes).
#                           Nuxt and Astro need Node 22.23 or 24.
#   EXPONENTIAL_MOCK_SPEC   where @exponentialcms/mock comes from (default: its pinned commit on GitHub, or ^1.0.3
#                           from npm with E2E_SDK_SOURCE=npm; the client of the harness follows E2E_SDK_SOURCE too)
#   EXPONENTIAL_API_SPEC    where the apps take @exponentialcms/api (its reference OpenAPI document) from for
#                           codegen:api (default: the pinned commit; CI also runs github:se7enxweb/exponentialcms-api#main
#                           so every feature set added there is generated and type-checked)
#   E2E_SDK_SOURCE          github (default: the pinned commits) or npm: the packages from the registry npm is set to
#                           (npm_config_registry), e.g. a local Verdaccio holding the release packs
#   E2E_WORK                the work directory (default .e2e)
#   E2E_REUSE=1             keep installed apps of an earlier run: only the template files are written again
set -euo pipefail

root=$(cd "$(dirname "$0")/.." && pwd)
work="${E2E_WORK:-$root/.e2e}"
mode=mock
[ "${1:-}" = --live ] && mode=live
mock_commit=b2669f589f560380ca9d157d375551df61121177
client_commit=$(grep -o "client: '[0-9a-f]*'" "$root/src/sdk.ts" | grep -o '[0-9a-f]\{40\}')
siteaccess=site
# where the apps take the @exponentialcms packages from: pinned GitHub commits, or npm (the registry npm is set to)
sdk_source="${E2E_SDK_SOURCE:-github}"
case "$sdk_source" in github|npm) ;; *) echo "FAIL: E2E_SDK_SOURCE must be github or npm" >&2; exit 2 ;; esac
# the harness takes the mock and the client from the same source as the apps
if [ "$sdk_source" = npm ]; then
  mock_spec="${EXPONENTIAL_MOCK_SPEC:-^1.0.3}"
  client_spec="^1.0.0"
else
  mock_spec="${EXPONENTIAL_MOCK_SPEC:-github:se7enxweb/exponentialcms-mock#$mock_commit}"
  client_spec="github:se7enxweb/exponentialcms-client#$client_commit"
fi

if [ "$mode" = live ]; then
  if [ -z "${EXPONENTIAL_LIVE_URL:-}" ]; then
    echo "SKIP: EXPONENTIAL_LIVE_URL is empty"
    exit 0
  fi
  apps="${E2E_APPS:-react vue next nuxt sveltekit astro}"
  siteaccess="${EXPONENTIAL_LIVE_SITEACCESS:-}"
else
  apps="${E2E_APPS:-react vue react-full vue-full next-full nuxt sveltekit astro}"
fi

step() { printf '\n== %s\n' "$*"; }
fail() { printf 'FAIL: %s\n' "$*" >&2; exit 1; }

# The typed API client of an app (npm run codegen:api, no key needed): written from the site's /api/openapi.json or,
# when the site serves none (the mock, a release without the contract), the reference document of
# @exponentialcms/api; then the README's use of it is written next to it, for the typecheck that follows.
api_client() {
  local app=$1 dir=$2 client_dir=$3 module=$4
  if [ -n "${EXPONENTIAL_API_SPEC:-}" ]; then
    step "$app: @exponentialcms/api from $EXPONENTIAL_API_SPEC"
    (cd "$dir" && npm install --no-save --no-audit --no-fund --loglevel=error "$EXPONENTIAL_API_SPEC") || fail "$app: @exponentialcms/api from $EXPONENTIAL_API_SPEC"
  fi
  step "$app: codegen:api"
  (cd "$dir" && EXPONENTIAL_URL="$url" npm run codegen:api) || fail "$app: codegen:api"
  grep -q "Generated by @exponentialcms/codegen" "$dir/$client_dir/$module.ts" || fail "$app: no client in $client_dir/$module.ts"
  cat > "$dir/$client_dir/api-usage-check.ts" <<EOF
// Written by the end-to-end test of create-exponentialcms: the use of the typed API client its README shows.
import { createContentApi, SCHEMA_HASH } from './$module';

export async function apiUsageCheck(baseUrl: string): Promise<string> {
  const api = createContentApi({ baseUrl });
  const version = await api.getVersion();
  return \`\${version.schemaHash} \${SCHEMA_HASH}\`;
}
EOF
}

mkdir -p "$work"
step "build the command"
(cd "$root" && npm run build >/dev/null)

step "harness: happy-dom, @exponentialcms/mock from $mock_spec"
harness="$work/harness"
mkdir -p "$harness"
# the mock serves the site of a mock run and signs the webhooks of every run (a live one too)
extra=", \"@exponentialcms/mock\": \"$mock_spec\", \"@exponentialcms/client\": \"$client_spec\""
cat > "$harness/package.json" <<EOF
{ "name": "e2e-harness", "private": true, "type": "module",
  "dependencies": { "@happy-dom/global-registrator": "^21.0.4"$extra } }
EOF
/bin/cp -f "$root/scripts/e2e/mock-server.mjs" "$root/scripts/e2e/render-check.mjs" "$root/scripts/e2e/server-check.mjs" "$root/scripts/e2e/layouts-check.mjs" "$root/scripts/e2e/auth-check.mjs" "$root/scripts/e2e/forms-check.mjs" "$root/scripts/e2e/realtime-check.mjs" "$root/scripts/e2e/commerce-check.mjs" "$harness/"
if [ ! -d "$harness/node_modules/@happy-dom" ] || [ ! -d "$harness/node_modules/@exponentialcms/mock" ]; then
  (cd "$harness" && npm install --no-audit --no-fund --loglevel=error) || fail "the harness could not be installed"
fi

mock_pid=""
cleanup() { [ -n "$mock_pid" ] && kill "$mock_pid" 2>/dev/null || true; }
trap cleanup EXIT

if [ "$mode" = mock ]; then
  step "mock site"
  url_file="$harness/mock-url"
  : > "$url_file"
  (cd "$harness" && exec node mock-server.mjs "$url_file") &
  mock_pid=$!
  for _ in $(seq 1 100); do [ -s "$url_file" ] && break; sleep 0.1; done
  [ -s "$url_file" ] || fail "the mock site did not start"
  url=$(head -1 "$url_file")
  export E2E_CODEGEN_KEY=expk_e2e_codegen
  export E2E_PUBLIC_KEY=expk_e2e_public
  expect=(--expect Home --expect News --expect About)
else
  url="$EXPONENTIAL_LIVE_URL"
  export E2E_CODEGEN_KEY="${EXPONENTIAL_LIVE_KEY:-}"
  export E2E_PUBLIC_KEY=""
  expect=()
fi

results=()
for app in $apps; do
  # react-full, next-layouts, next-auth, next-layouts-auth: the framework, then the options
  framework=${app%%-*}
  dir="$work/$app"
  full_stack=no
  case "$framework" in next|nuxt|sveltekit|astro) full_stack=yes ;; react|vue) ;; *) fail "unknown app $app" ;; esac
  flags=(--framework "$framework" --url "$url" --sdk-source "$sdk_source" --package-manager npm --yes)
  [ -n "$siteaccess" ] && flags+=(--siteaccess "$siteaccess")
  if [ "$full_stack" = yes ]; then
    # codegen runs against the site when there is a key (the mock's; a live run's EXPONENTIAL_LIVE_KEY)
    if [ -n "$E2E_CODEGEN_KEY" ]; then flags+=(--codegen --key-env E2E_CODEGEN_KEY); else flags+=(--no-codegen); fi
    case "$app" in *-full) flags+=(--ai-tools) ;; esac
    case "$app" in *-layouts|*-layouts-*) flags+=(--layouts) ;; esac
    case "$app" in *-auth|*-auth-*) flags+=(--auth) ;; esac
    case "$app" in *-forms) flags+=(--forms) ;; esac
    case "$app" in *-realtime) flags+=(--realtime) ;; esac
    case "$app" in *-commerce) flags+=(--commerce) ;; esac
  else
    case "$app" in
      *-full) flags+=(--codegen --key-env E2E_CODEGEN_KEY --webhooks --ai-tools) ;;
    esac
  fi
  if [ "${E2E_REUSE:-}" = 1 ] && [ -d "$dir/node_modules" ]; then
    step "$app: template files again (reusing the install)"
    fresh="$work/$app.fresh.$$"
    node "$root/dist/cli.js" "$fresh" "${flags[@]}" --no-install >/dev/null
    (cd "$fresh" && find . -type f ! -name '.env.local' -print0 | while IFS= read -r -d '' f; do mkdir -p "$dir/$(dirname "$f")"; /bin/cp -f "$f" "$dir/$f"; done)
    if [[ "$app" == *-full ]] || { [ "$full_stack" = yes ] && [ -n "$E2E_CODEGEN_KEY" ]; }; then (cd "$dir" && EXPONENTIAL_API_KEY="$E2E_CODEGEN_KEY" npm run codegen >/dev/null) || true; fi
  else
    step "$app: scaffold and install (${flags[*]})"
    [ -e "$dir" ] && fail "$dir exists: remove it or run with E2E_REUSE=1"
    node "$root/dist/cli.js" "$dir" "${flags[@]}" --install || fail "$app: the wizard failed"
  fi
  if [ "$full_stack" = yes ]; then
    if [ -n "$E2E_CODEGEN_KEY" ]; then
      case "$framework" in nuxt) types=shared/exponential/types.ts ;; sveltekit) types=src/lib/exponential/types.ts ;; *) types=src/exponential/types.ts ;; esac
      grep -q "Generated by @exponentialcms/codegen" "$dir/$types" || fail "$app: the types were not generated into $types"
    fi
    case "$framework" in nuxt) content_dir=server/exponential ;; sveltekit) content_dir=src/lib/exponential ;; *) content_dir=src/exponential ;; esac
    api_client "$app" "$dir" "$content_dir" api
    step "$app: typecheck"
    (cd "$dir" && npm run typecheck) || fail "$app: typecheck"
    # the port of the production server is chosen now: APP_URL is part of the build (Astro's allowedDomains)
    port=$((4300 + RANDOM % 500))
    step "$app: build (APP_URL http://127.0.0.1:$port)"
    (cd "$dir" && APP_URL="http://127.0.0.1:$port" EXPONENTIAL_URL="$url" EXPONENTIAL_SITEACCESS="$siteaccess" NEXT_TELEMETRY_DISABLED=1 ASTRO_TELEMETRY_DISABLED=1 NUXT_TELEMETRY_DISABLED=1 npm run build) || fail "$app: build"
    step "$app: production server"
    check=(node server-check.mjs "$dir" --framework "$framework" --port "$port")
    [ "$mode" = live ] && check+=(--live "$url" --siteaccess "$siteaccess")
    case "$app" in *-layouts|*-layouts-*) check+=(--layouts) ;; esac
    case "$app" in *-auth|*-auth-*) check+=(--auth) ;; esac
    case "$app" in *-forms) check+=(--forms) ;; esac
    case "$app" in *-realtime) check+=(--realtime) ;; esac
    case "$app" in *-commerce) check+=(--commerce) ;; esac
    (cd "$harness" && "${check[@]}") || fail "$app: server"
    results+=("$app")
    continue
  fi
  case "$app" in *-full) api_client "$app" "$dir" src exponential-api ;; esac
  step "$app: typecheck"
  (cd "$dir" && npm run typecheck) || fail "$app: typecheck"
  step "$app: vite build"
  (cd "$dir" && npm run build) || fail "$app: vite build"
  step "$app: render"
  render=(node render-check.mjs "$dir" --url "$url" "${expect[@]}")
  [ -n "$siteaccess" ] && render+=(--siteaccess "$siteaccess")
  [ "$mode" = mock ] && [ "$framework" = vue ] && render+=(--public-key-env E2E_PUBLIC_KEY)
  (cd "$harness" && "${render[@]}") || fail "$app: render"
  results+=("$app")
done

printf '\nPASS: %s (%s)\n' "${results[*]}" "$mode"
