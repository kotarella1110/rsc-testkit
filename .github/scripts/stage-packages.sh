#!/usr/bin/env bash
# Stages every public workspace package whose version this push changed and that is not published on npm yet.
# npm authenticates through the trusted publisher with OIDC; no token is used, so a misconfigured trusted publisher
# fails the stage instead of falling back to a token.
# Environment: NPM_VERSION, RUNNER_TEMP, GITHUB_STEP_SUMMARY, BEFORE_SHA (the commit before the push), and DRY_RUN=true
# to only report
set -euo pipefail

registry="https://registry.npmjs.org/"
destination="$RUNNER_TEMP/stage"
mkdir -p "$destination"

# setup-takumi-guard-npm points NPM_CONFIG_USERCONFIG at a file whose registry is the read-only proxy for installs.
# Staging uses an empty user config of its own, and every command passes --registry. npm reads environment keys
# case-insensitively, so both spellings are set
userconfig="$RUNNER_TEMP/stage.npmrc"
: > "$userconfig"
export NPM_CONFIG_USERCONFIG="$userconfig"
export npm_config_userconfig="$userconfig"
unset NODE_AUTH_TOKEN

npm_cli() {
  npx --yes "npm@${NPM_VERSION}" "$@"
}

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
