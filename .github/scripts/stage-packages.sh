#!/usr/bin/env bash
# Stages every public workspace package whose version this push changed and that is not published on npm yet.
# Environment: NPM_VERSION, RUNNER_TEMP, GITHUB_STEP_SUMMARY, BEFORE_SHA (the commit before the push), NODE_AUTH_TOKEN
# (optional; without it npm authenticates through the trusted publisher with OIDC), and DRY_RUN=true to only report
set -euo pipefail

registry="https://registry.npmjs.org/"
destination="$RUNNER_TEMP/stage"
mkdir -p "$destination"

# setup-takumi-guard-npm points NPM_CONFIG_USERCONFIG at a file whose registry is the read-only proxy for installs.
# Staging uses a user config of its own, empty under OIDC, and every command passes --registry. npm reads environment
# keys case-insensitively, so both spellings are set
userconfig="$RUNNER_TEMP/stage.npmrc"
if [[ -n "${NODE_AUTH_TOKEN:-}" ]]; then
  # npm reads the token from the environment, so it is not written to disk
  # shellcheck disable=SC2016
  printf '//registry.npmjs.org/:_authToken=${NODE_AUTH_TOKEN}\n' > "$userconfig"
else
  : > "$userconfig"
fi
export NPM_CONFIG_USERCONFIG="$userconfig"
export npm_config_userconfig="$userconfig"

npm_cli() {
  npx --yes "npm@${NPM_VERSION}" "$@"
}

# A token is checked up front for a clear message. Under OIDC, npm exchanges the token inside stage publish, and
# whoami cannot use it
if [[ -n "${NODE_AUTH_TOKEN:-}" && "${DRY_RUN:-false}" != "true" ]] &&
  ! npm_cli whoami --registry "$registry" > /dev/null; then
  echo "npm did not accept NODE_AUTH_TOKEN for $registry. Check the NPM_STAGE_TOKEN secret." >&2
  exit 1
fi

# Prints "yes" or "no". A failure other than "not found" stops the script instead of being read as "no"
published() {
  local output
  if output="$(npm_cli view "$1@$2" version --registry "$registry" 2>&1)"; then
    [[ "$output" == "$2" ]] && echo yes || echo no
  elif grep -q "E404" <<<"$output"; then
    echo no
  else
    echo "$output" >&2
    return 1
  fi
}

# The version in the manifest before this push, or nothing when there is no earlier commit to compare with
previous_version() {
  if [[ -z "${BEFORE_SHA:-}" || "$BEFORE_SHA" =~ ^0+$ ]] || ! git cat-file -e "$BEFORE_SHA:$1" 2>/dev/null; then
    return
  fi
  git show "$BEFORE_SHA:$1" | node -e '
    let input = "";
    process.stdin.on("data", (chunk) => (input += chunk));
    process.stdin.on("end", () => console.log(JSON.parse(input).version));
  '
}

staged_any=false
{
  echo "## Staged packages"
  echo
} >> "$GITHUB_STEP_SUMMARY"

for manifest in packages/*/package.json; do
  dir="$(dirname "$manifest")"
  read -r name version private < <(node -e '
    const pkg = require(process.argv[1]);
    console.log(pkg.name, pkg.version, pkg.private === true);
  ' "$PWD/$manifest")
  if [[ "$private" == "true" ]]; then
    continue
  fi
  # Assigned first so that a failed lookup stops the script; inside a condition, set -e would not apply
  is_published="$(published "$name" "$version")"
  if [[ "$is_published" == "yes" ]]; then
    echo "$name@$version is already published"
    echo "- \`$name@$version\`: already published" >> "$GITHUB_STEP_SUMMARY"
    continue
  fi
  # A staged version is not visible without a session, and OIDC tokens cannot run npm stage list, so a version is
  # staged by the push that sets it. Later pushes leave it waiting for approval; re-run that push's workflow to stage
  # it again after a failure
  before="$(previous_version "$manifest")"
  if [[ "$before" == "$version" ]]; then
    echo "$name@$version was staged by an earlier push"
    echo "- \`$name@$version\`: not changed by this push, staged earlier and waiting for approval" >> "$GITHUB_STEP_SUMMARY"
    continue
  fi
  # pnpm pack replaces workspace: and catalog: ranges with the versions they point to, which npm pack would not
  tarball="$(cd "$dir" && pnpm pack --json --pack-destination "$destination" | node -e '
    let input = "";
    process.stdin.on("data", (chunk) => (input += chunk));
    process.stdin.on("end", () => console.log(JSON.parse(input).filename));
  ')"
  if [[ "${DRY_RUN:-false}" == "true" ]]; then
    npm_cli stage publish "$tarball" --access public --registry "$registry" --dry-run
    continue
  fi
  npm_cli stage publish "$tarball" --access public --provenance --registry "$registry"
  echo "- \`$name@$version\`: staged" >> "$GITHUB_STEP_SUMMARY"
  staged_any=true
done

if [[ "$staged_any" == "true" ]]; then
  cat >> "$GITHUB_STEP_SUMMARY" <<'SUMMARY'

### Approve

The staged versions are not public until a maintainer approves them with two-factor authentication:

```sh
npm stage list @rsc-testkit/react
npm stage approve <stage-id>
```

Or approve them under Staged Packages on npmjs.com.
SUMMARY
fi
