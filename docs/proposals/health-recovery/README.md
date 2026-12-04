# Recovery and personal baselines — Phase 6 proposal

Status: **built and approved (2026-12-04, "Approve 6, then plan Oura"), development builds only, untested.** Phase 5 (Health on
real data) was approved on 2026-12-04 ("Phase 5 approved"). Harbir chose every recommendation in
§9 the same day and said to start building. Built in `apps/mobile/src/health/data`
(`baselines.ts`, `recovery.ts`, `insights.ts`), with nothing stored, no migration and no API
change. Built as proposed, plus one detail: while a usual is learned, the 7-day comparison
also uses only the same source's days. Phase 4 (Oura) is planned in docs/proposals/health-oura/README.md;
Phase 7 (polish) needs its own approval.

## 1. What Phase 6 adds

Today (Phase 5) a figure is compared with the 7 days before it ("+4 ms"). Phase 6 gives each
daily metric **your usual**: the range your own recent days fall in. A figure can then say whether
it's within your usual, above it or below it. The Recovery signals are read against it, and a short
list of **insights** says what your own data shows, each with what it's drawn from.

There's still **no score**: no readiness or recovery number of Progresso's own, no percentage and
no "strain".

## 2. What exists today

| Area          | Today (Phase 5)                                                                                                                                          | Phase 6                                                                          |
| ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| Comparisons   | A day against the average of the 7 days before it; this week against last (`healthSummary.ts`'s `readingFor`, `HealthPages.tsx`'s `weekChange`)          | A day against its usual, once there's enough data. This week against last stays. |
| Data in hand  | The last 90 days of `health_daily` and the nights, read as a page opens (`useHealthData`). iPhone alone: 60 days read on the phone (`readIPhoneHealth`). | Enough for a 30-day usual for every day the 7D and 30D views show.               |
| Charts        | `Columns` already takes a `band` (built for the prototype's usual range, unused since Phase 5)                                                           | The usual range is that band.                                                    |
| Change colour | The accent when a change is the better way (higher HRV, lower resting heart rate), otherwise the quiet text colour; never red                            | Unchanged                                                                        |
| Training      | Progresso's own workouts (the all-time history, read once a sign-in)                                                                                     | Says which days were training days, for insights                                 |
| Stored        | —                                                                                                                                                        | Nothing new (§6)                                                                 |

## 3. Your usual

### How it's worked out

- **The 30 days before the day**, never the day itself, so a day isn't compared with itself.
- **Only readings from the same source** as the day's own reading. A new watch learns its own usual
  and is never mixed with the old one's. (Different measurements are already different metrics:
  Apple's HRV is SDNN, Oura's is RMSSD.)
- **At least 14 of those 30 days need a reading.** Until then the figure says _Learning your usual
  · 9 of 14 days_ and keeps Phase 5's comparison with the 7 days before.
- **Typical** is the median of those readings.
- **The usual range** runs from the 10th to the 90th percentile: the range 8 of every 10 of your
  days fell in, leaving out the highest and lowest tenth. Percentiles are used rather than an
  average and standard deviation, so one odd night (illness, a watch worn loose) doesn't stretch
  the range.
- **Each range has a minimum width** (the table below). A range narrower than that is widened
  evenly around the typical value, so a day is never "above your usual" by less than the device's
  own rounding.
- It's worked out again for every day shown, from what's already read. A past day is read against
  its own usual at the time. Nothing is stored.

| Metric                                               | Usual range                        | Minimum width   |
| ---------------------------------------------------- | ---------------------------------- | --------------- |
| HRV                                                  | ✓                                  | 6 ms            |
| Resting heart rate                                   | ✓                                  | 2 bpm           |
| Heart rate (the day's average)                       | ✓                                  | 2 bpm           |
| Respiratory rate                                     | ✓                                  | 0.6 breaths/min |
| Blood oxygen                                         | ✓                                  | 2 %             |
| Wrist temperature                                    | ✓                                  | 0.2 °C          |
| Sleep (time asleep)                                  | ✓                                  | 30 min          |
| Steps                                                | ✓                                  | 1,000           |
| iPhone alone: walking + running distance             | ✓                                  | 0.5 km          |
| iPhone alone: flights climbed                        | ✓                                  | 2               |
| iPhone alone: walking speed                          | ✓                                  | 0.2 km/h        |
| iPhone alone: walking asymmetry, double support time | ✓                                  | 2 % each        |
| VO₂ Max, heart rate recovery, walking steadiness     | — measured now and then, not daily | —               |

### How it's shown

- **A day's figure** says _Within your usual_, _Above your usual_ or _Below your usual_, coloured
  as changes are today. The words never judge: there's no "good", "bad" or "warning".
- **A metric's page**: on 7D and 30D, the usual range is a faint band behind the columns, with
  _Your usual: 52–64 ms · from your last 30 days_. 90D shows weekly averages and has no band,
  because a range of days isn't a range of weeks.
- **Tiles and rows**: the line that says "+4 ms" says _Within your usual_ instead, once there's a
  usual.
- **iPhone alone**: the same for its daily metrics. The Steps ring measures today against your
  typical day (the median), and Mobility is each metric against your own usual range, as the
  approved iPhone-only design has it. It's never compared with a population norm.
- **Metrics measured now and then** (VO₂ Max, heart rate recovery, walking steadiness): the latest
  reading, when it was made, and the change from the reading before it.

## 4. Recovery

- **The signals**: HRV, resting heart rate and sleep, plus respiratory rate and wrist temperature
  where they're measured. Each says _within_, _above_ or _below your usual_, on the Recovery page
  and in the overview's signals.
- **One line names them and never scores them**: _All within your usual_, _Resting heart rate above
  your usual_, or _HRV below your usual and resting heart rate above it_.
- **Optional (decision 3).** When HRV is below its usual and resting heart rate is above its usual
  on the same day, one fixed line goes under them: _These often move this way after hard training,
  short sleep, illness, alcohol or stress._ It never says "you should rest" or "you're not
  recovered".
- _This week against last_ stays on the Recovery page as it is.
- **With Oura** (Phase 4, later): Oura's own Readiness, labelled as Oura's. It's never re-scored or
  blended.

## 5. Insights

A few plain sentences about what the person's own data shows.

- They're worked out on the phone, from what Health already reads and Progresso's own workouts.
- Each one needs its minimum data, and is said only when the difference is at least the metric's
  minimum width. There's never "your HRV was 0.4 ms higher".
- They say what happened, never why or what to do: "after", never "because". No advice and no
  medical words.
- At most three show on the overview. All the current ones are on an Insights page, each with what
  it's drawn from ("Sleep · 30 nights"). They're never shown as good or bad.
- iPhone-only Health gets none in this phase, since it has no sleep or heart data.

| Insight                                      | Example                                                                                      | Needs                                               | Said when                                                                     |
| -------------------------------------------- | -------------------------------------------------------------------------------------------- | --------------------------------------------------- | ----------------------------------------------------------------------------- |
| A signal outside your usual for days running | "Resting heart rate has been above your usual for 3 days."                                   | A usual                                             | 3 or more days running (HRV, resting HR, respiratory rate, wrist temperature) |
| Bedtime                                      | "In bed within 30 min of your usual bedtime on 6 of the last 7 nights, up from 3."           | 14 nights in the 30 before                          | The count changed by 2 or more nights from the week before                    |
| Sleep after training days                    | "Over the last 30 days you slept 25 min longer after rest days than after training days."    | 5 or more nights after each kind of day, in 30 days | A difference of 20 min or more                                                |
| HRV after training days                      | "Over the last 30 days your HRV was 6 ms lower the day after training than after rest days." | 5 or more days after each kind of day, in 30 days   | A difference of at least HRV's minimum width (6 ms)                           |

- **A training day** is a day with a finished workout. That's Progresso's valid workout: a finished
  set, or cardio.
- **Your usual bedtime** is the median of the nights in the 30 before. It's counted as hours after
  6 PM, so midnight isn't a cliff, using the `hoursAfterSixPm` the sleep chart already uses.

## 6. Where it's worked out: on the phone, with nothing stored

Recommended: pure functions in the app (`health/data/baselines.ts`, `health/data/insights.ts`),
working from the 90 days Health already reads.

- There's no migration, no API change, and nothing new stored or sent, so the Privacy Policy and
  App Store labels don't change because of it.
- The Phase 2 proposal's `health_baselines` table isn't built. It would only be needed if something
  away from the phone used a usual (a push notification, a widget, a trainer), and each of those
  would need its own approval anyway.
- The cost is a few hundred numbers sorted per page, which isn't noticeable.

## 7. What Phase 6 never does

- No readiness, recovery, strain or sleep score of Progresso's own, no percentage and no colour-coded
  verdict.
- No advice to train, rest or see a doctor; no diagnosis; no alerts or notifications from health
  data.
- No population norms ("normal for your age"), only your own days.
- Nothing is shared with followers or trainers, or on the feed.
- Development builds only, like the rest of Health, until Harbir switches it on for everyone.

## 8. Building it (once approved)

1. **`baselines.ts`**: the usual for a metric on a day (the 30 days before, the same source, 14 at
   least, percentiles, minimum widths). Tested on missing days, a change of source, steady metrics
   and too little data.
2. **Showing it**: `readingFor` and the iPhone figures say within, above or below (or Learning).
   Tiles, rows, the Recovery page and metric pages show it, with the band on 7D and 30D.
3. **`insights.ts`**: the four rules, each tested at its edges (one night short, a difference just
   under the line).
4. **Insights come back, real**: the overview's Insights block and the Insights page.
5. **Finishing**: CLAUDE.md and DESIGN.md updated; every test, type check and lint passing.

There's nothing to apply to production.

## 9. Decisions for Harbir

**Decided 2026-12-04:** a 30-day usual, the middle 80% (1); worked out on the phone, nothing
stored (2); the signals named plus the one fixed line (3); all four insights (4). The metrics
measured now and then (5) as recommended unless he says otherwise.

1. **Your usual**: the 30 days before, at least 14 days, the middle 80% (recommended).
   - _Alternative:_ 60 days. Steadier, but slower to follow a real change.
   - _Alternative:_ the middle 50%. Tighter, so about half of days would read as outside your usual.
2. **Where it's worked out**: on the phone with nothing stored (recommended), or a server table.
3. **Recovery**: name the signals, plus the one fixed line when HRV and resting heart rate move
   together (recommended), or names only.
4. **Insights**: the four above (recommended), or none until Phase 7.
5. **Metrics measured now and then**: the latest reading and the change from the one before
   (recommended).
