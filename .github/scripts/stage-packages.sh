#!/usr/bin/env bash
# Stages every public workspace package whose version is neither published nor staged on npm yet.
# Environment: NPM_VERSION, NODE_AUTH_TOKEN, RUNNER_TEMP, GITHUB_STEP_SUMMARY, and DRY_RUN=true to only report
set -euo pipefail

registry="https://registry.npmjs.org/"
destination="$RUNNER_TEMP/stage"
mkdir -p "$destination"

# The token goes into a user config of its own, so the repository's .npmrc (the read-only Takumi Guard proxy for
# installs) stays as it is
userconfig="$RUNNER_TEMP/stage.npmrc"
# npm reads the token from the environment, so it is not written to disk
# shellcheck disable=SC2016
printf '//registry.npmjs.org/:_authToken=${NODE_AUTH_TOKEN}\n' > "$userconfig"
# setup-takumi-guard-npm exports NPM_CONFIG_USERCONFIG for installs, and npm reads environment keys
# case-insensitively, so both spellings point at this file; otherwise npm may read Takumi Guard's file and send no token
export NPM_CONFIG_USERCONFIG="$userconfig"
export npm_config_userconfig="$userconfig"

npm_cli() {
  npx --yes "npm@${NPM_VERSION}" "$@"
}

# Fails early with a clear message instead of an E401 from a later lookup
if [[ "${DRY_RUN:-false}" != "true" ]] && ! npm_cli whoami --registry "$registry" > /dev/null; then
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

staged() {
  local output
  # Staging a new package creates it with a public 0.0.0-stage placeholder, so a package npm does not know has nothing
  # staged. npm stage list answers 401 rather than 404 for such a package
  if ! output="$(npm_cli view "$1" name --registry "$registry" 2>&1)"; then
    if grep -q "E404" <<<"$output"; then
      echo no
      return
    fi
    echo "$output" >&2
    return 1
  fi
  if output="$(npm_cli stage list "$1" --json --registry "$registry" 2>&1)"; then
    grep -qF "\"$2\"" <<<"$output" && echo yes || echo no
  elif grep -q "E404" <<<"$output"; then
    echo no
  else
    echo "$output" >&2
    return 1
  fi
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
  is_staged="$(staged "$name" "$version")"
  if [[ "$is_staged" == "yes" ]]; then
    echo "$name@$version is already staged"
    echo "- \`$name@$version\`: already staged, waiting for approval" >> "$GITHUB_STEP_SUMMARY"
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
