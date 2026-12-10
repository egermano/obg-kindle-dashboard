#!/bin/sh
# Portable prototype. Does not change power settings or install an autostart.
# Requires curl and a user-supplied executable DISPLAY_COMMAND accepting a PNG.
set -eu
BASE_URL=${BASE_URL:-}
STATE_DIR=${STATE_DIR:-/mnt/us/obg-dashboard}
INTERVAL=${INTERVAL:-60}
SLIDES=${SLIDES:-"weather agenda servers disks servers-orion disks-orion-1 servers-vega disks-vega-1 tokens"}
DISPLAY_COMMAND=${DISPLAY_COMMAND:-}
READ_TOKEN_FILE=${READ_TOKEN_FILE:-}
ALLOW_INSECURE_HTTP=${ALLOW_INSECURE_HTTP:-0}
case "$BASE_URL" in
  https://*) ;;
  http://*) [ "$ALLOW_INSECURE_HTTP" = 1 ] || { echo "HTTP requires explicit local-test opt-in." >&2; exit 1; } ;;
  *) echo "Set BASE_URL to an HTTPS origin." >&2; exit 1 ;;
esac
case "$INTERVAL" in ''|*[!0-9]*|0) echo "INTERVAL must be a positive integer." >&2; exit 1 ;; esac
[ -n "$DISPLAY_COMMAND" ] && [ -x "$DISPLAY_COMMAND" ] || {
  echo "Set DISPLAY_COMMAND to a tested executable accepting an image path." >&2; exit 1;
}
command -v curl >/dev/null || { echo "curl is required." >&2; exit 1; }
mkdir -p "$STATE_DIR"
LOCK="$STATE_DIR/.lock"
mkdir "$LOCK" 2>/dev/null || { echo "Already running, or stale lock: $LOCK" >&2; exit 1; }
cleanup() { rm -f "$STATE_DIR/pending.png"; rmdir "$LOCK"; }
trap cleanup EXIT
trap 'exit 0' INT TERM
fetch_image() {
  if [ -n "$READ_TOKEN_FILE" ]; then
    [ -r "$READ_TOKEN_FILE" ] || return 1
    curl --fail --silent --show-error --connect-timeout 15 --max-time 45 \
      --header "Authorization: Bearer $(cat "$READ_TOKEN_FILE")" \
      --output "$STATE_DIR/pending.png" "$1"
  else
    curl --fail --silent --show-error --connect-timeout 15 --max-time 45 \
      --output "$STATE_DIR/pending.png" "$1"
  fi
}
# Fixed demo playlist; remote manifest parsing is deliberately not implemented yet.
while :; do
  for slide in $SLIDES; do
    case "$slide" in *[!a-z0-9-]*) echo "Invalid slide ID." >&2; exit 1 ;; esac
    if fetch_image "${BASE_URL%/}/api/slides/$slide"; then
      signature=$(od -An -tx1 -N8 "$STATE_DIR/pending.png" | tr -d ' \n')
      if [ "$signature" = 89504e470d0a1a0a ]; then
        mv "$STATE_DIR/pending.png" "$STATE_DIR/$slide.png"
      else
        echo "Invalid PNG for $slide; retaining cached image." >&2
      fi
    fi
    if [ -f "$STATE_DIR/$slide.png" ]; then
      "$DISPLAY_COMMAND" "$STATE_DIR/$slide.png" || echo "Display failed: $slide" >&2
    fi
    sleep "$INTERVAL"
  done
done
