# Health polish — Phase 7 proposal

Status: **built and approved 2026-12-04 ("Phase 7 approved"), development builds only,
untested** like Phases 3 to 6. Harbir chose A, B, D, E, F and G (§3) and said to build them. §4 is
what was built; §5 holds G's drafts, made only when Health is switched on for everyone (its own
decision, after the test). Next: the one end-to-end test on a development build.

## 1. What Phase 7 is

Finishing what's built: making Health complete and trustworthy for the end-to-end test and,
later, for everyone. It adds **no new kind of data, no new source and no score**. Nothing here
changes what's collected, so the Privacy Policy is unaffected (except §2.G, which only drafts
wording).

## 2. What's proposed

Each item is a choice (§3). For each: what it is, and what it touches.

**A. Which device a figure comes from.** With a watch and a ring, both measure sleep, resting
heart rate, breathing and the rest. Health picks one today: overnight figures from the ring,
daytime ones from the watch. A metric's own page would say **Shown from: Oura Ring** with a
choice of the others that measure it, and Health would follow that choice everywhere. For HRV and
temperature, choosing picks which measure shows (the watch's SDNN or the ring's RMSSD), never a
mix. The database already keeps and honours this choice (`health_metric_preferences`, the one
health table people write, own rows only); only the screen is missing. No migration, no API
change.

**B. Naps.** Apple Health and Oura both record naps, and Health leaves them out today. The Sleep
page would list a day's naps under its night ("Nap · 35m, 2:10 PM"). They would never be added
into the night's sleep, its usual or the insights. The store already marks a nap (`is_nap`). The
Apple Health sync and Oura's import would start sending naps, which the server already accepts.

**C. Log sleep by hand.** For someone with no watch or ring, a night typed in (bedtime, wake
time, optionally time asleep). The API exists (`POST /health-data/manual/sleep`, Phase 2) but has
no screen. **Recommended: leave it out for now.** It's a new logging feature, nobody has asked
for it, and Health's design for an iPhone alone deliberately shows no sleep.

**D. Wording, states and accessibility.** One pass over every Health page and card:
- **Wording a later phase made wrong.** For example, the Heart page still says "Changes are
  against the 7 days before", but since Phase 6 they're against your usual.
- **States.** Loading, empty, error and partly-there states on every page, each shown and each
  read by VoiceOver.
- **Text and motion.** Dynamic Type at the largest sizes, and Reduce Motion.

All of it within DESIGN.md (an Impeccable audit, fixes only).

**E. Sync history on Devices.** Under Apple Health's and Oura's cards: the last few syncs, each
with when it ran, what started it (opening the app, Oura's update, Sync Now), and what was saved
or refused. A failing sync is then visible rather than silent. It's already kept for 90 days
(`health_sync_runs`, readable by its owner only). No migration, no API change.

**F. Oura's Branding Guidelines.** Read them, and make Connect Oura and every mention of Oura
follow them, as Oura's API agreement requires. This has to be done before Oura is offered to
anyone outside development builds.

**G. Ready to switch Health on (prepared, not switched on).** Drafts for Harbir's approval, with
nothing changed:
- the Privacy Policy paragraph for iPhone-only Health (read on the phone, never stored);
- the App Store privacy label answers for health data;
- a check of each permission wording against what's actually read;
- a list of the switches to flip, in order.

Switching Health on for everyone stays its own decision, after the end-to-end test.

**Not in Phase 7:**
- any score, advice or alert;
- new metrics, such as Oura's VO₂ max, stress or resilience;
- trainers, followers or groupmates seeing health data;
- connecting Garmin, WHOOP or others directly;
- the manual sleep log, unless chosen (C).

## 3. Decisions for Harbir

**Decided 2026-12-04, as recommended:** A, B, D, E, F and G are in, and C is out (1). The
end-to-end test comes after Phase 7 is built (2). Building waits for his go-ahead.

1. **What's in:** A, B, D, E, F and G recommended; C left out.
2. **When the end-to-end test happens:** after Phase 7 is built (recommended), so one test covers
   everything, or before it, so the polish can include what the test finds. One development build
   either way.

## 4. As built (2026-12-04)

- **A. Which device:**
  - **What changed.** A metric's page has **Shown from** wherever more than one source measured it
    in the window (`ShownFrom`, `sourceChoice`), and the choice is saved to
    `health_metric_preferences` (`saveHealthPreference`).
  - **How it's used.** Health reads the choices with the rest of the data (`useHealthData`).
    `health_daily` already followed them for the shared metrics. HRV and temperature now follow
    them too (`metricInfo`): a choice is kept against the watch's metric, and Apple Health shows
    the watch's measure while Oura shows the ring's.
  - **Where the choices come from.** `health_daily`'s `other_sources` are carried into the summary.
- **B. Naps:**
  - **Apple Health** (`sleepNaps`): the night's own source's other sleeps that day, from 15
    minutes to 3 hours, apart from the night, at most three a day. They're numbered
    `nap:<day>:<n>`, so a sync clears the numbers a day no longer has without reading what's kept.
  - **Oura:** its `sleep` and `late_nap` periods.
  - **Where they show.** On the Sleep page under the night, from the night's own source only
    (the ring's first on a day with no night). They're never in the night's totals: the server's
    `refresh_health_sleep_totals` already left them out.
- **D. The pass:**
  - **Wording.** The Heart page's note now says changes are against your usual, and the pages a
    ring now fills say "a watch or ring". Every new part has its loading, empty and error states
    and VoiceOver labels.
  - **A Phase 4 bug fixed.** Health's deeper pages read data only when Apple Health was connected,
    so someone with just a ring saw empty pages. `HealthPreviewScreen` now counts an Oura
    connection, and a metric's page is titled with the ring's own name ("Temperature Deviation").
  - **Not done.** Dynamic Type and Reduce Motion weren't checked on a device; that's for the
    end-to-end test.
- **E. Sync history:** `SyncHistory` lists the last four syncs under Apple Health's and Oura's
  cards on Devices, from `health_sync_runs`, read again after each sync.
- **F. Oura's branding:**
  - **The guidelines.** The Branding Guidelines the agreement points to
    (`static.ouraring.com/pdfs/Oura_BrandGuidelines_v1.pdf`, v1, October 2020) cover only Oura's
    logo and wordmark: colours, clear space, minimum size, what not to do, and partner lockups.
  - **The agreement** (effective 2026-06-08) asks for no attribution. It allows the Oura name only
    as those guidelines describe, and never as the name, icon or branding of the app.
  - **Progresso complies.** It never uses Oura's logo (a generic ring icon stands in), names Oura
    only in plain text, labels each of Oura's figures as Oura's, and says nothing implying Oura
    endorses it. No code change was needed.
  - **Open.** Oura's commercial-use page asks for written permission before its brand is used
    commercially, and doesn't say whether an API integration counts. Ask Oura
    (branduse@ouraring.com) before Oura leaves Coming Soon, alongside applying for approval beyond
    10 people.
- **Testing:**
  - **Results.** App 4,900 tests, server 754, all passing.
  - **New tests.** The device choice, naps from each source, their clearing, sync history, and
    the ring-only pages.

## 5. G: drafts for switching Health on (for approval, nothing changed)

**The Privacy Policy.** In `apps/api/src/legal/privacy-policy.ts`'s `APPLE_HEALTH_KEPT`, after its
first sentence, add:

> If you use Health with just your iPhone, Progresso also reads your walking and running distance,
> flights climbed, walking speed, walking steadiness, walking asymmetry and double support time
> from Apple Health -- on your phone, each time Health shows them; like your steps, they never
> leave it.

In the same paragraph, change "and your sleep (when you were in bed and asleep, and its stages)"
to "and your sleep (when you were in bed and asleep, its stages, and any naps)". The Oura
paragraph is already written and shows only once Oura can be connected (Phase 4); the same "and
naps" applies to its sleep list.

**App Store privacy labels** (App Store Connect > App Privacy). Reading on the phone isn't
"collected" in Apple's sense; only what Progresso keeps is.
- **Health:** collected (Apple Health sync, Oura); linked to the user; not used for tracking;
  purpose App Functionality only.
- **Fitness:** collected (workouts already; now also steps, distance, active calories and exercise
  from Apple Health and Oura); linked to the user; not used for tracking; App Functionality only.
- **App Review:** the app's description should mention Apple Health; HealthKit data is never used
  for advertising or shared (guideline 5.1.3), which matches the Privacy Policy.

**Permission wording** (`app.config.js`'s development-build `NSHealthShareUsageDescription`).
Checked against what's read: steps; distance, flights and the walking measures on the phone; with
a watch, sleep (naps included), heart, breathing and activity, kept in the account. It matches.
At release it moves into `app.json` for every build, replacing the steps-only wording, with
background delivery (`background: true`).

**The switches, in order:**
1. Harbir approves the Privacy Policy wording above, which is then made in `privacy-policy.ts`.
2. App Store Connect: the privacy labels above.
3. The app:
   - `HEALTH_TAB_OPEN`, `HEALTH_PREVIEW_ENABLED` and `APPLE_HEALTH_SYNC_ENABLED` set to `true`
     (`OURA_OPEN` only once Oura is ready);
   - the permission wording and background delivery moved into `app.json`.
4. Render: `HEALTH_DATA_ENABLED=true`. This publishes the kept-data Privacy Policy and lets syncs
   save. Do it on the day the build that syncs goes out, so the policy never describes an app
   people can't have yet.
5. A new production build, through TestFlight to the App Store.
6. Oura, separately and when ready, in this order:
   - register the Oura application;
   - set `PUBLIC_API_URL`, `OURA_CLIENT_ID`, `OURA_CLIENT_SECRET` and `OURA_WEBHOOK_TOKEN` on
     Render;
   - Oura's brand permission and its approval beyond 10 people;
   - then `OURA_OPEN = true`.
