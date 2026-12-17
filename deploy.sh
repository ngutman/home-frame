#!/bin/bash
# Home Assistant OS with the Terminal & SSH app and host SSH enabled.
set -euo pipefail
cd "$(dirname "$0")"
umask 077
mode=${1:-install}
case "$mode" in install|update|configure) ;; *) echo 'Usage: ./deploy.sh [install|update|configure]' >&2; exit 1;; esac
ip=$(PYTHONPATH=app python3 - <<'PY'
import json
from settings import server_ip, dashboard
with open('.private/settings.json') as f:
    config = json.load(f)
dashboard(config)
print(server_ip(config))
PY
)
test -f .private/album.url || { echo 'Create .private/album.url first (it may be empty)' >&2; exit 1; }
host() { ssh -p "${HA_SSH_PORT:-22222}" "root@$ip" "$@"; }
ha() { host "docker exec app_core_ssh ha $*"; }
base=$(host 'for d in /mnt/data/supervisor/apps /mnt/data/supervisor/addons; do if test -d "$d/local"; then echo "$d"; break; fi; done')
case "$base" in /mnt/data/supervisor/apps|/mnt/data/supervisor/addons) ;; *) echo 'Cannot find local apps directory' >&2; exit 1;; esac
target="$base/local/home_frame"
data="$base/data/local_home_frame"
if [[ "$mode" == install ]]; then
    host "mkdir '$target'"
else
    host "test -d '$target' && test -d '$data'"
fi
if [[ "$mode" != configure ]]; then
    COPYFILE_DISABLE=1 tar -cf - -C app config.yaml Dockerfile server.py settings.py album.py | host "tar -xf - -C '$target'"
    ha store reload
fi
if [[ "$mode" == install ]]; then
    ha apps install local_home_frame
fi
host "test -d '$data'"
COPYFILE_DISABLE=1 tar -cf - -C .private settings.json album.url | host "umask 077; tar -xf - -C '$data' && chmod 600 '$data/settings.json' '$data/album.url'"
if [[ "$mode" == update ]]; then
    ha apps rebuild local_home_frame
fi
if [[ "$mode" == configure ]]; then
    ha apps restart local_home_frame
else
    ha apps start local_home_frame
fi
host "cd '$data' || exit 1; for i in 1 2 3 4 5 6 7 8 9 10; do if test -s server.crt && test -s frame.key; then tar cf - server.crt frame.key; exit; fi; sleep 1; done; exit 1" | tar -xf - -C .private server.crt frame.key
chmod 600 .private/frame.key
openssl x509 -in .private/server.crt -noout -checkip "$ip" | grep -F 'does match certificate'
