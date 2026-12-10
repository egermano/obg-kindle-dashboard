# obg-kindle-dashboard

An open-source, self-hostable dashboard for repurposed e-ink Kindles.
The server renders images; the Kindle displays them. No browser or JavaScript runtime is required on the device.

**Status: local mock prototype. Not deployed, not installed on a Kindle, not production-ready.**

## Start

Requires Node.js 22+ and pnpm 10.

```sh
pnpm install
pnpm dev
```

Open http://localhost:3000. Select slides, start/pause rotation, advance manually,
or open the original landscape 800 × 600 PNG. All values, including the clock/date,
are frozen fictional fixtures to keep previews reproducible.

```sh
pnpm test
pnpm typecheck
pnpm build
pnpm --filter @obg/kindle check
```

## Workspace

| Location | Purpose |
| --- | --- |
| `apps/web` | Next.js App Router studio and PNG / manifest endpoints |
| `packages/dashboard` | Shared slide components, playlist, types and fixtures |
| `apps/kindle` | POSIX shell client prototype; no Node.js on the Kindle |
| `tests` | Configuration and contract tests |

## Customize your dashboard

Slides use an e-ink adaptation of the supplied **BlockFrame** reference:
heavy Inter display type, Space Grotesk labels, square framed blocks, 4px/8px
border-shadow pairs, tilted badges and stripe decorations. Pastel grounds become
grayscale surfaces for Kindle. Fonts are bundled locally with their license notices;
rendering never needs Google Fonts at request time. See [design notes](docs/DESIGN.md).

1. Edit `packages/dashboard/src/config.ts`: title, timezone, mock data, order and duration.
2. Edit `packages/dashboard/src/slides.tsx`: shared image layouts using inline flexbox styles.
3. To add a slide, extend `slideIds`, the playlist, the component and the tests.
4. Keep high contrast and large text. Preview at actual device dimensions.
5. Do not place personal data or secrets in committed fixtures.

The sample playlist has nine slides: clock/weather, appointments, one overview and
one disk page per mock host (Atlas, Orion, Vega), and **OpenAI / z.ai**
usage limits. It does not connect to these providers or imply verified subscription-quota
support. Each provider shows fictional used percentages for a five-hour and a weekly
window, with fictional reset times. These are not token counts or monetary costs.

## Read-only demo API

- `GET /api/manifest`: versioned playlist, image size and relative image URLs.
- `GET /api/slides/weather` (also `agenda`, `servers`, `tokens`): PNG.
- Unknown slide IDs return 404.

These routes are public and serve **only demo data**. There is no ingestion endpoint,
authentication, SQL persistence, or real provider integration yet. Never expose private
metrics through these endpoints before adding device authentication and an appropriate
private cache policy.

## Kindle client

`apps/kindle/dashboard.sh` is a manually launched prototype, **not an installer**.
It downloads the sample playlist PNGs, validates their signatures, caches them, and calls a
user-supplied `DISPLAY_COMMAND` executable with the image path.
It does not bundle a display binary, alter power settings, disable the Amazon UI,
handle touch, or install automatic startup. Device-side rendering, power lifecycle
and HTTPS compatibility still need testing on the D01200.

Configuration: `BASE_URL`, `DISPLAY_COMMAND`, optional `STATE_DIR`, `INTERVAL` (seconds), `SLIDES` (space-separated IDs),
and `READ_TOKEN_FILE`. HTTP is disabled unless `ALLOW_INSECURE_HTTP=1` is explicitly set
for local testing. No TLS verification bypass is provided. Do not put cloud write keys
on the Kindle. Stop with Ctrl+C / TERM. A crash may leave `.lock`; remove that directory
only after confirming there is no running instance.

The prototype defaults to the demo playlist; override `SLIDES` when customizing hosts.
Remote-manifest parsing is future work.
Do not run while KOReader is open or USB storage mode is active.
Keep remote recovery available before testing kiosk or automatic startup.

## Azion / OpenNext direction

Next.js + the Azion OpenNext adapter is the intended deployment target, **not validated
in this prototype**. The adapter, cloud credentials and resources are intentionally not
configured yet. Next steps:

1. Verify deployed landscape PNG generation (800 × 600, including fonts/WASM) with the current adapter.
2. Test SQL reads and writes in the deployed runtime.
3. Add authenticated ingestion with one revocable key per sender, payload validation,
   rate limits, retention and replay/idempotency handling.
4. Add separate read-only device credentials and private caching.
5. Validate HTTPS and display support on the actual Kindle.
6. Add kiosk start/stop, touch navigation, power management, then opt-in autostart.

No Amazon firmware modifications are part of this repository.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). MIT licensed. No telemetry.
