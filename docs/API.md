# Dynamic telemetry and discovery

The server list is data, not application configuration. The two host slide types
are reusable templates. Sending a new `serverId` produces a new overview and
`ceil(disks.length / 8)` storage pages on the next manifest fetch.

## Local setup

Copy `apps/web/.env.example` to `apps/web/.env.local`, generate a strong shared
API secret, and set:

```dotenv
OBG_KD_DASHBOARD_ID=default
OBG_KD_API_KEY=your-long-random-secret
OBG_KD_DO_URL=https://your-durable-function.example
OBG_KD_DO_API_KEY=your-separate-service-secret
OBG_KD_PUBLIC_ORIGIN=http://localhost:3000
```

Configure the separate DO Function using [PERSISTENCE.md](PERSISTENCE.md).
Weather/Google credentials belong to that Function; OpenAI/z.ai/Claude
credentials remain on Next.js. See [GOOGLE_CALENDAR.md](GOOGLE_CALENDAR.md),
[WEATHER.md](WEATHER.md), [OPENAI.md](OPENAI.md), [ZAI.md](ZAI.md) and
[CLAUDE.md](CLAUDE.md).

Restart the local app after configuring environment variables. Never publish these
example values as real credentials. Empty DO state has no initial hosts and shows
`Aguardando telemetria`; the other slide kinds remain available. No mock hosts
are injected into private data.

This deployment represents **one dashboard**. Its identity comes from server-side
configuration, never from an untrusted request. The repository interface scopes all
operations by dashboard ID; a shared multi-dashboard authentication/control plane
is not implemented.

## POST /api/telemetry

For real Linux hosts, see the [collector installation guide](TELEMETRY.md).

Requires `Content-Type: application/json` and `X-API-Key` matching `OBG_KD_API_KEY`.

```json
{
  "serverId": "lab-node-01",
  "name": "Lab node",
  "role": "Compute / containers",
  "sampledAt": "2026-12-10T15:41:00Z",
  "cpu": 23,
  "memory": { "usedGB": 12.8, "totalGB": 32 },
  "network": { "upMBps": 2.4, "downMBps": 18 },
  "disks": [
    { "path": "/", "usedGB": 42, "totalGB": 100 },
    { "path": "/data", "usedGB": 3120, "totalGB": 4000 }
  ]
}
```

Replace the example timestamp with the actual collection time (timezone required).
Capacities are decimal GB and network rates are MB/s. This endpoint receives
collected readings; it does not measure hardware itself.

- `serverId`: stable lowercase identifier, max 48 characters (`a-z`, digits, `-`).
- Name may change without changing slide identities.
- Every payload is a **full current snapshot**, including all mounted volumes.
  Removed volumes disappear from the next rendered page; this is not a patch endpoint.
- Missing role defaults to `Servidor`.
- CPU must be 0–100; capacities and rates must be finite/nonnegative; used ≤ total.
- Up to 64 volumes and 128 hosts per dashboard; request body capped at 64 KiB.
- Duplicate volume paths, zero capacities, invalid timestamps and control characters fail.
- Samples over 5 minutes in the future or over 7 days old fail.
- Older/equal sample timestamps return `ignored`; they do not overwrite the latest state
  or append a duplicate CPU point. CPU history retains the latest 12 accepted samples.
- After 60 seconds since receipt, the host is visibly OFFLINE, not deleted.
- Returns 201 (`created`), 200 (`updated`/`ignored`), 400 (invalid), 401/403 (access),
  413 (size), 415 (media type), or 503 (storage/configuration unavailable).

For a local **mock** demonstration, save your write key in a private file and run:

```sh
OBG_KD_BASE_URL=http://127.0.0.1:3108 \
OBG_KD_API_KEY_FILE=/path/to/private-api-key \
bash scripts/send-demo.sh newly-discovered-host
```

Within 15 seconds `/dashboard` should list two new slides, without a rebuild.
The public `/` demo never changes in response to telemetry.
The script submits synthetic values and eight volumes; it is not a real collector.

## Authentication

Every data API endpoint uses the same `OBG_KD_API_KEY` through `X-API-Key`.
This is one shared read/write credential, not a per-sender or read-only key.
Rotating it requires updating collectors and Kindle clients. Missing server
configuration fails closed with 503; invalid/missing request keys return 401.
Do not place keys in URLs, public environment variables, or the public demo.
The sole public exception, `GET /api/oauth/google/callback`, completes an
already-authorized OAuth flow using single-use state and a browser cookie.
See [Google Calendar security](GOOGLE_CALENDAR.md).

`POST /api/oauth/google/start`, `GET /api/oauth/google`, and
`DELETE /api/oauth/google` require the API key. Mutations additionally require an
Origin matching `OBG_KD_PUBLIC_ORIGIN`. Responses never include provider tokens.

## Manifest and images

All GETs require the same API key and return private/no-store.
The private browser viewer sends the key in request headers, not query strings.

The JSON manifest contains `version`, `mode`, `generatedAt`, `refreshSeconds`,
dimensions, and `slides` with stable `id`, title, kind, server reference, page,
duration and relative `image` URL. A host's rename or sort position does not alter
its IDs. Removing disks may remove unnecessary storage pages. No disks = overview only.

The shell client requests `?format=tsv`:

```text
OBG-KINDLE<TAB>1<TAB>800<TAB>600
slide<TAB>servers-lab-node-01<TAB>30<TAB>/api/slides/servers-lab-node-01
slide<TAB>disks-lab-node-01-1<TAB>30<TAB>/api/slides/disks-lab-node-01-1
```

`<TAB>` means an actual tab character. Titles and untrusted labels never become
shell commands. The client accepts only bounded numeric durations, safe IDs, and
same-origin paths matching those IDs. Redirects are not followed.
It refreshes between slides, so an already running 60-second slide may finish
before a newly enrolled server appears. Host slides each last 30 seconds;
more than one disk page extends that host's total display time.

## Storage boundary

`apps/web/lib/repository.ts` defines `TelemetryRepository.list/upsert`.
It calls the authenticated DO Function exclusively. DO transactions preserve
monotonic sample updates and history. No alternate persistence system is selected
on failure. Write failures return 503; unavailable read sources produce explicit
degraded states, never fictional telemetry. Production still needs rate limits,
backups, log retention and deployment/recovery smoke tests.

## Validation

```sh
pnpm test
pnpm build
pnpm test:e2e
```

E2E starts an isolated production server and an authenticated DO test double with temporary credentials, and
tests enrollment, auth, rejected samples, rename, duplicate timestamps, dynamic
pagination, generated PNGs, and the actual shell client including offline cache.
It neither modifies the connected Kindle nor persists test hosts in the preview.
