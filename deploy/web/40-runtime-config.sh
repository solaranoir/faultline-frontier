#!/bin/sh
# Writes /tmp/runtime-config.js from the container's environment (src/runner/config.ts).
#   FAULTLINE_RUNNER      http | fake | disabled   (default disabled)
#   FAULTLINE_RUNNER_URL  the runner API's public URL, e.g. https://runner.example.com
# Values are checked against strict patterns so nothing can break out of the script.
set -eu

mode="${FAULTLINE_RUNNER:-disabled}"
url="${FAULTLINE_RUNNER_URL:-}"

case "$mode" in
  http | fake | disabled) ;;
  *) echo "40-runtime-config: FAULTLINE_RUNNER must be http, fake or disabled" >&2; exit 1 ;;
esac

if [ -n "$url" ] && ! printf '%s' "$url" | grep -Eq '^https?://[A-Za-z0-9._~:/?#@!$&()*+,;=%-]+$'; then
  echo "40-runtime-config: FAULTLINE_RUNNER_URL is not a plain http(s) URL" >&2
  exit 1
fi
if [ "$mode" = http ] && [ -z "$url" ]; then
  echo "40-runtime-config: FAULTLINE_RUNNER=http needs FAULTLINE_RUNNER_URL" >&2
  exit 1
fi

printf 'window.__FAULTLINE_CONFIG__ = {"runner": "%s", "runnerUrl": "%s"};\n' "$mode" "$url" \
  > /tmp/runtime-config.js
echo "40-runtime-config: runner=$mode url=${url:-none}"
