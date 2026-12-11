#!/bin/sh
# Run the visual regression suite (#80) in the pinned Playwright image, the
# same environment as the CI "visual" job, so screenshots match the baselines.
#
#   npm run test:visual:docker                          # compare
#   npm run test:visual:docker -- --update-snapshots    # rewrite baselines
#
# Keep the tag in sync with @playwright/test in package.json and with
# .github/workflows/ci.yml. linux/amd64 matches the CI runners; on Apple
# silicon Docker runs it under emulation (enable Rosetta for speed).
set -eu

IMAGE="mcr.microsoft.com/playwright:v1.65.2-noble"

# node_modules lives in a named volume so the Linux install never replaces
# the host's.
exec docker run --rm --ipc=host --platform linux/amd64 \
  -v "$PWD":/work \
  -v faultline-frontier-visual-node-modules:/work/node_modules \
  -w /work \
  -e CI=1 \
  "$IMAGE" \
  sh -c 'npm ci --no-audit --no-fund && npm run test:visual -- --reporter=list "$@"' sh "$@"
