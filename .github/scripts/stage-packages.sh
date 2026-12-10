#!/usr/bin/env bash
# Stages every public workspace package whose version this push changed and that is not published on npm yet.
# npm authenticates through the trusted publisher with OIDC; no token is used, so a misconfigured trusted publisher
# fails the stage instead of falling back to a token.
# Run by changesets/action as its publish script. For each staged package it records a git-tag event in CHANGESETS_OUTPUT,
# from which the action creates the git tag and the GitHub Release.
# Environment: NPM_VERSION, RUNNER_TEMP, GITHUB_STEP_SUMMARY, BEFORE_SHA (the commit before the push), CHANGESETS_OUTPUT
# (set by changesets/action), and DRY_RUN=true to only report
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

# changesets/action warns when the file is missing, which would happen on every push that stages nothing
if [[ -n "${CHANGESETS_OUTPUT:-}" ]]; then
  touch "$CHANGESETS_OUTPUT"
fi

# The same event the Changesets CLI writes after publishing, so changesets/action tags the version it staged
record_tag() {
  echo "New tag: $1@$2"
  if [[ -n "${CHANGESETS_OUTPUT:-}" ]]; then
    # The template literal is JavaScript, not shell
    # shellcheck disable=SC2016
    node -e '
      const [name, version] = process.argv.slice(1);
      console.log(JSON.stringify({ type: "git-tag", tag: `${name}@${version}`, packageName: name }));
    ' "$1" "$2" >> "$CHANGESETS_OUTPUT"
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
    record_tag "$name" "$version"
    continue
  fi
  npm_cli stage publish "$tarball" --access public --provenance --registry "$registry"
  record_tag "$name" "$version"
  echo "- \`$name@$version\`: staged" >> "$GITHUB_STEP_SUMMARY"
  staged_any=true
done

if [[ "$staged_any" == "true" ]]; then
  cat >> "$GITHUB_STEP_SUMMARY" <<'SUMMARY'

### Approve

The staged versions are not public until a maintainer approves them with two-factor authentication. Their git tags and
GitHub Releases are created already; delete them if a version is rejected instead:

```sh
npm stage list @rsc-testkit/react
npm stage approve <stage-id>
```

Or approve them under Staged Packages on npmjs.com.
SUMMARY
fi
