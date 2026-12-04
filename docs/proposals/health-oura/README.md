# Oura Ring — Phase 4 proposal

Status: **built and approved 2026-12-04 ("Approve phase 4"), development builds only -- untested
against a real ring.** Phase 6 (your usual, recovery, insights) was approved the same day ("Approve 6, then plan
Oura"); Harbir made every §10 choice as recommended and said to start building. Built as planned
(§11 lists where the build adds to it). Migration `20270108100000_oura_connections.sql` waits for
his approval to go to production. Like Phases 3, 5 and 6, Oura would run in **development builds
only**: TestFlight and the App Store keep Oura Ring as **Coming Soon** until he says otherwise.

## 1. What Phase 4 adds

Someone with an Oura Ring connects it from Devices (or Set Up Health), signs in to Oura, picks what
to share, and their last 90 days come in. After that, new nights arrive by themselves. Health then
shows the ring's sleep, HRV, resting heart rate, breathing rate, temperature, blood oxygen and
Oura's own Readiness score, on the Health pages Phase 5 built.

Oura's data never passes through the phone. The API keeps the sign-in tokens and talks to Oura
itself, as Phase 2 planned.

## 2. What's already built (Phase 2, 5 and 6)

- **The store takes Oura already.** `health_provider` includes `oura`, and the metric definitions
  list Oura as a source for steps, distance, active calories, resting heart rate, HRV (RMSSD),
  breathing rate, blood oxygen, temperature deviation, sleep and `oura_readiness`.
- **Tokens:** `health_provider_tokens` has no client access at all. The API's
  `health-token-crypto.ts` encrypts each token with `HEALTH_TOKEN_KEY` (AES-256-GCM), bound to its
  connection. It's built and tested, but unused until now.
- **Connections and sync history:** `health_connections` has the five states Devices shows, and
  `health_sync_runs` records each sync. `import_health_data` saves a sync whole, and
  `delete_health_data` deletes one source's data or all of it.
- **Which source shows:** `health_daily` already prefers Oura for overnight measurements and Apple
  Health for daytime ones.
- **The app:** the Health pages read `health_daily`, and "your usual" is learned per source, so
  the ring would learn its own. But with Oura at Coming Soon, Phase 5 left Oura out of the app's
  catalogue (`healthCatalog.ts`: no metric lists it as a source), and the data layer only reads
  Apple's metric names. Phase 4 adds the ring's own metrics (§9). Oura's HRV (RMSSD) stays its
  own metric, never compared with Apple Watch's (SDNN).
- **The one gap:** Oura's webhooks identify the person by Oura's own user id, and nothing stores
  that id yet. Phase 4 needs one small migration for it (§9).

## 3. Oura's rules (read 2026-12-04)

These come from Oura's API documentation (v2, OpenAPI 1.43) and the Oura API and MCP Agreement
(effective 2026-06-08).

**How the API works**
- **Sign-in is OAuth2 only.** Personal access tokens ended in December 2025. You sign in at
  `cloud.ouraring.com/oauth/authorize` and get tokens from `api.ouraring.com/oauth/token`. PKCE is
  recommended.
- **A refresh token works once.** Each refresh returns a new one, which has to be saved before
  the next refresh.
- **The person decides what's shared.** They pick per data type (scopes such as `daily` and
  `spo2`), and what's granted can be less than what was asked for.
- **10 people at most** until Oura approves the app. There's no limit after approval. Oura
  publishes neither the criteria nor how long review takes.
- **Ring owners need an Oura Membership.** For Gen 3 and later rings, no app can read the data
  without an active membership: Oura answers 403.
- **Every request must send a `User-Agent`.**
- **Webhooks are Oura's recommended way to stay current.** Each subscription covers one data type
  and one event (create, update or delete), and Oura checks the address with a challenge first.
  - Each notification is signed: an HMAC-SHA256 of its timestamp and body, using the client secret.
  - A notification carries only ids. The data itself is fetched afterwards with the person's token.
  - Notifications arrive about 30 seconds after the Oura app syncs. Sleep and readiness only sync
    once the person opens the Oura app.
  - Oura retries failed deliveries for about an hour. Subscriptions expire and have to be renewed.
- **The sandbox is real enough to build against.** Every data type has a sandbox route that returns
  made-up data with any token at all (checked 2026-12-04). The whole pipeline can be built and
  tested without a ring.

**The agreement**
- No selling, sharing or advertising with Oura data.
- No AI: Oura data can't train a model or be fed into one.
- No score of our own worked out from Oura's data, and nothing that replicates Oura's own app.
- **Keep data only "as long as strictly necessary".** On a deletion request, delete within
  72 hours. Once access is revoked, stop processing at once.
- A conspicuous privacy policy has to say how Oura data is collected, kept, used and deleted.
- Oura's name and logo may only be used as its Branding Guidelines allow, and never in a way that
  suggests Oura endorses the app.
- Security incidents must be reported to Oura within 24 hours.
- Oura may add fees later, change rate limits, or suspend access.

**What this means for Progresso:** Phase 2's decisions already fit. Health data is the person's
alone, never seen by a trainer or a follower, and never touches AI. Phase 6 compares figures with
"your usual" and makes no score of its own. Two things are new decisions (§10): what happens to the
ring's history when someone disconnects, and how long it's kept.

## 4. Connecting

1. **Connect Oura** opens a sheet like Connect Apple Health's: what's read and how it's kept, then
   Continue. It opens from Devices, from Set Up Health once the Oura Ring tile can be picked, and
   from the welcome for someone who picked a ring.
2. **The app asks the API to start** (`POST /health-data/oura/connect`). The API answers with
   Oura's sign-in address, carrying a PKCE challenge and a `state`. The `state` is encrypted with
   `HEALTH_TOKEN_KEY` and holds who's connecting and the PKCE verifier, for 10 minutes. No table is
   needed.
3. **The app opens that address in an in-app browser** (expo-web-browser's sign-in session, already
   installed). The person signs in to Oura and picks what to share.
4. **Oura sends the browser to the API's own https callback** (`GET /health-data/oura/callback`),
   the one address registered with Oura. The API then:
   - checks the `state` and exchanges the code for tokens (with the verifier)
   - reads the person's Oura id and their ring's model ("Oura Ring Gen 3"), and saves the
     connection and the encrypted tokens
   - starts the 90-day backfill in the background
   - sends the browser back into the app (`progresso://` with connected, declined or failed),
     which closes it.
5. **Devices shows Syncing, then Connected**, with what came in.

Using the API's callback rather than the app's own means the client secret never leaves the server,
and Oura only ever needs one https address.

## 5. Keeping it up to date

- **On connect:** the last 90 days (Phase 2's decision), read one data type at a time, page by
  page.
- **Webhooks:** subscriptions to sleep, readiness, activity and blood oxygen, for create, update
  and delete, all to `POST /health-data/oura/webhook`.
  - The signature is checked and Oura gets its answer at once.
  - The API then fetches that one record with the person's token and saves it. A delete removes
    it.
- **As Health opens** (at most every 15 minutes, as Apple Health's sync does): the API reads the
  last two days again. That catches anything a missed webhook dropped, which is the reconciliation
  Oura recommends.
- **No scheduler:** the API still has none. Webhook subscriptions are renewed whenever an Oura sync
  runs and a subscription is within 7 days of expiring, and as the API starts (recommended; §10
  has the alternative).
- **Tokens** are refreshed by the API before they expire, and each new refresh token is saved in
  the same step, because the old one no longer works.
  - A refused token (access removed in Oura's app) marks the connection **Permission Required**,
    with Reconnect.
  - A 403 for a lapsed membership says that Oura needs an active Oura Membership to share data.
- **Rate limits:** a sync makes a handful of requests. On a 429 it waits for Oura's `Retry-After`.
- **Every sync is recorded** in `health_sync_runs` (connect, webhook or app open), and that's what
  Devices' "Synced 5 min ago" reads.

## 6. What's read and how it's stored

| From Oura | Progresso metric | Notes |
| --- | --- | --- |
| Daily activity: `steps` | `steps` | |
| Daily activity: `equivalent_walking_distance` | `distance_m` | metres |
| Daily activity: `active_calories` | `active_energy_kcal` | |
| Sleep, the night (`long_sleep`): `total_sleep_duration`, `time_in_bed` | `sleep_asleep_s`, `sleep_in_bed_s`, and a sleep session with deep, light, REM and awake | Naps are left for later, as with Apple. `rest` (rejected by the person) and `deleted` are skipped. |
| Sleep: `average_hrv` | `hrv_rmssd_ms` | Oura's HRV, RMSSD: its own metric |
| Sleep: `lowest_heart_rate` | `resting_hr_bpm` | the night's lowest |
| Sleep: `average_breath` | `respiratory_rate` | |
| Readiness: `temperature_deviation` | `temp_deviation_c` | °C from their own baseline |
| Readiness: `score` | `oura_readiness` | Oura's own score, always named as Oura's |
| Daily SpO2: `spo2_percentage.average` | `spo2_pct` | |
| Ring configuration: `hardware_type` | the connection's device ("Oura Ring Gen 3") | |

**Not read:** heart rate through the day, workouts, sessions, tags, stress, resilience,
cardiovascular age, VO₂ max, or the personal details Oura has (age, sex, height, weight).
Only the Oura id is kept. Oura's average heart rate is overnight only, so it isn't stored as
`heart_rate_avg_bpm` next to Apple's all-day average, which would mislead.

**Each day is Oura's own `day`**: the person's local day, the morning a night ends. Figures go
through the same checks and the same `import_health_data` as Apple Health's, so a bad reading is
refused rather than stored.

## 7. What people see

- **Devices:** an Oura card beside Apple Health's, with its status, last sync, the ring, what came
  in this week, Sync Now and Disconnect.
- **Set Up Health, onboarding and the welcome:** in development builds, the Oura Ring tile can be
  picked, and picking it offers Connect Oura.
- **Health's pages:** no new page. The ring's metrics appear on the pages Phase 5 built (Recovery,
  Sleep, the heart, each metric's own page), with Oura named as their source.
  - Recovery shows **Oura's Readiness as Oura's own score** (Harbir's Phase 1 call: "Oura's own
    score with an Oura Ring"), beside the signals against their usual.
- **A watch and a ring together:** one source per metric. Overnight figures come from Oura and
  daytime ones from Apple Health, as `health_daily` already chooses. Picking another source per
  metric is for Phase 7.
- **Oura's name and logo** are used only as Oura's Branding Guidelines allow (to be read before
  the screens are built). "Connect Oura" never suggests Oura endorses Progresso.

## 8. Disconnecting and deleting

- **Disconnect:** the API revokes the token at Oura, deletes the tokens and marks the connection
  disconnected. Then, depending on §10's choice, it either deletes the ring's history or asks
  whether to keep it.
- **Delete my health data** (already built) revokes Oura first, then deletes.
- **Account deletion** also has to revoke Oura before the cascade removes the tokens. That's part
  of this phase.
- **Access removed in Oura's own app:** Oura doesn't say so. The next refused request marks the
  connection Permission Required and nothing more is read.
- **Deleting is immediate** in the database, well inside Oura's 72 hours.

## 9. Building and testing

**What would be built (once approved)**
1. **One migration:** Oura's user id on the connection (`health_connections.provider_user_id`,
   unique per provider), so a webhook finds its person. It's applied to production first, with
   Harbir's approval, as always.
2. **The API:**
   - an Oura client: User-Agent, paging, 429s, and a sandbox switch, `OURA_SANDBOX`
   - connect and callback
   - the webhook endpoint: challenge and signature
   - the sync: backfill, a webhook's one record, the two-day re-read
   - token refresh and revocation, and keeping the subscriptions renewed
   - the mapping into the existing import
   - unit tests against recorded sandbox answers
3. **The app:**
   - the ring's metrics in Health's catalogue and data layer: HRV (RMSSD), temperature deviation
     and Oura Readiness as metrics of their own, and Oura as a source of the shared ones (sleep,
     resting heart rate, breathing rate, blood oxygen, steps)
   - "your usual" for the ring's two new metrics, with minimum widths in Phase 6's way: HRV
     (RMSSD) 6 ms, as Apple's HRV, and temperature deviation 0.2 °C, as wrist temperature
   - Connect Oura and its in-app browser
   - the Oura card on Devices
   - the Oura Ring tile made pickable (development builds only)
   - the link back from the callback
4. **The Privacy Policy:** an Oura paragraph in the server's `privacyPolicyHtml`, following
   `HEALTH_DATA_ENABLED` like Apple Health's. The wording is for Harbir's approval.

**Testing without a ring:** in a development build against an API with `OURA_SANDBOX` on, a
development-only **sandbox ring** connects without signing in to Oura (recommended, §10). It reads
Oura's sandbox data through the real sync, store and pages. The sandbox's figures are crude (a
night of 40 minutes, the same start and end time), so it tests the plumbing, not realism.

**Testing with a real ring:**
- Signing in to Oura and the webhooks need the registered Oura app. Registering needs an Oura
  account, and whether one can be made without a ring is checked then.
- The full test is with a tester who has a ring and an Oura Membership. They count toward the 10.

**What Harbir would need to do, each when building reaches it:**
- Register the Oura API application at `cloud.ouraring.com/oauth/applications` (free), with the
  callback address. I'll give the exact values.
- Set `OURA_CLIENT_ID`, `OURA_CLIENT_SECRET` and `OURA_WEBHOOK_TOKEN` on Render, and
  `HEALTH_TOKEN_KEY` if it isn't set yet. That's a production change.
- Approve the migration for production.
- For more than 10 people, apply for Oura's approval of the app. That happens before Oura leaves
  Coming Soon, and it's his call when.

## 10. Decisions for Harbir

**Decided 2026-12-04, every recommendation:** delete the ring's history on disconnect (1);
show Oura's Readiness as Oura's own (2); no scheduler (3); a sandbox ring for testing (4).
Building waits for his go-ahead.

1. **Disconnecting Oura:** delete the ring's history (recommended). Oura's terms allow keeping
   data only as long as strictly necessary, and a disconnected ring's history no longer serves
   anything. The alternative is to offer keep or delete, as Apple Health does.
2. **Oura's Readiness score:** show it, always named as Oura's own (recommended, his Phase 1
   call), or show the signals only.
3. **Keeping it current without a scheduler:** webhooks, a two-day re-read as Health opens, and
   renewal whenever a sync runs (recommended). The alternative adds a nightly job: `pg_cron`
   calling the API, which needs a secret kept in the database.
4. **Testing without a ring:** a development-only sandbox ring (recommended), or wait for a tester
   with a ring.

## 11. As built (2026-12-04)

- **Server** (`apps/api/src/health-data/oura`): `oura-api.ts` (Oura's API: paging, 429s, the
  sandbox switch), `oura-auth.ts` (PKCE, the sealed state, the webhook signature),
  `oura-mapping.ts` (§6), `oura-connections.ts` (connections and encrypted tokens; `forget`
  withdraws access), `oura.service.ts` (connect, the 90 days, the two-day re-read, webhooks,
  subscriptions), `oura.controller.ts` (`/health-data/oura/connect`, `/callback`, `/sync`,
  `/disconnect`, `/webhook`). Settings: `PUBLIC_API_URL`, `OURA_CLIENT_ID`, `OURA_CLIENT_SECRET`,
  `OURA_WEBHOOK_TOKEN`, and `OURA_SANDBOX` (never in production). "Delete my health data" and
  account deletion withdraw Oura's access first.
- **Oura's end date may be exclusive** (the sandbox's is): every read asks one day past its window
  and keeps only the window's days.
- **Privacy Policy:** an Oura paragraph and choice, shown only once Oura can be connected (Oura
  set up and health data kept) -- its wording is for Harbir's approval before that's switched on.
- **Database:** the migration also makes `delete_health_data` drop a source's tokens and forget its
  Oura account, a safety net behind the API's revocation.
- **App** (`apps/mobile/src/health/oura`): `ouraStore.ts`, `OuraSync` (mounted beside Apple
  Health's), `OuraCard` (Devices), `OURA_OPEN = __DEV__`. Connect Oura says what's read first (an
  alert), then Oura's sign-in in the in-app browser; the sandbox ring connects with no sign-in.
  Connecting from Devices adds the ring to their setup, so Health is tailored to it.
- **Health's pages:** HRV and temperature resolve per person (`metricInfo`): the ring's own
  measure (RMSSD, temperature deviation -- each with its own usual: 6 ms, 0.2 °C) wherever it's
  kept, else the watch's, never the two in one line. Oura Readiness is a metric of its own
  (`readiness`), shown as Oura's score above Recovery's signals and on its own page, never
  compared. Recovery's line calls the ring's temperature "temperature".
- **Set Up Health, the overview and the welcome:** Oura can be picked (development builds), the
  connect step offers Connect Oura, a ring-only overview asks to connect Oura, and the welcome
  offers Connect Oura where a ring is all someone uses (a watch and a ring: Apple Health there,
  Oura from Devices).
- **Testing so far:** unit and component tests throughout (server 752, app 4,881, database 679),
  the mapping against Oura's own sandbox answers. Not yet run against Oura for real: that needs the
  migration on production, an API with health data on, and -- for sign-in and webhooks -- the
  registered Oura application.
