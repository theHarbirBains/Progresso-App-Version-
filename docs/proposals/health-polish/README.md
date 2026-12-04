# Health polish — Phase 7 proposal

Status: **proposed 2026-12-04, not built.** Phase 4 (the Oura Ring) was approved the same day
("Approve phase 4"), untested like Phases 3, 5 and 6. Nothing here is built until Harbir picks
what's in (§3) and says to build it.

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
