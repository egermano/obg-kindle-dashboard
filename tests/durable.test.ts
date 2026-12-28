import { test } from "node:test";
import assert from "node:assert/strict";
import { generateKeyPair, exportJWK, SignJWT } from "jose";
import { DashboardState, SYNC_INTERVAL_MS } from "../apps/durable/src/state.ts";
import { handleStateRequest } from "../apps/durable/src/handler.ts";
import { GOOGLE_SCOPES, validateIdentity, fetchAgenda } from "../apps/durable/src/google.ts";
import { providerRequest } from "../apps/durable/src/http.ts";
import { seal, unseal, randomSecret, digest } from "../apps/durable/src/secrets.ts";
import { OperationError, safeError } from "../apps/durable/src/log.ts";
import { agendaDay, todayEvents, overlaps, agendaPages } from "../packages/dashboard/src/domain/agenda.ts";
import { playlistFor } from "../packages/dashboard/src/playlist.ts";
import { MemoryStorage } from "./helpers/durable.ts";

const encryptionKey = () => Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString("base64");
const envFor = () => ({
  OBG_KD_DASHBOARD_ID: "test", OBG_KD_DO_API_KEY: randomSecret(),
  OBG_KD_GOOGLE_CLIENT_ID: "client.example", OBG_KD_GOOGLE_CLIENT_SECRET: randomSecret(),
  OBG_KD_GOOGLE_REDIRECT_URI: "https://dashboard.example/api/oauth/google/callback",
  OBG_KD_OAUTH_ENCRYPTION_KEY: encryptionKey(), OBG_KD_WEATHER_ENABLED: "false",
});
const sample = (now: Date) => ({
  serverId: "sample", name: "Sample", sampledAt: now.toISOString(), cpu: 20,
  memory: { usedGB: 2, totalGB: 8 }, network: { upMBps: 1, downMBps: 2 },
  disks: [{ path: "/", totalGB: 100, usedGB: 50 }],
});

test("DO telemetry retains offline data, ignores old samples and recovers at receipt boundary", async () => {
  const storage = new MemoryStorage();
  const state = new DashboardState(storage, {});
  const now = new Date();
  const value = sample(now);
  assert.equal(await state.telemetry(value, now), "created");
  assert.equal((await state.servers(new Date(+now + 59999)))[0].status, "ONLINE");
  assert.equal(await state.telemetry(value, new Date(+now + 60000)), "ignored");
  const offline = (await state.servers(new Date(+now + 60000)))[0];
  assert.equal(offline.status, "OFFLINE");
  assert.equal(offline.disks.length, 1);
  assert.equal(await state.telemetry({ ...value, sampledAt: new Date(+now + 61000).toISOString() }, new Date(+now + 61000)), "updated");
  assert.equal((await new DashboardState(storage, {}).servers(new Date(+now + 61000)))[0].status, "ONLINE");
});
test("DO enforces concurrent host limit transactionally", async () => {
  const state = new DashboardState(new MemoryStorage(), {});
  const now = new Date();
  const results = await Promise.allSettled(Array.from({ length: 130 }, (_, index) =>
    state.telemetry({ ...sample(now), serverId: `host-${index}` }, now)));
  assert.equal(results.filter((r) => r.status === "fulfilled").length, 128);
  assert.equal((await state.servers()).length, 128);
});
test("service authorizes before body parsing and fails closed when unconfigured", async () => {
  const env = envFor();
  const state = new DashboardState(new MemoryStorage(), env);
  const request = () => new Request("https://state.example/telemetry", { method: "POST", body: "{bad" });
  assert.equal((await handleStateRequest(request(), env, state)).status, 401);
  assert.equal((await handleStateRequest(request(), {}, state)).status, 503);
  const response = await handleStateRequest(new Request("https://state.example/servers", { headers: { "X-API-Key": env.OBG_KD_DO_API_KEY } }), env, state);
  assert.deepEqual(await response.json(), []);
  assert.match(response.headers.get("cache-control")!, /no-store/);
});
test("tokens are encrypted, context-bound and require external key", async () => {
  const key = encryptionKey();
  const secret = randomSecret();
  const encrypted = await seal({ refreshToken: secret }, key, "dashboard:test");
  assert.equal(encrypted.includes(secret), false);
  assert.deepEqual(await unseal(encrypted, key, "dashboard:test"), { refreshToken: secret });
  await assert.rejects(unseal(encrypted, key, "dashboard:other"));
  await assert.rejects(unseal(encrypted, encryptionKey(), "dashboard:test"));
  await assert.rejects(seal({}, undefined, "dashboard:test"));
});
test("domain validation rejects suffix lookalikes, missing Workspace claim and unverified identity", () => {
  const domain = "workspace.example";
  const valid = { nonce: "nonce", sub: "subject", hd: domain, email: `user@${domain}`, email_verified: true };
  assert.equal(validateIdentity(valid, "nonce", domain), "subject");
  for (const override of [
    { hd: undefined }, { hd: "other.com" }, { hd: `sub.${domain}` },
    { email: `user@${domain}.other.example` }, { email: "user@other.com" },
    { email_verified: false }, { nonce: "wrong" }, { sub: "" },
  ]) assert.throws(() => validateIdentity({ ...valid, ...override }, "nonce", domain), OperationError);
  assert.throws(() => validateIdentity({ ...valid, email_verified: false }, "nonce"), OperationError);
});
test("OAuth flow verifies signed Google identity, persists encrypted tokens and consumes state once", async (t) => {
  const domain = "workspace.example";
  const env = { ...envFor(), OBG_KD_GOOGLE_WORKSPACE_DOMAIN: " Workspace.Example " };
  const store = new MemoryStorage();
  const state = new DashboardState(store, env);
  const browser = randomSecret();
  const authorization = new URL((await state.startOAuth(browser)).url);
  assert.equal(authorization.searchParams.get("hd"), domain);
  assert.equal(authorization.searchParams.get("code_challenge_method"), "S256");
  let challenge = authorization.searchParams.get("code_challenge");
  const { privateKey, publicKey } = await generateKeyPair("RS256");
  const jwk = { ...await exportJWK(publicKey), kid: "test-key", alg: "RS256" };
  let token = await new SignJWT({ nonce: authorization.searchParams.get("nonce"), email_verified: true,
     hd: domain, email: `user@${domain}` }).setProtectedHeader({ alg: "RS256", kid: "test-key" })
    .setIssuer("https://accounts.google.com").setAudience(env.OBG_KD_GOOGLE_CLIENT_ID)
    .setSubject("test-subject").setIssuedAt().setExpirationTime("5m").sign(privateKey);
  const access = randomSecret(), refresh = randomSecret();
  t.mock.method(globalThis, "fetch", async (url: string | URL | Request, init?: RequestInit) => {
    if (String(url).includes("/certs")) return Response.json({ keys: [jwk] });
    assert.equal(String(url), "https://oauth2.googleapis.com/token");
    assert.equal(init?.method, "POST");
    const body = init?.body as URLSearchParams;
    assert.equal(await digest(body.get("code_verifier")!), challenge);
    return Response.json({ id_token: token, access_token: access, refresh_token: refresh, expires_in: 3600, scope: GOOGLE_SCOPES.join(" ") });
  });
  const opaque = authorization.searchParams.get("state")!;
  await assert.rejects(state.completeOAuth(opaque, "code", randomSecret(), "run"), /OAUTH_BROWSER_MISMATCH/);
  await state.completeOAuth(opaque, "code", browser, "run");
  const stored = await store.get<string>("oauth:tokens");
  assert.ok(stored);
  assert.equal(stored.includes(refresh), false);
  const snapshot = await state.snapshot();
  assert.equal(snapshot.connection.connected, true);
  assert.equal(JSON.stringify(snapshot).includes(access), false);
  assert.equal(JSON.stringify(snapshot).includes(refresh), false);
  await assert.rejects(state.completeOAuth(opaque, "code", browser, "run"), /OAUTH_STATE_EXPIRED/);
  for (const override of [
    { hd: "other.example" }, { email_verified: false }, { nonce: "different" },
    { aud: "wrong-client" }, { iss: "https://wrong.example" }, { exp: 1 },
  ]) {
    const attempt = new URL((await state.startOAuth(browser)).url);
    challenge = attempt.searchParams.get("code_challenge");
    token = await new SignJWT({
      nonce: attempt.searchParams.get("nonce"), email_verified: true, hd: domain, email: `user@${domain}`,
      iss: "https://accounts.google.com", aud: env.OBG_KD_GOOGLE_CLIENT_ID, sub: "subject",
      iat: Math.floor(Date.now() / 1000), exp: Math.floor(Date.now() / 1000) + 300, ...override,
    }).setProtectedHeader({ alg: "RS256", kid: "test-key" }).sign(privateKey);
    await assert.rejects(state.completeOAuth(attempt.searchParams.get("state")!, "code", browser, "run"));
  }
  const forgedAttempt = new URL((await state.startOAuth(browser)).url);
  challenge = forgedAttempt.searchParams.get("code_challenge");
  const otherKeys = await generateKeyPair("RS256");
  token = await new SignJWT({
    nonce: forgedAttempt.searchParams.get("nonce"), email_verified: true, hd: domain, email: `user@${domain}`,
  }).setProtectedHeader({ alg: "RS256", kid: "test-key" }).setIssuer("https://accounts.google.com")
    .setAudience(env.OBG_KD_GOOGLE_CLIENT_ID).setSubject("subject").setIssuedAt().setExpirationTime("5m").sign(otherKeys.privateKey);
  await assert.rejects(state.completeOAuth(forgedAttempt.searchParams.get("state")!, "code", browser, "run"), /signature verification failed/);
  for (const domain of [undefined, "  "]) {
    const personal = new DashboardState(new MemoryStorage(), { ...env, OBG_KD_GOOGLE_WORKSPACE_DOMAIN: domain });
    const attempt = new URL((await personal.startOAuth(browser)).url);
    assert.equal(attempt.searchParams.has("hd"), false);
    challenge = attempt.searchParams.get("code_challenge");
    token = await new SignJWT({
      nonce: attempt.searchParams.get("nonce"), email_verified: true, email: "user@gmail.com",
    }).setProtectedHeader({ alg: "RS256", kid: "test-key" })
      .setIssuer("https://accounts.google.com").setAudience(env.OBG_KD_GOOGLE_CLIENT_ID)
      .setSubject("personal-subject").setIssuedAt().setExpirationTime("5m").sign(privateKey);
    await personal.completeOAuth(attempt.searchParams.get("state")!, "code", browser, "run");
    assert.equal((await personal.snapshot()).connection.connected, true);
  }
});
test("expired/cancelled OAuth attempts cannot connect and disconnect cleans credentials on revocation outage", async (t) => {
  const env = envFor();
  const store = new MemoryStorage();
  const state = new DashboardState(store, env);
  const browser = randomSecret();
  const url = new URL((await state.startOAuth(browser)).url);
  const opaque = url.searchParams.get("state")!;
  const key = `oauth:pending:${await digest(opaque)}`;
  await store.put(key, { encrypted: "", expiresAt: 1 });
  await assert.rejects(state.completeOAuth(opaque, "code", browser, "run"), /OAUTH_STATE_EXPIRED/);
  await store.put("oauth:tokens", await seal({ accessToken: randomSecret(), refreshToken: randomSecret() }, env.OBG_KD_OAUTH_ENCRYPTION_KEY, "obg-kd:test:tokens"));
  await store.put("agenda", { data: {} });
  t.mock.method(globalThis, "fetch", async () => { throw new Error("unreachable"); });
  assert.equal((await state.disconnect("run")).revoked, false);
  assert.equal(await store.get("oauth:tokens"), undefined);
  assert.equal(await store.get("agenda"), undefined);
  assert.equal((await store.list({ prefix: "oauth:pending:" })).size, 0);
});
test("one recurring alarm survives provider failure, retains good data and skips duplicate delivery", async () => {
  const store = new MemoryStorage();
  const state = new DashboardState(store, envFor());
  const data = { city: "Test" };
  await store.put("weather", { data, updatedAt: "2026-12-01T00:00:00Z" });
  const before = Date.now();
  await state.ensureAlarm();
  const initial = store.alarm;
  await state.ensureAlarm();
  assert.equal(store.alarm, initial);
  await state.alarm({ scheduledTime: Date.now(), retryCount: 0, isRetry: false });
  assert.ok(store.alarm! >= before + SYNC_INTERVAL_MS);
  assert.deepEqual((await state.snapshot()).weather.data, data);
  assert.equal((await state.snapshot()).weather.error, "WEATHER_DISABLED");
  const completed = await store.get("sync:completed");
  await state.alarm({ scheduledTime: Date.now(), retryCount: 0, isRetry: false });
  assert.equal(await store.get("sync:completed"), completed);
});
test("invalid_grant marks reauthorization without stopping the next alarm or discarding last events", async (t) => {
  const env = envFor(), store = new MemoryStorage();
  const state = new DashboardState(store, env);
  await store.put("oauth:tokens", await seal({ accessToken: randomSecret(), refreshToken: randomSecret(), expiresAt: 0, subject: "subject" },
    env.OBG_KD_OAUTH_ENCRYPTION_KEY, "obg-kd:test:tokens"));
  const data = { day: agendaDay(new Date()), events: [] };
  await store.put("agenda", { data, updatedAt: new Date().toISOString() });
  t.mock.method(globalThis, "fetch", async () => Response.json({ error: "invalid_grant" }, { status: 400 }));
  await state.alarm({ scheduledTime: Date.now(), retryCount: 0, isRetry: false });
  const snapshot = await state.snapshot();
  assert.equal(snapshot.connection.needsAuthorization, true);
  assert.deepEqual(snapshot.agenda.data, data);
  assert.ok(snapshot.nextAlarm! > Date.now());
});
test("calendar discovery and event pagination retain source, isolate failures and handle recurrence/all-day boundaries", async (t) => {
  const now = new Date("2026-12-21T15:00:00Z");
  const prior = { time: "09:00", title: "Previous", detail: "Unavailable calendar", calendarId: "failed",
    start: "2026-12-21T09:00:00-03:00", end: "2026-12-21T10:00:00-03:00" };
  t.mock.method(globalThis, "fetch", async (input: string | URL | Request) => {
    const url = new URL(String(input));
    if (url.pathname.endsWith("/calendarList")) {
      assert.equal(url.searchParams.get("showHidden"), "true");
      return url.searchParams.has("pageToken") ? Response.json({ items: [{ id: "failed", summary: "Failed" }] })
        : Response.json({ items: [{ id: "primary", summary: "Primary" }], nextPageToken: "next" });
    }
    if (url.pathname.includes("/failed/")) return Response.json({}, { status: 403 });
    assert.equal(url.searchParams.get("singleEvents"), "true");
    assert.equal(url.searchParams.get("timeMin"), "2026-12-21T03:00:00.000Z");
    if (!url.searchParams.has("pageToken")) return Response.json({ items: [
      { id: "day", summary: "All day", start: { date: "2026-12-21" }, end: { date: "2026-12-22" } },
      { id: "cancelled", status: "cancelled" },
    ], nextPageToken: "next-events" });
    return Response.json({ items: [{ id: "private", start: { dateTime: "2026-12-21T09:00:00-03:00" }, end: { dateTime: "2026-12-21T10:00:00-03:00" } }] });
  });
  const result = await fetchAgenda("test-token", now, "run", { day: "2026-12-21", events: [prior] });
  assert.equal(result.failed, 1);
  assert.equal(result.data.events.length, 3);
  assert.equal(result.data.events[0].allDay, true);
  assert.ok(result.data.events.some((e) => e.title === "Ocupado" && e.calendarName === "Primary"));
  assert.ok(result.data.events.some((e) => e.calendarId === "failed"));
});
test("agenda pagination retains every event and overlap uses actual intervals across page boundaries", () => {
  const now = new Date("2026-12-21T23:00:00-03:00");
  const events = Array.from({ length: 20 }, (_, index) => ({
    id: String(index), time: "09:00", title: "Synthetic", detail: "Calendar",
    start: "2026-12-21T09:00:00-03:00", end: "2026-12-21T10:00:00-03:00",
  }));
  assert.equal(agendaDay(now), "2026-12-21");
  assert.equal(agendaDay(new Date(+now + 3600_000)), "2026-12-22");
  assert.deepEqual(agendaPages(events).flat(), events);
  assert.equal(playlistFor([], events).filter((e) => e.kind === "agenda").length, 4);
  assert.equal(overlaps(events[0], events[19]), true);
  assert.equal(overlaps(events[0], { ...events[1], allDay: true }), false);
  assert.equal(overlaps(events[0], { ...events[1], start: events[0].end, end: "2026-12-21T11:00:00-03:00" }), false);
  assert.equal(todayEvents(events, new Date("2026-12-22T12:00:00Z")).length, 0);
});
test("diagnostics retain stack/cause without serializing arbitrary secret-bearing messages", () => {
  const error = new OperationError("SAFE_ERROR", 503, false, new Error("Authorization: Bearer super-secret / private event title"));
  const serialized = JSON.stringify(safeError(error));
  assert.ok(serialized.includes("SAFE_ERROR"));
  assert.ok(serialized.includes("stack"));
  assert.equal(serialized.includes("super-secret"), false);
  assert.equal(serialized.includes("private event title"), false);
});
test("successful agenda refresh is independent of malformed weather, with refreshed credentials encrypted", async (t) => {
  const env = { ...envFor(), OBG_KD_WEATHER_ENABLED: "true" }, store = new MemoryStorage();
  const state = new DashboardState(store, env);
  const oldAccess = randomSecret(), nextAccess = randomSecret(), refresh = randomSecret();
  await store.put("oauth:tokens", await seal({ accessToken: oldAccess, refreshToken: refresh, expiresAt: 0, subject: "subject" },
    env.OBG_KD_OAUTH_ENCRYPTION_KEY, "obg-kd:test:tokens"));
  t.mock.method(globalThis, "fetch", async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    if (url.includes("open-meteo")) return Response.json({ malformed: true });
    if (url.includes("/token")) return Response.json({ access_token: nextAccess, expires_in: 3600 });
    assert.equal(new Headers(init?.headers).get("Authorization"), `Bearer ${nextAccess}`);
    return Response.json({ items: [] });
  });
  await state.alarm({ scheduledTime: Date.now(), retryCount: 0, isRetry: false });
  const snapshot = await state.snapshot();
  assert.equal(snapshot.weather.error, "WEATHER_UNAVAILABLE");
  assert.equal(snapshot.agenda.error, undefined);
  assert.deepEqual(snapshot.agenda.data?.events, []);
  const encrypted = await store.get<string>("oauth:tokens");
  assert.equal(encrypted!.includes(nextAccess), false);
  const tokens = await unseal<{ accessToken: string; refreshToken: string }>(encrypted!, env.OBG_KD_OAUTH_ENCRYPTION_KEY, "obg-kd:test:tokens");
  assert.equal(tokens.accessToken, nextAccess);
  assert.equal(tokens.refreshToken, refresh);
});
test("provider retries are bounded and respect long Retry-After instead of hanging the cycle", async (t) => {
  let calls = 0;
  const mock = t.mock.method(globalThis, "fetch", async () => {
    calls++;
    return calls === 1 ? new Response(null, { status: 429, headers: { "Retry-After": "0" } }) : Response.json({ ok: true });
  });
  assert.equal((await providerRequest("https://provider.example", {}, "test", "run")).status, 200);
  assert.equal(calls, 2);
  calls = 0;
  mock.mock.mockImplementation(async () => { calls++; return new Response(null, { status: 429, headers: { "Retry-After": "3600" } }); });
  await assert.rejects(providerRequest("https://provider.example", {}, "test", "run"), /TEST_RATE_LIMITED/);
  assert.equal(calls, 1);
});
test("today ordering compares instants rather than text when calendars use different UTC offsets", () => {
  const now = new Date("2026-12-21T12:00:00Z");
  const events = [
    { time: "08:00", title: "Later", detail: "A", start: "2026-12-21T08:00:00-03:00", end: "2026-12-21T09:00:00-03:00" },
    { time: "09:00", title: "Earlier", detail: "B", start: "2026-12-21T09:00:00Z", end: "2026-12-21T10:00:00Z" },
  ];
  assert.deepEqual(todayEvents(events, now).map((event) => event.title), ["Earlier", "Later"]);
});
test("storage failure after scheduling defers to the durable next alarm instead of resetting native retries forever", async (t) => {
  const store = new MemoryStorage();
  const state = new DashboardState(store, envFor());
  const put = store.put.bind(store);
  t.mock.method(store, "put", async (key: string, value: unknown) => {
    if (key === "weather") throw new Error("write unavailable");
    await put(key, value);
  });
  await state.alarm({ scheduledTime: Date.now(), retryCount: 0, isRetry: false });
  assert.ok(store.alarm! > Date.now());
  assert.equal(await store.get("sync:completed"), undefined);
  assert.equal(await store.get("sync:lease"), undefined);
});
