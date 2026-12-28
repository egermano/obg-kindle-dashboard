# obg-kindle-dashboard

An open-source, self-hostable dashboard for repurposed e-ink Kindles.
The server renders images; the Kindle displays them. No browser or JavaScript runtime is required on the device.

**Status: prototype with locally tested DO integration. Native Azion execution,
alarm delivery and the physical Kindle still need deployment validation.**

![Kindle mockup cycling through the dashboard slides](docs/assets/kindle-demo.gif)

*Demo GIF, sped up for illustration: on a real device each slide stays 30–60 seconds.*

## Start

Requires Node.js 22+ and pnpm 10.
Building State (`pnpm build`) and running `pnpm test:azion` also require Azion CLI
4.29.0 configured for API v4; neither command deploys resources.

```sh
pnpm install
pnpm dev
```

Open http://localhost:3000. Select slides, start/pause rotation, advance manually,
or open the original landscape 800 × 600 PNG. All values, including the clock/date,
always use fictional fixtures on `/`. That public page never reads live telemetry.
Use `/dashboard` and enter your API key to view private images and discovered hosts.
The private dashboard requires the Durable Objects Function described in
[persistence setup](docs/PERSISTENCE.md). Weather and Google Calendar are refreshed
by one recurring 10-minute alarm; slides only read the saved data.
Connect all readable calendars at `/settings/calendar` using an `@egermano.com`
Workspace account. OpenAI/z.ai/Claude usage is fetched directly on each token slide request.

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
| `apps/durable` | Native Azion DO Function: persistent state, alarms and Google OAuth |
| `packages/dashboard` | Shared slide components, playlist, types and fixtures |
| `apps/kindle` | POSIX shell client prototype; no Node.js on the Kindle |
| `tests` | Configuration and contract tests |

## Topology and data flow

**The current design uses two separately deployed services, not one application
per slide or per server.** For one dashboard, the intended Azion topology is:

| Resource | Web service | State service | Total |
| --- | --- | --- | --- |
| Workload | Public dashboard entry point | Authenticated backend entry point | **2** |
| Application | Web routing, static assets and Function Instance | State routing and Function Instance | **2** |
| Function | Next.js adapted by OpenNext | Native handler exporting `DashboardObject` | **2** |
| Function Instance | One attached to the web Application | One attached to the state Application | **2** |
| Active Deployment | One connecting the web Workload to its Application | One connecting the state Workload to its Application | **2** |
| Durable Object | None | One named object for `OBG_KD_DASHBOARD_ID` | **1 per dashboard** |
| Recurring alarm | None | One per object, every 10 minutes | **1 per dashboard** |
| Asset bucket / connector | Used by the existing Next.js deployment | Not needed | **1 / 1** |

These are the resources required by this design, **not an inventory of what
already exists in your Azion account**. `apps/web/azion.config.mjs` currently
declares the web stack; `apps/durable/azion.config.mjs` declares State.
Both stacks require initial provisioning through the CLI.
After that, [the production workflow](docs/DEPLOYMENT.md) updates State and Web
on pushes to `main`, reusing the existing resource IDs.

```mermaid
flowchart TB
    browser["Browser"]
    kindle["Kindle"]
    collectors["Telemetry collectors"]

    subgraph web["Azion: web service"]
        webWorkload["Web Workload<br/>HTTPS entry point"]
        webApplication["Web Application"]
        webFunction["Web Function<br/>Next.js + OpenNext"]
        assets["Static assets<br/>bucket + connector"]
        webWorkload --> webApplication
        webApplication --> webFunction
        webApplication --> assets
    end

    subgraph state["Azion: state service"]
        stateWorkload["State Workload"]
        stateApplication["State Application"]
        stateFunction["State Function<br/>native Azion handler"]
        stateWorkload --> stateApplication --> stateFunction

        subgraph object["DashboardObject: one DO per dashboard"]
            data[("DO storage<br/>telemetry, weather, agenda<br/>encrypted OAuth tokens")]
            alarm["DO alarm<br/>every 10 minutes"]
        end

        stateFunction -->|"OBG_KD_STATE binding<br/>getByName(dashboardId)"| data
    end

    browser -->|"UI and authenticated private APIs"| webWorkload
    kindle -->|"Authenticated manifest and PNG downloads"| webWorkload
    collectors -->|"Authenticated POST /api/telemetry"| webWorkload
    webFunction -->|"HTTPS + X-API-Key<br/>OBG_KD_DO_API_KEY"| stateWorkload

    data -->|"Initialize or restore schedule"| alarm
    alarm -->|"Scheduled refresh"| providers["Open-Meteo + Google Calendar"]
    providers -->|"Validated results"| data

    webFunction -->|"Direct request on each token slide"| quotas["OpenAI / z.ai / Claude<br/>no cache or persistence"]
```

- A **Workload** is the entry point/domain. Its Deployment selects an
  **Application**, whose rules invoke a **Function Instance** of a Function.
- The **DO is not a third Application, Workload or Function**. `DashboardObject`
  is a class exported by the native state Function. The binding
  `OBG_KD_STATE=durable-object:DashboardObject` gives that Function a namespace;
  the configured dashboard ID selects the object.
- All hosts, weather, calendar events and encrypted Google OAuth tokens for this
  dashboard share that object. Adding hosts or agenda pages does not create more
  Applications, Workloads, Functions or alarms.
- `apps/kindle` runs on the device. `packages/dashboard` is a shared rendering
  library bundled into the web service. Neither is another Azion application.
- The state endpoint is **authenticated, not network-private**: it is reachable
  over HTTPS, but every request requires the server-to-server key. Browser and
  Kindle clients use only the web endpoint and never receive that key.
- Two services are an integration choice to keep the native DO class out of
  OpenNext's generated worker, not a requirement that every DO have its own
  Workload. A shared routing setup would be a different deployment design; it is
  not configured here.

### What happens at runtime

| Flow | Execution |
| --- | --- |
| Public `/` demo | Renders fixtures only; never reads the DO or private APIs. |
| Telemetry | Collector POST → web API validates its API key/payload → state service authenticates the backend → DO transaction saves the sample. Hosts become OFFLINE after 60 seconds without receipt, retaining their last data. |
| Weather and agenda | The DO alarm calls their providers every 10 minutes and persists valid results. Opening a slide reads the DO; it does not call these providers. |
| Google OAuth | Browser starts through the authenticated web API → Google consent → callback on the **web domain** → state service exchanges/verifies authorization and encrypts tokens in the DO. The alarm refreshes access tokens as needed. |
| Manifest and PNGs | The web service reads state, builds the host/agenda pagination and renders 800 × 600 PNGs. Kindle downloads the authenticated manifest and images; no provider calls run on the device. |
| Consumption slide | The web service queries OpenAI, z.ai and Claude directly on every request, without persisting or caching their quota data. A DO outage does not block this slide. |

The first authenticated manifest/status request initializes an absent alarm.
Successful Google authorization also requests an immediate initial synchronization.
After initialization the alarm recurs without an open browser or a slide request;
it is not a separate cron service.

Provider failures are isolated and preserve last good weather/calendar data.
The slides distinguish stale, partial, empty and unavailable states. Yesterday's
events are never shown as today's events. Correlated `requestId`/`runId` logs
trace requests and scheduled runs without recording credentials or event contents.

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
one disk page per mock host (Atlas, Orion, Vega), and **usage limits** for
OpenAI, z.ai and Claude. OpenAI can use the real Codex/ChatGPT plan quota when
`OBG_KD_OPENAI_*` is configured; z.ai can use the real GLM Coding Plan quota when
`OBG_KD_ZAI_API_KEY` is set; Claude can use the real Claude Code plan quota when
`OBG_KD_CLAUDE_ACCESS_TOKEN` is set; otherwise each stays fictional. The usage
slide adapts to two, three or four providers (wide cards, compact columns or a
compact 2×2 grid). Each provider shows used percentages for a five-hour and a
weekly window, with reset times. These are not token counts or monetary costs.

## Dynamic API

Telemetry persists exclusively in Durable Objects, with transactional updates.
After 60 seconds without receipt, hosts remain visible as OFFLINE.
Configure `OBG_KD_DO_URL` and `OBG_KD_DO_API_KEY`; see
[Durable Objects setup](docs/PERSISTENCE.md). There is no alternate data adapter.

- `GET /api/manifest`: versioned playlist, image size and relative image URLs.
- `GET /api/manifest?format=tsv`: equivalent machine playlist for the POSIX shell client.
- `POST /api/telemetry`: authenticated create/update using stable `serverId`.
- `GET /api/slides/{id}`: PNG for any ID currently in the manifest.
- Unknown slide IDs return 404.

All data API routes, including every slide GET, require `X-API-Key` matching
`OBG_KD_API_KEY`. Copy `apps/web/.env.example` to `apps/web/.env.local` and set a
strong secret. Missing configuration returns 503; an absent/incorrect key returns 401.
Enter the key in `/dashboard`; it remains only in tab memory. This single key
grants both read and write access. Responses use private/no-store caching.
The public `/` demo renders fixtures directly, without making private API calls.

The OAuth callback is an explicitly documented public exception protected by
one-time state, PKCE and an HttpOnly browser cookie. It never returns private data.
See [API details](docs/API.md), including authentication and a
demo sender. The UI refreshes the manifest every 15 seconds without a page reload.

## Kindle client

See the [Kindle Touch setup and continuous-use guide](docs/KINDLE.md). To add
real hosts to the private dashboard, see the [Linux telemetry collector](docs/TELEMETRY.md).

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

## Deployment on Azion

### Automatic deployment after merge

`.github/workflows/deploy.yml` runs on pushes to `main` (including merges) and
supports a manual run from `main`. After validation/tests it builds and deploys
State with `azion deploy --local --debug`, checks its DO binding, then builds and
deploys Web with the same CLI command. Local E2E tests reuse that generated
Next.js build after publication, followed by live manifest/PNG checks.
Production releases cannot run concurrently.

Create the GitHub **`production`** environment and configure its three secrets
and three variables as listed in [the deployment guide](docs/DEPLOYMENT.md).
Initial CLI provisioning/runtime-secret setup remains an operator action. The workflow updates
existing resources, does not recreate the DO and does not automatically roll back
a partially completed State → Web release.

### Two releases, with the state service deployed first

Suggested names below describe the target layout; the state name/domain is not
pre-provisioned by this repository:

| Stack | Application / Workload / Function name | Address |
| --- | --- | --- |
| Web | `obg-kindle-dashboard` | `https://obg-kindle-dashboard.azion.app` in the existing web configuration |
| State | `obg-kindle-dashboard-state` | Use its assigned HTTPS Workload address as `OBG_KD_DO_URL` |

There are two HTTPS entry points, but **a second custom domain/DNS record is not
required** if the state service uses its assigned Workload address. Use a dedicated
origin, without a path prefix, for `OBG_KD_DO_URL`; the client addresses `/snapshot`,
`/servers`, `/telemetry` and `/oauth/*` on that origin.

1. **Validate sources**, from the repository root (Azion CLI 4.29.0 required):

   ```sh
   pnpm install
   pnpm test
   pnpm typecheck
   pnpm --filter @obg/kindle check
   pnpm test:azion
   ```

   `test:azion` exercises fresh local linking, real CLI builds and the resulting
   State module in isolation, without publishing or loading project secrets.
   It does not validate native storage/alarm delivery. Do not pre-build either
   service for deployment: each CLI deploy owns its full build. Local development
   can still use `pnpm build` followed by `pnpm test:e2e` independently of a release.

2. **Provision and publish the state stack**, following
   [the DO setup guide](docs/PERSISTENCE.md):
   - Configure the binding `OBG_KD_STATE=durable-object:DashboardObject`.
   - Configure the variables in `apps/durable/.env.example` and obtain its HTTPS URL.
   - Do not add public response caching or an asset bucket to this service.

   From `apps/durable`, run:

   ```sh
   azion deploy --local --debug
   ```

   State has its own native `azion.config.mjs` and initialized `azion/azion.json`.
   The CLI builds `.edge/functions/worker.js` and provisions its declared topology,
   preserving `DashboardObject`. After the first successful deploy, **commit the
   CLI-updated State metadata with its assigned resource IDs** before enabling CI.
   Never reset those IDs or copy the Web IDs: State must retain the same Function.
   CI refuses empty/unprovisioned State metadata and updates the existing stack.

3. **Configure the web service**, using `apps/web/.env.example`. Set
   `OBG_KD_DO_URL` to the state origin and supply its matching
   `OBG_KD_DO_API_KEY`. Set `OBG_KD_PUBLIC_ORIGIN` to the web origin, without a
   trailing slash.

4. **Build and publish the web stack in one CLI command**. From `apps/web`,
   using the already linked target and reviewing its deployment configuration:

   ```sh
   azion deploy --local --debug
   ```

   These are deployment instructions, not commands run automatically by an agent.
   The adapter generates `.open-next/`, `.edge/` and the deployment manifest.
   The existing asset bucket/connector serves static files only; dashboard state
   stays in the DO. Keep `/api/*` outside public caching/static delivery rules and
   honor `private, no-store` on all authenticated responses.
   Do not pre-build either artifact or use build-skipping flags: the CLI owns
   each complete build, deployment and (Web only) static-asset upload.

5. **Initialize and verify the deployed system**:
   - Run `pnpm test:e2e` from the repository root, reusing the Next.js output
     generated by the CLI. These isolated tests use a DO test double; because they
     run after publication, they detect failures rather than gate that publication.
   - Open `/dashboard` with the web API key, triggering the first manifest/status
     reads and initial alarm.
   - Connect Google at `/settings/calendar`. Its registered redirect URI is on
     the **web** domain: `/api/oauth/google/callback`, never the state domain.
   - Send telemetry and verify discovered hosts, OFFLINE status, agenda pagination
     and landscape PNGs.
   - Observe the initial sync and another cycle after 10 minutes with no browser
     open. Check both Functions' logs and test provider/authorization failures.

### Configuration ownership

| Variable | Consumed by | Purpose |
| --- | --- | --- |
| `OBG_KD_API_KEY` | Web | Shared read/write API key used by collectors, the private viewer and Kindle |
| `OBG_KD_DO_API_KEY` | Web and state | Separate server-to-server read/write credential; never sent to browser/Kindle |
| `OBG_KD_DO_URL` | Web | State service HTTPS origin |
| `OBG_KD_DASHBOARD_ID` | Both | Stable object name and encryption context |
| `OBG_KD_PUBLIC_ORIGIN` | Web | Exact origin for OAuth initiation/disconnection checks |
| `OBG_KD_STATE` | State | Non-secret native DO class binding |
| `OBG_KD_GOOGLE_*`, `OBG_KD_OAUTH_ENCRYPTION_KEY` | State | OAuth configuration and external encryption key |
| `OBG_KD_WEATHER_ENABLED` | State | Enable/disable scheduled weather requests |
| `OBG_KD_OPENAI_*`, `OBG_KD_ZAI_*`, `OBG_KD_CLAUDE_*` | Web | Direct consumption-provider credentials/settings |

Azion runtime variables are account-wide: "consumed by" describes code usage,
not secret isolation between Functions. Distinct API-key names prevent the web
and state credentials from colliding. Keep secrets in runtime configuration,
never URLs, source control or public/browser build variables.

### Updates and operational limits

Web-only changes deploy the web stack; state/alarm/provider changes deploy the
state Function. Coordinate both releases when changing their HTTP contract.
Redeploy the existing state Function rather than deleting/recreating it: keep its
identity, class name and dashboard ID stable to preserve access to existing data.
A normal web release does not recreate the DO.

Durable Objects is currently **Experimental**. Deployment is not yet validated
against the native runtime. Configure log collection, retention and cadence/error
alerts for both Functions; these account-level settings are not automated here.
An OAuth app configured as **External / Testing** receives Calendar refresh tokens
that expire after seven days; plan its audience/publishing setup before relying
on unattended long-term operation. The server still enforces `@egermano.com`.

Remaining validation:

1. Verify deployed landscape PNG generation (800 × 600, including fonts/WASM).
2. Configure and smoke-test the separate Durable Objects Function and Google OAuth.
3. Add distributed rate limits, history retention, key management UI and durable recovery.
4. Verify alarm cadence, log collection/retention, recovery and private/no-store policy.
5. Validate HTTPS and display support on the actual Kindle.
6. Add kiosk start/stop, touch navigation, power management, then opt-in autostart.

No Amazon firmware modifications are part of this repository.

See [package architecture](docs/ARCHITECTURE.md), [weather synchronization](docs/WEATHER.md),
[Google Calendar](docs/GOOGLE_CALENDAR.md),
[OpenAI plan usage](docs/OPENAI.md), [z.ai plan usage](docs/ZAI.md) and
[Claude plan usage](docs/CLAUDE.md).

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). MIT licensed. No third-party analytics.
