#!/usr/bin/env bash
# Sends deliberately synthetic telemetry. Does not inspect the machine.
set -euo pipefail
server_id=${1:?Usage: send-demo.sh stable-server-id}
[[ "$server_id" =~ ^[a-z0-9][a-z0-9-]{0,47}$ ]] || { echo "Invalid server ID." >&2; exit 1; }
: "${OBG_KD_BASE_URL:?Set OBG_KD_BASE_URL}"
: "${OBG_KD_API_KEY_FILE:?Set OBG_KD_API_KEY_FILE}"
case "$OBG_KD_BASE_URL" in
  https://*|http://127.0.0.1:*|http://localhost:*) ;;
  *) echo "Use HTTPS, or loopback HTTP for local testing." >&2; exit 1 ;;
esac
sampled_at=$(date -u +%Y-%m-%dT%H:%M:%SZ)
printf 'Sending synthetic readings for %s\n' "$server_id" >&2
curl --fail --silent --show-error --connect-timeout 10 --max-time 30 \
  --header "X-API-Key: $(cat "$OBG_KD_API_KEY_FILE")" \
  --header "Content-Type: application/json" \
  --data-binary @- "${OBG_KD_BASE_URL%/}/api/telemetry" <<EOF
{
  "serverId": "$server_id", "name": "$server_id", "role": "Synthetic demo",
  "sampledAt": "$sampled_at", "cpu": 23,
  "memory": {"usedGB": 12.8, "totalGB": 32},
  "network": {"upMBps": 2.4, "downMBps": 18},
  "disks": [
    {"path": "/", "usedGB": 42, "totalGB": 128},
    {"path": "/data", "usedGB": 3120, "totalGB": 4000},
    {"path": "/backups", "usedGB": 3680, "totalGB": 4000},
    {"path": "/media", "usedGB": 4960, "totalGB": 8000},
    {"path": "/vm", "usedGB": 880, "totalGB": 2000},
    {"path": "/containers", "usedGB": 310, "totalGB": 1000},
    {"path": "/archive", "usedGB": 7200, "totalGB": 8000},
    {"path": "/cache", "usedGB": 240, "totalGB": 2000}
  ]
}
EOF
