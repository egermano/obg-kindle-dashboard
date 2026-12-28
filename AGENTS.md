# Project rules

## Environment variables

- Every environment variable **defined by this project** MUST start with `OBG_KD_`.
- The API credential is `OBG_KD_API_KEY`, never bare `API_KEY`.
- The rule applies to backend, browser configuration, collectors, Kindle scripts,
  examples, tests and documentation. Standard inherited operating-system or
  framework variables (e.g. PATH, NODE_ENV) are not project-defined variables.
- Add new variables to the relevant `.env.example` and document their purpose.
- Do not commit secrets or expose server secrets via public/browser environment variables.

## Authentication

- Every non-public API endpoint MUST call the centralized `authorizeApi` guard
  before reading data, parsing payloads or performing any operation.
- Use the `X-API-Key` header, checked against `OBG_KD_API_KEY` on the web API.
  The internal durable Function uses the same guard with `OBG_KD_DO_API_KEY`;
  use a separate variable name because Azion runtime variables are account-wide.
- Missing server configuration fails closed (503); missing/invalid request key is 401.
- All existing API data routes are private, including demo manifests and PNGs.
  The sole public API exception is `/api/oauth/google/callback`: it consumes a
  short-lived single-use state bound to an HttpOnly browser cookie, returns no
  data/tokens and cannot initiate authorization. See `docs/GOOGLE_CALENDAR.md`.
  The studio HTML and static assets are public; any future public API must be
  explicitly justified and documented.
- Never put keys in URLs, logs, committed fixtures or public build-time configuration.
- A single API key grants read/write access. Do not describe it as read-only or scoped.
- `/` is always a public mock-only demo. It MUST NOT fetch manifests, PNGs or
  telemetry from private endpoints or read the live repository, even when real data exists.
- `/dashboard` is the private-data viewer. It must authenticate all data requests.
- Never create an unauthenticated image endpoint as a shortcut for the public demo.
- Open-Meteo requests happen server-side only, with coordinates fixed in server
  configuration. Never derive location from untrusted request input and never
  call external providers from the Kindle or the public demo page.

## Architecture

- Server discovery and disk pagination are data-driven. Never hardcode host IDs in clients.
- `packages/dashboard/src/domain` is React-free and independent of runtime/storage.
- Shared visual primitives belong in `components`; each slide kind has its own directory.
- Slide components receive typed data through props and do not fetch, read environment
  variables, import fixtures, or access storage.
- Register slide kinds in `domain/slide-catalog.ts` and `slides/registry.tsx`.
- Runtime authentication, storage and font loading belong to the web app, not the dashboard package.
- All dashboard persistence lives in Azion Durable Objects (`apps/durable`).
  No filesystem or data-bucket adapter/fallback. See `docs/PERSISTENCE.md`.
  Telemetry is OFFLINE 60 seconds after receipt, retaining values and disk pages.
  Ignore older/duplicate samples atomically without renewing freshness.
- One recurring DO alarm per dashboard refreshes weather and Google Calendar
  every 600 seconds; slides only read persisted results. Preserve last good data
  on failure and label stale/partial/missing states; never persist fixtures.
- Google OAuth requires a verified identity and email. When a Workspace domain
  is configured, verify both `hd` and the exact email domain on the server.
  Persist tokens encrypted in the DO; the encryption
  key and OAuth client secret remain external server secrets. Never log tokens,
  codes, callback query strings, calendar titles, participants or payloads.
- OpenAI plan usage uses the server-side Codex/ChatGPT quota endpoint directly
  on every token slide request, without cache/persistence. Never expose access tokens, account IDs or auth files to the
  browser, Kindle, fixtures, logs or URLs. Fall back to labelled fixtures on failure.
- z.ai plan usage uses the server-side GLM Coding Plan quota endpoint with the raw
  API key in the `Authorization` header, without cache/persistence. Never expose
  the key to the browser, Kindle, fixtures, logs or URLs. Fall back to labelled
  fixtures on failure.
- Claude plan usage uses the server-side Claude Code OAuth usage endpoint with a
  Bearer access token and the required beta header, without cache/persistence.
  Never expose the token to the browser, Kindle, fixtures, logs or URLs. Fall
  back to labelled fixtures on failure.
- The usage slide renders 2, 3 or 4 provider cards inside the 800 × 600 frame.
- Preserve 800 × 600 landscape output, BlockFrame visual rules, and 30-second host slides.

## Validation

Run `pnpm test`, `pnpm typecheck`, `pnpm build`, `pnpm test:e2e` and the Kindle
shell syntax check after relevant changes. Do not change connected Kindle files
or deploy to Azion without a corresponding user request.
