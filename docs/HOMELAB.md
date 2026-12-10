# Homelab slides

Each host contributes an overview immediately followed by its storage pages.
Add or edit hosts under `mock.servers` in `packages/dashboard/src/config.ts`.

## Overview

- CPU: current percent and a 12-sample sparkline on a fixed 0–100% scale.
- Memory: used percent, used/total capacity and free capacity.
- Network: current upload and download, **MB/s**, not Mbps or cumulative traffic.
- Host name, status and demo collection time. All readings remain fictional.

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

The data source should report mounted volumes once, without duplicate container
bind mounts. No real collection or provider credentials are implemented yet.
