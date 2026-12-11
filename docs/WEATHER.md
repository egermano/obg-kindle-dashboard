# Open-Meteo / 12-hour weather data cache

Only authenticated `GET /api/slides/weather` requests can invoke Open-Meteo.
The public `/` demo always renders fixtures and never calls the provider.

## Configuration

- `OBG_KD_WEATHER_ENABLED=true` (default); set `false` for offline fixture rendering.
- `OBG_KD_WEATHER_LOCATION=sao-paulo`: São Paulo is currently the only preset.
- `OBG_KD_API_KEY`: the usual shared key for private APIs.

These are server-side values, not browser environment variables. The E2E suite
disables external weather; unit tests mock the provider.

## Cache boundary

`apps/web/lib/weather.ts` wraps the provider in Next.js `unstable_cache`:

- `revalidate: 43200` (12 hours), tag `obg-kd-weather`.
- Location and coordinates are arguments, and therefore participate in the key.
- An 8-second timeout bounds cold-cache provider requests.
- No module `Map`, manually managed cache files, or caller credentials in cached data.
- Authentication happens before cache access. PNG responses remain private/no-store.
- Only successful validated provider results are cached. Cold-cache failures render
  clearly labelled mock weather outside the cached function.

This is time-based **revalidation**, not a hard purge at exactly 12 hours.
The framework may serve stale data while refreshing; the slide prints the model
observation timestamp so cached current conditions are not mistaken for live observations.
The clock is rendered at request time independently from weather caching.

The Azion OpenNext adapter documents an incremental cache backed by Azion Cache API
and Storage. The app uses the framework-facing Data Cache API so that the adapter
can supply the backend; it does not instantiate adapter internals.
**Azion deployment is not configured or validated yet.** The project's installed
Next.js is 16.5.1, whereas the consulted Azion support table lists 14/15; resolve
that compatibility before claiming the 12-hour cache works in deployed edge instances.
Local Next.js cache behavior is not proof of a deployed Azion integration.

## Data and attribution

The request fetches current temperature, humidity and WMO weather code, today's
minimum/maximum and maximum precipitation probability, and the next three days.
Observation time is converted from the supplied UTC offset; condition codes map
to Portuguese labels. The slide explicitly credits Open-Meteo.

- https://open-meteo.com/en/docs
- https://open-meteo.com/en/terms
- https://github.com/aziontech/opennextjs-azion/blob/main/docs/incremental-cache.md

Check Open-Meteo's usage terms and current limits for your deployment, especially
commercial use. A 12-hour revalidation target is not a global request-rate guarantee
across many edge locations, cold starts or deployments.
