# Google Calendar

## Google Cloud setup

1. In a Google Cloud project owned by your Workspace organization, enable
   **Google Calendar API**.
2. Configure Google Auth Platform branding and an **Internal** audience.
3. Create an OAuth client of type **Web application**.
4. Register the exact web callback:
   `https://your-dashboard.example/api/oauth/google/callback`.
   For local testing use `http://localhost:3000/api/oauth/google/callback`.
5. Set the client ID/secret and that exact URI on the durable Function, along with
   a base64-encoded random 32-byte encryption key. Keep the encryption key outside
   the DO. Back it up securely; replacing it requires reconnecting Google.
6. Set `OBG_KD_PUBLIC_ORIGIN` on Next.js to its exact origin, without a trailing
   slash. Open `/settings/calendar`, validate the dashboard API key, and connect.

Never paste real credentials into issues, fixtures, chat or committed examples.

## Permissions and identity

Requested scopes:
- `openid email`
- `https://www.googleapis.com/auth/calendar.events.readonly`
- `https://www.googleapis.com/auth/calendar.calendarlist.readonly`

The calendar-list scope is necessary to discover all subscribed calendars rather
than hardcoding one ID. Hidden calendars with reader-or-higher access are included.
Calendars with only free/busy access are not readable event calendars and are not
queried. OAuth does not grant access to arbitrary calendars in the domain.

Google's ID token is verified with `jose` against Google's JWKs, RS256, expected
issuer/audience, expiration and nonce. The application requires both the exact
Workspace claim `hd=egermano.com` and a verified email in that exact domain.
The `hd` authorization URL parameter is a UI hint, **not** the access check.

Connecting requires the existing dashboard read/write API key and same-origin
POST. A domain member without that key cannot overwrite the dashboard connection.
OAuth is for connecting a data provider, not a replacement for dashboard API auth.

The callback is the **sole public API exception**: Google cannot attach the API
key. It only completes a previously authorized flow with expiring one-time state,
PKCE S256, nonce and an HttpOnly SameSite=Lax browser cookie (Secure on HTTPS).
It never returns OAuth credentials or private data.

## Display and recovery

Only today in `America/Sao_Paulo`, including multi-day events intersecting today.
Recurrences are expanded, cancelled events excluded, and every source is paginated.
Each event keeps calendar ID/name and its own ID; matching times across calendars
are not deduplicated. Missing/private summaries display `Ocupado`.

Six events per page at 800 × 600, all-day events first with a distinct label,
chronological timed events, and per-event overlap counts. Overlap calculations
span all pages; all-day and merely adjacent events do not count as overlaps.
Titles/calendar labels have bounded display lengths to preserve readability.

Partial calendar failure retains that calendar's current-day previous events,
marked `[ANTERIOR]`,
without concealing results from successful calendars. Failure of all calendars
retains the last valid snapshot and marks it stale. Empty successful results are
different from missing data or authorization failure.

Refresh tokens and access tokens are encrypted in the DO, never returned to the
browser. The scheduler renews access tokens before expiry. Revoked authorization
requires reconnecting; temporary failures are retried on a later cycle.
Disconnect removes local credentials/events immediately and attempts Google
revocation. If Google is unavailable, the UI explicitly asks the user to revoke
the app in their Google account; it does not falsely claim revocation succeeded.
