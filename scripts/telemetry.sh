#!/bin/bash
# Standalone Linux collector; runs a fresh sample per invocation.
set -euo pipefail
export LC_ALL=C
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
umask 077

bin=/usr/local/bin/obg-kd-telemetry
config_dir=/etc/obg-kd-telemetry
config=$config_dir/config
unit=obg-kd-telemetry
unit_dir=/etc/systemd/system
cron_file=/etc/cron.d/$unit

die() { printf 'obg-kd-telemetry: %s\n' "$*" >&2; exit 1; }
root() { (( EUID == 0 )) || die 'Run this command with sudo.'; }
need() { command -v "$1" >/dev/null || die "Missing dependency: $1"; }
dependencies() {
  local cmd
  for cmd in curl jq ip findmnt flock timeout df awk; do need "$cmd"; done
  [[ -r /proc/stat && -r /proc/meminfo && -r /proc/uptime ]] || die 'Linux /proc is required.'
}

host_name() {
  local name
  name=$(tr -cd 'a-zA-Z0-9._-' </proc/sys/kernel/hostname)
  printf '%s\n' "${name:0:64}"
}

# Ignore guest fields (already counted in user/nice); iowait is idle here.
cpu_counters() {
  awk '/^cpu / {print $2+$3+$4+$5+$6+$7+$8+$9, $5+$6; exit}' OFMT='%.0f' /proc/stat
}

network_devices() {
  { ip -j -4 route show default && ip -j -6 route show default; } |
    jq -rs '[.[][] | (.dev, .nexthops[]?.dev) | strings | select(. != "lo")] | unique[]'
}

network_counters() {
  local dev rx tx down=0 up=0
  for dev in "$@"; do
    [[ $dev && $dev != */* && $dev != . && $dev != .. ]] || continue
    read -r rx <"/sys/class/net/$dev/statistics/rx_bytes" || return 1
    read -r tx <"/sys/class/net/$dev/statistics/tx_bytes" || return 1
    down=$((down + rx))
    up=$((up + tx))
  done
  printf '%s %s\n' "$down" "$up"
}

disk_targets() {
  timeout -k 1s 4s findmnt -J -l -o TARGET,SOURCE,FSTYPE,MAJ:MIN,FSROOT |
    jq -rc '
      [.filesystems[] | select(
        (.target | startswith("/") and (([explode[] | if . > 65535 then 2 else 1 end] | add) <= 256) and
          (explode | all(. >= 32 and . != 127)) and (test("\\s$") | not)) and
        (.source | type == "string") and
        (.source | startswith("/dev/loop") | not) and
        (.fstype != "squashfs") and
        ((."maj:min" | test("^[1-9][0-9]*:")) or
          .fstype == "btrfs" or .fstype == "zfs" or .fstype == "bcachefs" or
          (.target == "/" and .fstype == "overlay"))
      )]
      | group_by(if .fstype == "zfs" then .source
                 elif .fstype == "btrfs" then (.source | split("[")[0])
                 else ."maj:min" end)
      | map(sort_by([(.target != "/"), (.fsroot != "/"), (.target | length), .target])[0])
      | group_by(.target) | map(.[0].target) | .[]'
}

collect_disks() {
  local targets path stats total used count=0 start=$SECONDS
  targets=$(disk_targets) || return 1
  while IFS= read -r path; do
    [[ $path ]] || continue
    if (( count >= 64 )); then
      printf 'Detected more than 64 local volumes; sending the first 64 by path.\n' >&2
      break
    fi
    (( SECONDS - start < 20 )) || return 1
    stats=$(timeout -k 1s 2s df -B1 --output=size,used -- "$path" 2>/dev/null) || return 1
    read -r total used <<<"${stats##*$'\n'}"
    [[ $total =~ ^[0-9]+$ && $used =~ ^[0-9]+$ ]] || return 1
    (( total > 0 && used <= total )) || return 1
    jq -cn --arg path "$path" --argjson total "$total" --argjson used "$used" \
      '{path:$path, usedGB:($used/1e9), totalGB:($total/1e9)}' || return 1
    count=$((count + 1))
  done <<<"$targets"
}

sample() {
  local id=$1 name=$2 devices total0 idle0 total1 idle1 rx0 tx0 rx1 tx1 t0 t1
  local rates memory disks sampled
  local -a nics=()
  devices=$(network_devices) || die 'Could not discover network interfaces.'
  [[ ! $devices ]] || mapfile -t nics <<<"$devices"
  read -r t0 _ </proc/uptime
  read -r total0 idle0 < <(cpu_counters) || die 'Could not read CPU counters.'
  read -r rx0 tx0 < <(network_counters "${nics[@]}") || die 'Could not read network counters.'
  sleep 1
  read -r t1 _ </proc/uptime
  read -r total1 idle1 < <(cpu_counters) || die 'Could not read CPU counters.'
  read -r rx1 tx1 < <(network_counters "${nics[@]}") || die 'Could not read network counters.'
  sampled=$(date -u +%Y-%m-%dT%H:%M:%S.%3NZ)
  rates=$(jq -cn --argjson t0 "$t0" --argjson t1 "$t1" \
    --argjson total "$((total1 - total0))" --argjson idle "$((idle1 - idle0))" \
    --argjson rx "$((rx1 - rx0))" --argjson tx "$((tx1 - tx0))" '
      def rate($v): if $t1 > $t0 then ([$v,0]|max) / (1e6*($t1-$t0)) else 0 end;
      {cpu:(if $total > 0 then [100, ([0, (100*(1-$idle/$total))]|max)]|min else 0 end),
       network:{upMBps:rate($tx), downMBps:rate($rx)}}') || die 'Could not calculate rates.'
  memory=$(awk '
    /^MemTotal:/ { total=$2 } /^MemAvailable:/ { available=$2; found=1 }
    END {
      if (!found || total <= 0 || available > total) exit 1
      printf "{\"usedGB\":%.9f,\"totalGB\":%.9f}", (total-available)*1024/1e9, total*1024/1e9
    }' /proc/meminfo) || die 'Could not read memory statistics.'
  disks=$(collect_disks | jq -cs .) || die 'Could not measure local volumes; not sending a partial snapshot.'
  jq -cn --arg id "$id" --arg name "$name" --arg sampled "$sampled" \
    --argjson rates "$rates" --argjson memory "$memory" --argjson disks "$disks" \
    '$rates + {serverId:$id, name:$name, sampledAt:$sampled, memory:$memory, disks:$disks}'
}

valid_config() {
  local origin=$1 key=$2 id=$3
  local origin_pattern='^https://([a-zA-Z0-9.-]+|\[[a-fA-F0-9:]+\])(:[0-9]+)?$'
  [[ $origin =~ $origin_pattern ]] || die 'Enter only the HTTPS web origin, without a path.'
  [[ $key && $key =~ ^[[:graph:]]+$ ]] || die 'The API key must be nonempty and contain no spaces or control characters.'
  [[ $id =~ ^[a-z0-9][a-z0-9-]{0,47}$ ]] || die 'Invalid server ID.'
}

post() {
  local origin=$1 key=$2 id=$3 name body code
  valid_config "$origin" "$key" "$id"
  name=$(host_name)
  body=$(sample "$id" "${name:-Linux}") || return 1
  # Use stdin for the header, a private fd for JSON, and never print the response body.
  code=$(printf 'X-API-Key: %s\n' "$key" | curl -q --silent --show-error \
    --proto '=https' --globoff --connect-timeout 5 --max-time 15 \
    --header @- --header 'Content-Type: application/json' --data-binary @/dev/fd/3 \
    --output /dev/null --write-out '%{http_code}' "$origin/api/telemetry" 3<<<"$body") ||
    die 'HTTPS request failed. Check DNS, clock, CA certificates and connectivity.'
  case "$code" in
    200|201) printf 'Telemetry sent for %s (HTTP %s).\n' "$id" "$code" ;;
    401|403) die "HTTP $code: check the web API key." ;;
    *) die "HTTP $code: telemetry not accepted." ;;
  esac
}

load_config() {
  [[ -r $config ]] || die 'Run install first.'
  mapfile -t settings <"$config"
  (( ${#settings[@]} == 3 )) || die 'Invalid configuration; run configure.'
}

configure() (
  local origin key id name uuid tmp
  local -a settings
  if [[ -f $config ]]; then
    load_config
    id=${settings[2]}
  else
    name=$(host_name | tr '[:upper:]' '[:lower:]' | tr '._' '-' | sed 's/^-*//')
    read -r uuid </proc/sys/kernel/random/uuid
    id="${name:0:31}${name:+-}${uuid:0:16}"
  fi
  read -rp 'Dashboard HTTPS origin: ' origin
  read -rsp 'Dashboard web API key: ' key
  printf '\n'
  origin=${origin%/}
  valid_config "$origin" "$key" "$id"
  flock -w 5 9 || die 'Collector is running; try again shortly.'
  post "$origin" "$key" "$id" || exit 1
  tmp=$(mktemp "$config_dir/config.XXXXXX")
  trap 'rm -f -- "$tmp"' EXIT
  printf '%s\n' "$origin" "$key" "$id" >"$tmp"
  mv -f -- "$tmp" "$config"
) 9>"$config_dir/lock"

send_now() (
  local -a settings
  flock -n -E 75 9 || {
    [[ $? == 75 ]] || die 'Could not lock collector.'
    printf 'Collector is already running; skipping overlapping sample.\n'
    exit 0
  }
  load_config
  post "${settings[@]}"
) 9>"$config_dir/lock"

systemd_available() { [[ -d /run/systemd/system ]] && command -v systemctl >/dev/null; }

enable_schedule() {
  [[ -x $bin && -r $config ]] || die 'Run install first.'
  if systemd_available; then
    rm -f -- "$cron_file"
    cat >"$unit_dir/$unit.service" <<EOF
[Unit]
Description=Send Kindle Dashboard telemetry

[Service]
Type=oneshot
ExecStart=$bin send-now
TimeoutStartSec=50s
NoNewPrivileges=yes
EOF
    cat >"$unit_dir/$unit.timer" <<EOF
[Unit]
Description=Send Kindle Dashboard telemetry once per minute

[Timer]
OnCalendar=minutely
AccuracySec=1s

[Install]
WantedBy=timers.target
EOF
    systemctl daemon-reload
    systemctl enable --now "$unit.timer"
  else
    [[ -d ${cron_file%/*} ]] && { command -v cron >/dev/null || command -v crond >/dev/null; } ||
      die 'No systemd or compatible /etc/cron.d daemon found. Install/start cron first.'
    need logger
    local tmp timeout_bin logger_bin
    timeout_bin=$(command -v timeout)
    logger_bin=$(command -v logger)
    tmp=$(mktemp "${cron_file}.XXXXXX")
    printf '* * * * * root %s -k 2s 48s %s send-now 2>&1 | %s -t %s\n' \
      "$timeout_bin" "$bin" "$logger_bin" "$unit" >"$tmp"
    chmod 0644 "$tmp"
    mv -f -- "$tmp" "$cron_file"
    printf 'Cron job enabled; cron/crond must be running.\n'
  fi
}

disable_schedule() {
  if systemd_available && [[ -f $unit_dir/$unit.timer ]]; then
    systemctl disable --now "$unit.timer"
  fi
  rm -f -- "$cron_file"
}

replace_script() (
  local src=$1 tmp
  [[ -f $src ]] || die 'Supply the path to a reviewed telemetry.sh.'
  bash -n -- "$src" || die 'Replacement script failed Bash syntax check.'
  tmp=$(mktemp "${bin}.XXXXXX")
  trap 'rm -f -- "$tmp"' EXIT
  install -m 0755 -- "$src" "$tmp"
  mv -f -- "$tmp" "$bin"
)

usage() {
  cat <<'EOF'
Usage: telemetry.sh sample | install
       obg-kd-telemetry enable | disable | status | logs | send-now | configure
       obg-kd-telemetry update /path/to/telemetry.sh | uninstall
Run administrative commands as root. `sample` prints JSON without sending it.
EOF
}

main() {
  case "${1:-help}" in
    -h|--help|help) usage; return ;;
    sample)
      dependencies
      local name
      name=$(host_name)
      sample preview "${name:-Linux}"
      return ;;
  esac
  root
  case "$1" in
    install)
      dependencies
      install -d -m 0700 -- "$config_dir"
      configure
      replace_script "${BASH_SOURCE[0]}"
      enable_schedule ;;
    configure)
      dependencies
      [[ -x $bin ]] || die 'Run install first.'
      configure ;;
    send-now)
      dependencies
      [[ -d $config_dir ]] || die 'Run install first.'
      send_now ;;
    enable) enable_schedule ;;
    disable) disable_schedule ;;
    update)
      [[ -x $bin ]] || die 'Run install first.'
      replace_script "${2:-}"
      printf 'Collector updated. Configuration and schedule unchanged.\n' ;;
    status)
      [[ -x $bin && -r $config ]] || die 'Collector is not installed.'
      if [[ -f $cron_file ]]; then
        printf 'Cron job installed (check that cron/crond is running).\n'
      elif systemd_available && [[ -f $unit_dir/$unit.timer ]]; then
        systemctl is-active "$unit.timer"
      else
        printf 'Schedule disabled.\n'
      fi ;;
    logs)
      if systemd_available && [[ -f $unit_dir/$unit.service ]]; then
        journalctl --no-pager -n 30 -u "$unit.service"
      elif command -v journalctl >/dev/null; then
        journalctl --no-pager -n 30 -t "$unit"
      else
        printf 'Check the system syslog for the %s tag.\n' "$unit"
      fi ;;
    uninstall)
      disable_schedule
      if systemd_available && [[ -f $unit_dir/$unit.service ]]; then
        systemctl stop "$unit.service"
      fi
      if [[ -d $config_dir ]]; then
        exec 9>"$config_dir/lock"
        flock -w 50 9 || die 'Collector is still running; try again shortly.'
        rm -f -- "$config" "$config_dir/lock"
        rmdir -- "$config_dir"
      fi
      rm -f -- "$bin" "$unit_dir/$unit.service" "$unit_dir/$unit.timer"
      if systemd_available; then systemctl daemon-reload; fi ;;
    *) usage >&2; exit 2 ;;
  esac
}

if [[ ${BASH_SOURCE[0]} == "$0" ]]; then main "$@"; fi
