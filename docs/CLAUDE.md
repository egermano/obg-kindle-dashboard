# Claude plan usage

The `LIMITES DE USO` slide can show the real Claude Code plan quota for Claude.
It displays **percent used and reset time only** — never token counts, costs,
account IDs, OAuth tokens or credentials.

## Data source

`GET https://api.anthropic.com/api/oauth/usage` is the usage endpoint called by
Claude Code's `/usage` command. It is **not part of the official public API**
and is not covered by stability guarantees. The parser reads only the fields it
needs and falls back to fixtures on any unexpected shape. Do not treat the
percentages as a billing source.

The endpoint requires a Claude Code **subscription OAuth access token**, not a
regular Anthropic API key (API keys, Bedrock and Vertex do not expose these
plan windows). Send the request with:

```http
Authorization: Bearer <accessToken>
anthropic-beta: oauth-2025-04-20
User-Agent: claude-code/<version>
```

Legacy responses expose `five_hour` and `seven_day` objects with
`utilization` (0–100) and `resets_at` (ISO-8601). Newer responses also carry a
curated `limits[]` array; the parser prefers the account-wide `session` and
`weekly_all` entries and ignores model-scoped `weekly_scoped` windows. A window
that is absent or unreadable renders as unavailable instead of inventing a
value.

## Configuration

```dotenv
OBG_KD_CLAUDE_ACCESS_TOKEN=...
# Optional label shown in the card header, for example PRO or MAX.
OBG_KD_CLAUDE_PLAN=
```

Copy the access token from the `auth.json`/`.credentials.json` written by Claude
Code (`claudeAiOauth.accessToken`) into the server-side runtime secret and
rotate it before expiry. The serverless slide route cannot read local
credential files. Never expose the token through `NEXT_PUBLIC_*`, the browser,
the Kindle client, URLs, logs or generated slides.

`OBG_KD_CLAUDE_ENABLED=false` disables the provider and always renders fixtures
(the E2E suite uses this). With no token configured, the slide also stays on
fixtures, with no outgoing request.

## Caching and failure behavior

- Direct server-side request for every token slide render; no cache or DO persistence.
- 8-second timeout on the provider call.
- 401/403, HTTP errors, malformed payloads and unavailable windows fall back to
  explicit fixture percentages; no fake data is cached as real provider data.
- Each provider fails independently: an OpenAI, z.ai or Claude outage does not
  hide the other providers' real numbers.
- The slide shows the collection time and plan label, and marks `LIMITE
  ATINGIDO` when either window reaches 100%.
- Authenticated PNG responses remain `private, no-store`.

## Percentage and reset rules

- `utilization` (legacy) and `percent` (newer `limits[]`) are already used
  percentages, not fractions.
- All percentages are rounded and clamped to `0–100`; the limit-reached flag
  uses the raw provider reading.
- `resets_at` accepts ISO-8601 strings (and epoch seconds/milliseconds
  defensively); missing or invalid values render `SEM PREVISÃO`. The weekly row
  shows the local weekday and time.
- `OBG_KD_CLAUDE_PLAN` is only a display label. It is not read from the API
  response.
