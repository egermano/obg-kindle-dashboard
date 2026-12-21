# Weather synchronization

The native DO Function calls Open-Meteo for fixed São Paulo coordinates
(-23.55, -46.63), server-side only. Location never comes from request input.
`OBG_KD_WEATHER_ENABLED=false` on that Function disables provider requests.

One recurring alarm updates weather and Google Calendar every 600 seconds.
Only valid provider DTOs are persisted. An 8-second timeout, bounded retries and
independent error handling preserve the last valid weather when the provider
fails. The private slide reads the DO only, shows stale status when appropriate,
and renders an unavailable state when no data exists. No fictitious weather is
presented as live data. The clock still uses the current render time.

The public `/` remains fixture-only and never calls Open-Meteo or the DO.
Authenticated PNG responses are always private/no-store.

See [DO setup and diagnostics](PERSISTENCE.md).
