#!/usr/bin/env bash
# Upload the app as committed (HEAD) to its bucket: index.html, config.json, favicon.svg and src/,
# each with its own content type, and remove anything else the bucket holds. Nothing else from
# this folder is uploaded. The address shows the new files at once (CloudFront caches nothing).
#
#   scripts/publish.sh "$(terraform -chdir=infra output -raw bucket)"
set -euo pipefail

BUCKET="${1:?usage: scripts/publish.sh <bucket>}"
REGION="${AWS_REGION:-us-east-1}"
cd "$(dirname "$0")/.."

if ! git diff --quiet HEAD -- index.html config.json favicon.svg src; then
  echo "index.html, config.json, favicon.svg or src/ has changes that aren't committed: commit them first." >&2
  exit 1
fi

work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
git -c core.autocrlf=false -c core.eol=lf archive HEAD index.html config.json favicon.svg src | tar -x -C "$work"

type_of() {
  case "$1" in
    *.html) echo "text/html; charset=utf-8" ;;
    *.js) echo "text/javascript; charset=utf-8" ;;
    *.css) echo "text/css; charset=utf-8" ;;
    *.json) echo "application/json" ;;
    *.svg) echo "image/svg+xml" ;;
    *) return 1 ;;
  esac
}

files=()
while IFS= read -r f; do
  if ! t="$(type_of "$f")"; then
    echo "skipped $f: not a kind of file the app serves" >&2
    continue
  fi
  aws s3 cp "$work/$f" "s3://$BUCKET/$f" --region "$REGION" --content-type "$t" \
    --cache-control no-store --only-show-errors
  files+=("$f")
done < <(cd "$work" && find . -type f | sed 's#^\./##' | sort)

# What the bucket still holds that the app no longer has.
aws s3api list-objects-v2 --bucket "$BUCKET" --region "$REGION" --query 'Contents[].Key' --output text |
  tr '\t' '\n' | while IFS= read -r key; do
    [ -n "$key" ] && [ "$key" != "None" ] || continue
    printf '%s\n' "${files[@]}" | grep -qxF -- "$key" || aws s3 rm "s3://$BUCKET/$key" --region "$REGION" --only-show-errors
  done

echo "Published ${#files[@]} files to $BUCKET." >&2
