#!/bin/sh
# Runs "node scripts/catalog.mjs" in the mounted clone with the arguments given to the container.
# Refuses to run when the image was built from a different lockfile than the clone's.
set -eu
if ! cmp -s /package-lock.json /workspace/package-lock.json; then
  echo "catalog: this image was built from a different package-lock.json. Rebuild it with: docker compose build catalog" >&2
  exit 1
fi
exec node /workspace/scripts/catalog.mjs "$@"
