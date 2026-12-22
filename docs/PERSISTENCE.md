# Durable Objects persistence

All dashboard state is owned by `DashboardObject` in `apps/durable`.
There are no filesystem, data-bucket or in-memory production persistence adapters.
The Next.js asset bucket is unrelated: it only delivers build assets.

## Runtime boundary

Azion Durable Objects is **Experimental**. The official API requires a named
class exported from the Function's main module. To avoid modifying OpenNext's
generated worker, this repository uses a separate small authenticated Function.
The Next.js backend calls its HTTPS endpoints using `OBG_KD_DO_API_KEY`.
The browser and Kindle never receive that credential or the DO URL.

Each Function installation owns one dashboard. `OBG_KD_DASHBOARD_ID` selects its
object name, never request parameters. Keep the name, Function identity and class
name stable when publishing new code; changing them can select different state.
Use separate Functions/keys for different dashboards. This is not a multi-tenant
control plane.

## Setup through Azion CLI

State is a native **Azion CLI project**, with its own `azion.config.mjs` and
`azion/azion.json`. Use CLI 4.29.0 with API v4. Do not upload a standalone esbuild
bundle or use `azion update function` as a separate deployment path.

1. Run `pnpm install` at the repository root. Validate the actual CLI build with
   `pnpm test:azion`. This runs a fresh local link and two CLI builds in an isolated
   directory without copying `.env` files or existing resource IDs. It checks the
   generated manifest, native import, named class export, outer authentication and
   dispatch, and proves that the CLI rejects an artifact missing the named class.
   The same guard runs inside every CLI build/deploy, before upload. It does
   **not** validate native storage/alarm delivery or publish code.
2. Configure `OBG_KD_STATE=durable-object:DashboardObject` as a non-secret Azion
   runtime variable, plus the runtime secrets from `apps/durable/.env.example`.
   Never commit these values or put them in `azion/args.json`.
3. From **`apps/durable`**, run:

   ```sh
   azion deploy --local --debug
   ```

   The checked-in `azion/azion.json` starts with empty/zero IDs for first
   provisioning. The CLI builds and deploys the Function, Application, Function
   Instance, request rule, Workload and Deployment declared by the State config.
   It produces `.edge/functions/worker.js` and `.edge/manifest.json`, retaining the
   native `azion:durable_objects` import and named `DashboardObject` export.
   No asset bucket/connector is declared. Every data request requires the State key.

   After success, **preserve and commit the CLI-updated `azion/azion.json`**, which
   contains resource IDs, not credentials.
   Never copy Web IDs, reset State metadata to this blank template or run a fresh
   link over an existing installation. If State already exists, synchronize its
   actual identities before deploying; creating another Function selects new state.
   On a fresh checkout lacking metadata, use
   `azion link --name obg-kindle-dashboard-state --preset typescript --package-manager pnpm --auto`
   **only for a genuinely new stack**, then the deploy command above.
4. Configure `OBG_KD_DO_URL` and the matching `OBG_KD_DO_API_KEY` on Next.js.
   Set matching dashboard IDs. Keep web and service API keys distinct.
   Azion variables are account-wide, so the service deliberately uses the different
   variable name `OBG_KD_DO_API_KEY`, not a second value for `OBG_KD_API_KEY`.
5. Make one authenticated manifest/status request. It initializes the object and
   schedules its first alarm immediately. After Google authorization the callback
   also schedules an immediate initial sync.

Missing DO configuration fails closed; data reads render explicit unavailable
states instead of silently switching persistence systems. The public `/` remains
mock-only and works without DO configuration.

For local development, use a separately configured Azion test Function. Unit/E2E
tests use an isolated in-memory test double, not a deployable persistence adapter.
The Azion runtime, alarm delivery and production logs still need a staging smoke
test after an explicitly authorized deployment.

After this initial setup, [the production workflow](DEPLOYMENT.md) runs
`azion deploy --local --debug` in State, then Web. Preflight rejects unprovisioned
or mismatched linked IDs. It must reuse the State Function/object identity and
does not manage runtime/OAuth secrets.

## Data and consistency

- `server:<id>`: accepted telemetry, receipt/sample times and short CPU history.
  A transaction enforces timestamp monotonicity and the 128-host limit.
  At exactly 60 seconds after receipt a host becomes OFFLINE without deletion.
- `weather`: last good provider DTO, last successful update, last attempt/error.
- `agenda`: today's normalized events from all readable calendars, update status
  and partial-failure count. Only necessary display fields are retained.
- `oauth:tokens`: AES-256-GCM encrypted access/refresh token and subject. Encryption
  context includes dashboard identity; the key lives only in a runtime secret.
- `oauth:pending:*`: encrypted expiring authorization state, consumed once.
  Expired attempts are removed on initiation; at most 16 may be pending.
- `sync:*`: execution lease/completion time; safe handling of repeated alarms.

No consumption/quota data or provider fixture is stored in the DO.
The old persistence implementation is removed; no automatic import or remote
deletion of pre-existing data is performed. Collectors repopulate telemetry.

## One recurring alarm

One alarm per dashboard refreshes weather and Google Calendar every 600 seconds.
They start independently in parallel; calendar fan-out is bounded to four at a time.
The next alarm is persisted **before** network requests. Failures retain previous
good data; the UI shows stale/partial/unavailable status. Reads do not call providers.
After midnight, yesterday's events are never presented as today's events.

Requests have 8-second timeouts. Idempotent provider GETs have up to three attempts,
short exponential waits and bounded Retry-After handling. OAuth code exchange and
refresh are not automatically replayed. Long Retry-After values defer work until
the next cycle. Failures before confirming a future alarm are rethrown for
Azion's native retry handling. Failures after scheduling are logged and deferred
to that future tick: repeatedly throwing after `setAlarm` would reset the native
retry counter and risk a retry storm. An unreleased execution lease expires.

DO storage failure, resource exhaustion and platform outages cannot be made
impossible by application code. Monitor missing `sync.finished` events. An
authenticated snapshot request initializes an absent alarm; production operation
must alert if the cadence stops, rather than assume scheduling is infallible.

## Diagnostics

JSON console events include stage, timestamp, requestId/runId, provider, attempt,
HTTP status, duration, counts, sanitized error codes, stack frames and nested causes.
Calendar failures include a stable SHA-256-derived `calendarRef` (first 16 base64url
characters), allowing correlation without logging the calendar ID or name.
The web-to-Function request ID is propagated; `runId` links the scheduled cycle.
Never log headers, request bodies, tokens, OAuth codes, email, calendar names or
event contents. Unknown error messages are deliberately omitted because libraries
may embed credentials. Native runtime stack frames are retained.

Configure Azion log collection/retention for **both Functions**. Alert on
`sync.failed`, missing cadence, `oauth.revocation.failed`, repeated provider
failures and authorization-required status. Log retention/export is an
account-level production setup, not created automatically by this repository.
Exclude/redact the OAuth callback query string in access logs, Data Stream and
proxies: Google necessarily delivers a short-lived authorization code in its URL.
The handler immediately redirects to a clean URL with `Referrer-Policy: no-referrer`.

References:
- https://www.azion.com/en/documentation/platform/durable-objects.md
- https://www.azion.com/en/documentation/devtools/runtime/api-reference/durable-objects.md
- https://www.azion.com/en/documentation/platform/durable-objects/alarms.md
