#!/usr/bin/env bash
# Build the site and publish it to the Cloudflare Pages project behind
# https://wordcat.pages.dev. Run it from anywhere inside the repository.
set -euo pipefail

cd "$(dirname "$0")/.."

project=wordcat
branch=master
wrangler_version=4.171.0

yarn build

commit=$(git rev-parse HEAD)
message=$(git log -1 --pretty=%s)
deploy_args=(
  --project-name="$project"
  --branch="$branch"
  --commit-hash="$commit"
  --commit-message="$message"
)

if [[ -n "$(git status --porcelain)" ]]; then
  echo "⚠️  Working tree has uncommitted changes." >&2
  echo "   They will be published and the deployment will be marked dirty." >&2
  deploy_args+=(--commit-dirty=true)
fi

exec npm exec --yes --package="wrangler@$wrangler_version" -- \
  wrangler pages deploy build "${deploy_args[@]}"
