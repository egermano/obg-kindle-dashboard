import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { test } from "node:test";
import { validateTelemetry } from "../packages/dashboard/src/telemetry.ts";

function bash(script: string) {
  return execFileSync("bash", ["-c", `source scripts/telemetry.sh\n${script}`], { encoding: "utf8" });
}

const linuxWithJq = { skip: process.platform !== "linux" ||
  execFileSync("sh", ["-c", "command -v jq || true"]).length === 0 };

test("collector deduplicates local mounts and ignores virtual and network storage", linuxWithJq, () => {
  const paths = bash(`
    timeout() {
      cat <<'JSON'
{"filesystems":[
  {"target":"/","source":"/dev/sda1","fstype":"ext4","maj:min":"8:1","fsroot":"/"},
  {"target":"/containers/root","source":"/dev/sda1[/home]","fstype":"ext4","maj:min":"8:1","fsroot":"/home"},
  {"target":"/data volume","source":"/dev/sdb1","fstype":"xfs","maj:min":"8:17","fsroot":"/"},
  {"target":"/remote","source":"nas:/share","fstype":"nfs","maj:min":"0:1","fsroot":"/"},
  {"target":"/snap","source":"/dev/loop0","fstype":"squashfs","maj:min":"7:0","fsroot":"/"},
  {"target":"/run","source":"tmpfs","fstype":"tmpfs","maj:min":"0:2","fsroot":"/"}
]}
JSON
    }
    disk_targets
  `);
  assert.equal(paths, "/\n/data volume\n");
});

test("collector sends schema-valid JSON and keeps the credential out of curl arguments", linuxWithJq, () => {
  const output = bash(`
    network_devices() { :; }
    collect_disks() { printf '%s\\n' '{"path":"/","usedGB":0.5,"totalGB":1}'; }
    curl() {
      local line
      IFS= read -r line
      [[ "$line" == 'X-API-Key: fixture-only' && "$*" != *fixture-only* &&
         "$*" == *'https://test.invalid/api/telemetry' ]] || return 1
      cat <&3 >&2
      printf '201'
    }
    { post https://test.invalid fixture-only test-host >&3; } 3>/dev/null 2>&1
  `);
  const payload = validateTelemetry(JSON.parse(output));
  assert.equal(payload.serverId, "test-host");
  assert.deepEqual(payload.network, { upMBps: 0, downMBps: 0 });
  assert.deepEqual(payload.disks, [{ path: "/", usedGB: 0.5, totalGB: 1 }]);
});

test("cron install, pause, local update, resume and uninstall preserve scheduler state", linuxWithJq, () => {
  bash(`
    tmp=$(mktemp -d)
    trap 'rm -rf -- "$tmp"' EXIT
    bin=$tmp/collector
    config_dir=$tmp/settings
    config=$config_dir/config
    cron_file=$tmp/cron.d/$unit
    unit_dir=$tmp/systemd
    mkdir "\${cron_file%/*}"
    root() { :; }
    dependencies() { :; }
    systemd_available() { return 1; }
    cron() { :; }
    post() { valid_config "$@"; }
    main install <<'CONFIG'
https://test.invalid
fixture-only
CONFIG
    [[ -x $bin && $(stat -c %a "$config") == 600 &&
       $(stat -c %a "$config_dir") == 700 ]]
    grep -q '^\\* \\* \\* \\* \\* root ' "$cron_file"
    main disable
    [[ ! -e $cron_file ]]
    before=$(cat "$config")
    main update scripts/telemetry.sh
    [[ ! -e $cron_file && $(cat "$config") == "$before" ]]
    main enable
    [[ -e $cron_file ]]
    main uninstall
    [[ ! -e $bin && ! -e $config_dir && ! -e $cron_file ]]
  `);
});
