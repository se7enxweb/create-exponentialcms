#!/usr/bin/env bash
# End-to-end test of create-exponentialcms: scaffolds apps with the built command into .e2e/ (ignored by git),
# installs them with --sdk-source github, runs their typecheck (tsc / vue-tsc) and `vite build`, and renders each
# app's own entry in a DOM against a site, checking the HTML.
#
#   scripts/e2e.sh            against @exponentialcms/mock (its example site, started here on 127.0.0.1)
#   scripts/e2e.sh --live     against EXPONENTIAL_LIVE_URL (anonymous reads, or EXPONENTIAL_LIVE_KEY for codegen);
#                             skipped when EXPONENTIAL_LIVE_URL is empty
#
# Environment:
#   E2E_APPS                apps to make (default: react vue react-full vue-full; --live: react vue)
#                           react, vue: the golden path; *-full: --codegen --webhooks --ai-tools
#   EXPONENTIAL_MOCK_SPEC   where @exponentialcms/mock comes from (default: its pinned commit on GitHub)
#   E2E_WORK                the work directory (default .e2e)
#   E2E_REUSE=1             keep installed apps of an earlier run: only the template files are written again
set -euo pipefail

root=$(cd "$(dirname "$0")/.." && pwd)
work="${E2E_WORK:-$root/.e2e}"
mode=mock
[ "${1:-}" = --live ] && mode=live
mock_commit=ca3819ab871a361806fa9d48948e7c668fdd9a9b
client_commit=$(grep -o "client: '[0-9a-f]*'" "$root/src/sdk.ts" | grep -o '[0-9a-f]\{40\}')
mock_spec="${EXPONENTIAL_MOCK_SPEC:-github:se7enxweb/exponentialcms-mock#$mock_commit}"
siteaccess=site

if [ "$mode" = live ]; then
  if [ -z "${EXPONENTIAL_LIVE_URL:-}" ]; then
    echo "SKIP: EXPONENTIAL_LIVE_URL is empty"
    exit 0
  fi
  apps="${E2E_APPS:-react vue}"
  siteaccess="${EXPONENTIAL_LIVE_SITEACCESS:-}"
else
  apps="${E2E_APPS:-react vue react-full vue-full}"
fi

step() { printf '\n== %s\n' "$*"; }
fail() { printf 'FAIL: %s\n' "$*" >&2; exit 1; }

mkdir -p "$work"
step "build the command"
(cd "$root" && npm run build >/dev/null)

step "harness: happy-dom$([ "$mode" = mock ] && echo ", @exponentialcms/mock from $mock_spec")"
harness="$work/harness"
mkdir -p "$harness"
if [ "$mode" = mock ]; then
  extra=", \"@exponentialcms/mock\": \"$mock_spec\", \"@exponentialcms/client\": \"github:se7enxweb/exponentialcms-client#$client_commit\""
else
  extra=""
fi
cat > "$harness/package.json" <<EOF
{ "name": "e2e-harness", "private": true, "type": "module",
  "dependencies": { "@happy-dom/global-registrator": "^21.0.4"$extra } }
EOF
/bin/cp -f "$root/scripts/e2e/mock-server.mjs" "$root/scripts/e2e/render-check.mjs" "$harness/"
if [ ! -d "$harness/node_modules/@happy-dom" ] || { [ "$mode" = mock ] && [ ! -d "$harness/node_modules/@exponentialcms/mock" ]; }; then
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
  framework=${app%-full}
  dir="$work/$app"
  flags=(--framework "$framework" --url "$url" --sdk-source github --package-manager npm --yes)
  [ -n "$siteaccess" ] && flags+=(--siteaccess "$siteaccess")
  case "$app" in
    *-full) flags+=(--codegen --key-env E2E_CODEGEN_KEY --webhooks --ai-tools) ;;
  esac
  if [ "${E2E_REUSE:-}" = 1 ] && [ -d "$dir/node_modules" ]; then
    step "$app: template files again (reusing the install)"
    fresh="$work/$app.fresh.$$"
    node "$root/dist/cli.js" "$fresh" "${flags[@]}" --no-install >/dev/null
    (cd "$fresh" && find . -type f ! -name '.env.local' -print0 | while IFS= read -r -d '' f; do mkdir -p "$dir/$(dirname "$f")"; /bin/cp -f "$f" "$dir/$f"; done)
    if [[ "$app" == *-full ]]; then (cd "$dir" && EXPONENTIAL_API_KEY="$E2E_CODEGEN_KEY" npm run codegen >/dev/null) || true; fi
  else
    step "$app: scaffold and install (${flags[*]})"
    [ -e "$dir" ] && fail "$dir exists: remove it or run with E2E_REUSE=1"
    node "$root/dist/cli.js" "$dir" "${flags[@]}" --install || fail "$app: the wizard failed"
  fi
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
