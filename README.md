# obg-kindle-dashboard

An open-source, self-hostable dashboard for repurposed e-ink Kindles.
The server renders images; the Kindle displays them. No browser or JavaScript runtime is required on the device.

**Status: local dynamic-telemetry prototype. Not deployed, not installed on a Kindle, not production-ready.**

![Kindle mockup cycling through the dashboard slides](docs/assets/kindle-demo.gif)

*Demo GIF, sped up for illustration: on a real device each slide stays 30–60 seconds.*

## Start

Requires Node.js 22+ and pnpm 10.

```sh
pnpm install
pnpm dev
```

Open http://localhost:3000. Select slides, start/pause rotation, advance manually,
or open the original landscape 800 × 600 PNG. All values, including the clock/date,
always use fictional fixtures on `/`. That public page never reads live telemetry.
Use `/dashboard` and enter your API key to view private images and discovered hosts.
The private weather slide uses Open-Meteo (São Paulo), with a live clock and
12-hour data-cache revalidation; calendar and provider limits remain mocked.

```sh
pnpm test
pnpm typecheck
pnpm build
pnpm test:e2e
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

1. Edit `src/settings.ts`, `src/fixtures/mock.ts` and `src/domain/slide-catalog.ts` in the dashboard package for settings, fixtures and durations.
2. Edit `packages/dashboard/src/slides/<kind>/`: each slide is isolated and receives typed data through props.
3. To add a new slide *type*, extend the playlist builder, component and tests.
   To add a *server*, just send telemetry: no source edits or deployments are needed.
4. Keep high contrast and large text. Preview at actual device dimensions.
5. Do not place personal data or secrets in committed fixtures.

The sample playlist has nine slides: clock/weather, appointments, one overview and
one disk page per mock host (Atlas, Orion, Vega), and **OpenAI / z.ai**
usage limits. It does not connect to these providers or imply verified subscription-quota
support. Each provider shows fictional used percentages for a five-hour and a weekly
window, with fictional reset times. These are not token counts or monetary costs.

## Dynamic API

- `GET /api/manifest`: versioned playlist, image size and relative image URLs.
- `GET /api/manifest?format=tsv`: equivalent machine playlist for the POSIX shell client.
- `POST /api/telemetry`: authenticated create/update using stable `serverId`.
- `GET /api/slides/{id}`: PNG for any ID currently in the manifest.
- Unknown slide IDs return 404.

All API routes, including every slide GET, require `X-API-Key` matching
`OBG_KD_API_KEY`. Copy `apps/web/.env.example` to `apps/web/.env.local` and set a
strong secret. Missing configuration returns 503; an absent/incorrect key returns 401.
Enter the key in `/dashboard`; it remains only in tab memory. This single key
grants both read and write access. Responses use private/no-store caching.
The public `/` demo renders fixtures directly, without making private API calls.

Hosts and samples are persisted by the **local JSON adapter**, not SQL yet.
See [API and storage details](docs/API.md), including authentication and a
demo sender. The UI refreshes the manifest every 15 seconds without a page reload.

## Kindle client

`apps/kindle/dashboard.sh` is a manually launched prototype, **not an installer**.
It refreshes the remote manifest between slides, downloads the current PNGs,
validates signatures and landscape dimensions, caches them, and calls a
user-supplied `DISPLAY_COMMAND` executable with the image path.
It does not bundle a display binary, alter power settings, disable the Amazon UI,
handle touch, or install automatic startup. Device-side rendering, power lifecycle
and HTTPS compatibility still need testing on the D01200.

Configuration: `OBG_KD_BASE_URL`, `OBG_KD_DISPLAY_COMMAND`, optional `OBG_KD_STATE_DIR`,
`OBG_KD_RETRY_SECONDS` and `OBG_KD_API_KEY_FILE`.
Slide durations come from the API: 30s per server slide, 60s for other slides.
HTTP is disabled unless `OBG_KD_ALLOW_INSECURE_HTTP=1` is explicitly set
for local testing. No TLS verification bypass is provided. Do not put Azion management credentials
on the Kindle. Stop with Ctrl+C / TERM. A crash may leave `.lock`; remove that directory
only after confirming there is no running instance.

No server list or slide URLs are hardcoded in the client. Manifest entries are
validated and constrained to same-origin image paths before use. Failed requests
retain the last valid playlist and cached images; a cold offline start requires
an already populated cache. `sh apps/kindle/dashboard.sh --once` runs one cycle
without the inter-slide wait, for diagnostics.
Do not run while KOReader is open or USB storage mode is active.
Keep remote recovery available before testing kiosk or automatic startup.

## Azion / OpenNext

The OpenNext adapter builds locally and the workload is configured for
`obg-kindle-dashboard.azion.app` (`apps/web/azion.config.mjs`). **Deployment is not
performed automatically**, and the edge runtime, SQL repository and generated PNGs
are not yet validated remotely.

Build from `apps/web` (pnpm is required because the monorepo uses `workspace:*`):

```bash
pnpm exec azion build
```

The adapter writes `.open-next/`, `.edge/` and the deployment manifest under
`apps/web/.edge/` (ignored by git). Set `OBG_KD_API_KEY` and any `OBG_KD_WEATHER_*`
variables as server-side secrets in the Azion workload before exposing the domain.
The JSON telemetry repository remains local-only; use one persistent instance
locally or add the SQL adapter before relying on writes from multiple edge instances.

Remaining work:

1. Verify deployed landscape PNG generation (800 × 600, including fonts/WASM).
2. Replace `TelemetryRepository`'s JSON adapter with an Azion SQL adapter.
3. Add distributed rate limits, history retention, key management UI and durable recovery.
4. Verify the 12-hour weather cache and private cache policy on edge instances.
5. Validate HTTPS and display support on the actual Kindle.
6. Add kiosk start/stop, touch navigation, power management, then opt-in autostart.

No Amazon firmware modifications are part of this repository.

See [package architecture](docs/ARCHITECTURE.md) and [weather cache](docs/WEATHER.md).

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). MIT licensed. No third-party analytics.
