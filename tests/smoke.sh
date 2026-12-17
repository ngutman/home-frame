#!/bin/bash
# Exercise the real HTTPS endpoints in an isolated temporary directory.
set -euo pipefail
cd "$(dirname "$0")/.."
umask 077
work=$(mktemp -d)
pid=
cleanup() {
    if [[ -n "$pid" ]]; then kill "$pid" 2>/dev/null || true; fi
    rm -rf "$work"
}
trap cleanup EXIT
echo '{"server_ip":"127.0.0.1"}' > "$work/settings.json"
FRAME_DATA="$work" FRAME_BIND=127.0.0.1 python3 app/server.py &
pid=$!
for i in {1..50}; do
  kill -0 "$pid"
  if [[ -s "$work/server.crt" ]] && curl --silent --cacert "$work/server.crt" https://127.0.0.1:8743/album >/dev/null; then break; fi
  sleep .2
done
base=https://127.0.0.1:8743
test "$(curl --cacert "$work/server.crt" -sS -o /dev/null -w '%{http_code}' "$base/album")" = 401
printf 'Authorization: Bearer %s\n' "$(cat "$work/frame.key")" > "$work/header"
test "$(curl --cacert "$work/server.crt" -fsS -H @"$work/header" "$base/album")" = '[]'
test "$(curl --cacert "$work/server.crt" -sS -o /dev/null -H @"$work/header" -w '%{http_code}' "$base/photo/abc")" = 404
echo 'TLS, authorization and empty album passed'
