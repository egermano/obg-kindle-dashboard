# OpenAI plan usage

The `LIMITES DE USO` slide can show the real ChatGPT/Codex plan quota for
OpenAI. It displays **percent used and reset time only** — never token counts,
costs, email, account ID or credentials.

## Data source

`GET https://chatgpt.com/backend-api/wham/usage` is the quota endpoint polled by
the official Codex client. It returns the 5-hour and 7-day windows with
`used_percent`, `reset_at` and `limit_window_seconds`, plus the plan type.

This endpoint is **not part of the official OpenAI Platform API** and is not
covered by its stability guarantees. The parser reads only the documented-in-code
fields it needs and falls back to fixtures on any unexpected shape. Do not treat
the percentages as a billing source.

The official Platform API alternative is `GET /v1/organization/usage/completions`
with an Admin API key. It returns token counts for API-platform usage, not the
ChatGPT plan windows shown on this slide, so it is not used here.

## Configuration

Server-side secrets (the edge slide route cannot read local files):

```dotenv
OBG_KD_OPENAI_ACCESS_TOKEN=...
OBG_KD_OPENAI_ACCOUNT_ID=...
```

Copy them from the `auth.json` written by `codex login` and rotate after expiry
or revocation. The removed `OBG_KD_OPENAI_AUTH_FILE` file path no longer works:
reading local files is incompatible with the serverless runtime.

`OBG_KD_OPENAI_ENABLED=false` disables the provider and always renders fixtures
(the E2E suite uses this). With no credential configured, the slide also stays
on fixtures, with no outgoing request.

Never expose these values through `NEXT_PUBLIC_*`, the browser, the Kindle client,
URLs, logs or generated slides. The auth file is read on the server only.

## Credential lifetime and refresh

Codex access tokens are long-lived but expire. **Do not put the rotating refresh
token in a static environment variable**: OpenAI rotates refresh tokens, and
reusing an old one can invalidate the login. The local auth-file mode lets the
Codex CLI own that rotation and write the updated file. For Azion, rotate the
access-token secret before expiry; automatic refresh is intentionally not implemented.

## Caching and failure behavior

- Direct server-side request for every token slide render; no cache or DO persistence.
- 8-second timeout on the provider call.
- 401/403, malformed payloads and unavailable windows fall back to explicit
  fixture percentages explicitly labelled as demo data.
- The slide shows the collection time and plan, and marks `LIMITE ATINGIDO`
  when the quota is exhausted.
- Authenticated PNG responses remain `private, no-store`.

## Window rules

Windows are classified by `limit_window_seconds`:

| Duration | Meaning |
| --- | --- |
| `18000` | 5-hour window |
| `604800` | 7-day / weekly window |

Slot position is only a fallback for older payloads without durations. Weekly-only
plans render the 5-hour row as unavailable rather than inventing a value; all
percentages are clamped to `0–100`.
