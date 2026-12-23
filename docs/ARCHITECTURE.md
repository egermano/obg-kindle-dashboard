# Dashboard package

```text
packages/dashboard/src/
  domain/               React-free types, formatting, slide catalog, WMO labels
  fixtures/             Explicit fictional data; not read by individual slide components
  components/           Stack, Frame, Badge, Heading, SlideCanvas, Meter, Sparkline, UsageRing
  slides/
    weather/            WeatherSlide
    agenda/             AgendaSlide
    servers/            ServerOverviewSlide
    storage/            StorageSlide and its feature-specific DiskCard
    usage/              UsageSlide
    registry.tsx        Typed kind → renderer adapters
  providers/            External weather, OpenAI, z.ai and Claude plan DTO adapters, independent of the UI
  settings.ts           Dimensions and display defaults
  theme.ts              Shared visual tokens
  playlist.ts           Entity-driven slide creation, pagination and manifest
  slides.tsx            Thin renderer orchestration + shared canvas
  config.ts             Compatibility exports; no implementation
```

Components receive explicit typed props. They do not read environment variables,
call APIs or access persistence. Runtime API auth and the authenticated DO client
live in `apps/web/lib`; persistent state, scheduled providers and Google OAuth
live in `apps/durable/src`. The public demo injects fixtures; private routes inject
repository/provider data into the same renderers.

`apps/durable` is a separate native Azion Function, not an OpenNext bundle patch.
Its single named object owns telemetry, provider snapshots and encrypted OAuth
credentials. See [persistence](PERSISTENCE.md) and [Google setup](GOOGLE_CALENDAR.md).

Public package entrypoints include `/types`, `/components`, `/theme`, `/catalog`,
`/playlist`, `/fixtures`, `/slides`, `/telemetry`, `/open-meteo`, `/openai-usage`,
`/zai-usage` and `/claude-usage`.

## Extend

1. Add/extend domain data types and explicit demo fixtures.
2. Add a component under `slides/<kind>/`, composed from shared primitives.
3. Add serializable metadata/duration in `domain/slide-catalog.ts`.
4. Register the typed renderer in `slides/registry.tsx`.
5. Add a playlist entry/builder and tests. TypeScript checks registry completeness.
6. Re-run PNG E2E tests and inspect landscape output.

Adding a host or disks is **not** a new slide kind: telemetry and the existing
playlist builders handle those without source changes or client configuration.
