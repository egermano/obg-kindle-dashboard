# z.ai plan usage

The `LIMITES DE USO` slide can show the real GLM Coding Plan quota for z.ai.
It displays **percent used and reset time only** — never token counts, costs,
API keys, account IDs or credentials.

## Data source

`GET https://api.z.ai/api/monitor/usage/quota/limit` is the quota endpoint used
by z.ai's own coding plugins and the GLM usage dashboard. It returns an envelope
with `data.level` (the plan tier) and `data.limits[]` entries carrying the two
Coding Plan windows:

| Entry | Window |
| --- | --- |
| `TOKENS_LIMIT` or `CREDIT_LIMIT`, `unit=3`, `number=5` | 5-hour window |
| `TOKENS_LIMIT` or `CREDIT_LIMIT`, `unit=6`, `number=1` | weekly window |

`TIME_LIMIT` is the monthly MCP/tool allowance, not a token window, so this
slide ignores it. The endpoint is **not part of the official public API** and is
not covered by stability guarantees. The parser reads only the fields it needs
and falls back to fixtures on any unexpected shape. Do not treat the
percentages as a billing source.

`CREDIT_LIMIT` (newer credit-based plans) and `TOKENS_LIMIT` (legacy token
plans) are equivalent for this slide. Windows are matched by `type + unit +
number`, never by array position; z.ai may reorder entries, and some plans omit
the weekly window entirely. A missing window renders as unavailable instead of
inventing a value.

## Configuration

```dotenv
OBG_KD_ZAI_API_KEY=...
```

`OBG_KD_ZAI_ENABLED=false` disables the provider and always renders fixtures
(the E2E suite uses this). With no key configured, the slide also stays on
fixtures, with no outgoing request.

The quota endpoint expects the **raw API key** in the `Authorization` header,
without a `Bearer` prefix. The key is read on the server only. Never expose it
through `NEXT_PUBLIC_*`, the browser, the Kindle client, URLs, logs or generated
slides. This integration supports the international `api.z.ai` host.

## Caching and failure behavior

- Direct server-side request for every token slide render; no cache or DO persistence.
- 8-second timeout on the provider call.
- 401/403, HTTP errors, `success: false`, malformed payloads and unavailable
  windows fall back to explicit fixture percentages; no fake data is cached as
  real provider data.
- Each provider fails independently: an OpenAI outage does not hide real z.ai
  numbers, and vice versa.
- The slide shows the collection time and plan tier, and marks `LIMITE
  ATINGIDO` when either window reaches 100%.
- Authenticated PNG responses remain `private, no-store`.

## Percentage and reset rules

- `percentage` is already the used percentage. When it is absent, the parser
  computes it from `currentValue`/`usage` (and `remaining` when present) only
  if the denominator is positive; otherwise the window is unavailable.
- All percentages are clamped to `0–100`.
- `nextResetTime` is epoch milliseconds; missing or invalid values render
  `SEM PREVISÃO`. The weekly row shows the local weekday and time.
- Plan labels come from `data.level` (`LITE`, `PRO`, `MAX`, ...) with
  compatibility fallbacks for older response shapes.
