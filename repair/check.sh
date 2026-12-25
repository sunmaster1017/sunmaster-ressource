#!/usr/bin/env bash
set -euo pipefail
# Copy only candidate files. Never mount the runner, Docker socket or credentials.
image=mirror.gcr.io/library/node@sha256:94e2ee3f505eff24c7ce2b866a6df9285f9652c42c9beefd1070ec3effc13e1f
box=$(docker run -d --init --memory 5g --pids-limit 512 --security-opt no-new-privileges "$image" sleep 800)
trap 'docker rm -f "$box" >/dev/null' EXIT
docker exec "$box" mkdir /work
tar -C candidate --exclude=.git -cf - . | docker exec -i "$box" tar -C /work -xf -
docker exec -w /work "$box" npm ci --ignore-scripts
docker exec -w /work "$box" npx --no-install playwright install --with-deps chromium
docker network disconnect bridge "$box"
docker exec -w /work "$box" npm run check
