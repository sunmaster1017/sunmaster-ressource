#!/usr/bin/env bash
set -euo pipefail
# Copy only candidate files. Never mount the runner, Docker socket or credentials.
image=mirror.gcr.io/library/node@sha256:94e2ee3f505eff24c7ce2b866a6df9285f9652c42c9beefd1070ec3effc13e1f
cd candidate
for file in package.json package-lock.json; do
  [[ -f "$file" && ! -L "$file" ]]
done
# Reviewed manifest pair at 694c8ce. Updates require a separate review.
[[ $(git hash-object --no-filters package.json) == ada9b1236769034c1df89c0702c0ff65b7a22e8b ]]
[[ $(git hash-object --no-filters package-lock.json) == 85c6f334c76071d39266a5c664c8655743482aeb ]]
box=$(docker run -d --init --cpus 2 --memory 5g --pids-limit 512 --security-opt no-new-privileges "$image" sleep 800)
trap 'docker rm -f "$box" >/dev/null' EXIT
docker exec "$box" install -d -o node -g node /work
worker=(docker exec -u node -e HOME=/home/node -w /work)
tar -cf - package.json package-lock.json | "${worker[@]}" -i "$box" tar -xf -
"${worker[@]}" "$box" npm ci --ignore-scripts --no-fund --no-audit
docker exec -w /work "$box" ./node_modules/.bin/playwright install-deps chromium
"${worker[@]}" "$box" ./node_modules/.bin/playwright install chromium
docker network disconnect bridge "$box"
[[ $(docker inspect -f '{{len .NetworkSettings.Networks}}' "$box") == 0 ]]
# Candidate code only enters the container after isolation has been verified.
tar --exclude=.git --exclude=node_modules --exclude='.env*' --exclude=.npmrc \
    --exclude=package.json --exclude=package-lock.json -cf - . |
  "${worker[@]}" -i "$box" tar --no-same-owner -xf -
"${worker[@]}" "$box" sh -c 'test "$(id -u)" != 0 && test -z "$GITHUB_TOKEN$OPENAI_API_KEY"'
"${worker[@]}" "$box" npm run check || exit 42
