# Homelab slides

Each host contributes an overview immediately followed by its storage pages.
To register real hosts in the private dashboard, install the
[Linux telemetry collector](TELEMETRY.md). The public demo remains fictional.

## Overview

- CPU: current percent and a 12-sample sparkline on a fixed 0–100% scale.
- Memory: used percent, used/total capacity and free capacity.
- Network: current upload and download, **MB/s**, not Mbps or cumulative traffic.
- Host name, status and collection time.

## Disks

- Up to eight mounted volumes per page, four columns and two rows.
- Ring fill represents used percentage; the center shows the number and total capacity.
- Path beneath the ring; used / total capacity at the bottom.
- At 90% or above, the card is inverted with an additional `!` marker.
- More than eight volumes automatically creates additional playlist pages.
- Paths wrap at slash boundaries when possible. Very long paths truncate after
  two lines; full paths remain available in source fixtures.
- Capacities use decimal units: 1000 GB = 1 TB. Collectors will need to normalize
  bytes to these units, or explicitly introduce GiB/TiB consistently.

The Linux collector reports local mounted volumes without duplicate bind
mounts. The [telemetry API](API.md) also accepts snapshots from other collectors.
