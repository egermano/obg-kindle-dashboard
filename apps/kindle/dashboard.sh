#!/bin/sh
# Portable dynamic-playlist prototype. No power-management or autostart changes.
set -eu
set -f
BASE_URL=${OBG_KD_BASE_URL:-}
STATE_DIR=${OBG_KD_STATE_DIR:-/mnt/us/obg-dashboard}
DISPLAY_COMMAND=${OBG_KD_DISPLAY_COMMAND:-}
API_KEY_FILE=${OBG_KD_API_KEY_FILE:-}
ALLOW_INSECURE_HTTP=${OBG_KD_ALLOW_INSECURE_HTTP:-0}
RETRY_SECONDS=${OBG_KD_RETRY_SECONDS:-15}
MODE=${1:-}
case "$MODE" in ""|--once) ;; *) echo "Usage: dashboard.sh [--once]" >&2; exit 1 ;; esac
case "$BASE_URL" in
  https://*) ;;
  http://*) [ "$ALLOW_INSECURE_HTTP" = 1 ] || { echo "HTTP requires explicit local-test opt-in." >&2; exit 1; } ;;
  *) echo "Set OBG_KD_BASE_URL to an HTTPS origin." >&2; exit 1 ;;
esac
case "$RETRY_SECONDS" in ''|*[!0-9]*|0) echo "RETRY_SECONDS must be positive." >&2; exit 1 ;; esac
[ -n "$DISPLAY_COMMAND" ] && [ -x "$DISPLAY_COMMAND" ] || {
  echo "Set OBG_KD_DISPLAY_COMMAND to a tested executable accepting an image path." >&2; exit 1;
}
for command in curl awk od tr; do command -v "$command" >/dev/null || { echo "$command is required." >&2; exit 1; }; done
mkdir -p "$STATE_DIR"
LOCK="$STATE_DIR/.lock"
mkdir "$LOCK" 2>/dev/null || { echo "Already running, or stale lock: $LOCK" >&2; exit 1; }
cleanup() { rm -f "$STATE_DIR/pending.png" "$STATE_DIR/pending.tsv"; rmdir "$LOCK"; }
trap cleanup EXIT
trap 'exit 0' INT TERM

download() {
  destination=$1
  path=$2
  if [ -n "$API_KEY_FILE" ]; then
    [ -r "$API_KEY_FILE" ] || return 1
    curl --fail --silent --show-error --connect-timeout 15 --max-time 45 --max-filesize 1048576 \
      --header "X-API-Key: $(cat "$API_KEY_FILE")" \
      --output "$destination" "${BASE_URL%/}$path"
  else
    curl --fail --silent --show-error --connect-timeout 15 --max-time 45 --max-filesize 1048576 \
      --output "$destination" "${BASE_URL%/}$path"
  fi
}
valid_manifest() {
  awk -F '\t' '
    NR == 1 { if (NF != 4 || $1 != "OBG-KINDLE" || $2 != 1 || $3 != 800 || $4 != 600) bad=1; next }
    {
      if (NF != 4 || $1 != "slide" || $2 !~ /^[a-z0-9-]+$/ || length($2)>120 ||
          $3 !~ /^[0-9]+$/ || $3<1 || $3>3600 || $4 != "/api/slides/" $2 || seen[$2]++) bad=1
    }
    END { exit (bad || NR<2 || NR>2049) }
  ' "$1"
}

while :; do
  # Refresh between slides. Replacement is atomic; never consume a partial manifest.
  if download "$STATE_DIR/pending.tsv" "/api/manifest?format=tsv" &&
      valid_manifest "$STATE_DIR/pending.tsv"; then
    mv "$STATE_DIR/pending.tsv" "$STATE_DIR/manifest.tsv"
  else
    echo "Manifest unavailable/invalid; retaining cached playlist." >&2
  fi
  if [ ! -f "$STATE_DIR/manifest.tsv" ] || ! valid_manifest "$STATE_DIR/manifest.tsv"; then
    [ "$MODE" != --once ] || exit 1
    sleep "$RETRY_SECONDS"
    continue
  fi
  last=""
  if [ -f "$STATE_DIR/last-slide" ]; then last=$(cat "$STATE_DIR/last-slide"); fi
  selection=$(awk -F '\t' -v last="$last" '
    NR>1 { lines[++count]=$0; if ($2==last) previous=count }
    END { nextIndex=previous+1; if(nextIndex>count) nextIndex=1; print lines[nextIndex] }
  ' "$STATE_DIR/manifest.tsv")
  tab=$(printf '\t')
  IFS="$tab" read -r kind slide duration image <<EOF
$selection
EOF
  if download "$STATE_DIR/pending.png" "$image"; then
    header=$(od -An -tx1 -N24 "$STATE_DIR/pending.png" | tr -d ' \n')
    if [ "$header" = 89504e470d0a1a0a0000000d494844520000032000000258 ]; then
      mv "$STATE_DIR/pending.png" "$STATE_DIR/$slide.png"
    else
      echo "Invalid image or dimensions for $slide; retaining cache." >&2
    fi
  fi
  if [ -f "$STATE_DIR/$slide.png" ]; then
    "$DISPLAY_COMMAND" "$STATE_DIR/$slide.png" || echo "Display failed: $slide" >&2
  fi
  printf '%s\n' "$slide" > "$STATE_DIR/last-slide"
  [ "$MODE" != --once ] || exit 0
  sleep "$duration"
done
