# Product

<!-- impeccable:product-schema 1 -->

## Platform

ios

## Users

- **Primary: people who already train.** Lifters who go to the gym regularly and want every set recorded, their progress shown and their friends alongside. They get the most from Progresso's depth: Last Time while training, records, muscle analytics, ranks.
- **Equally welcome: people getting started.** Progresso has to be good for someone new too: clear, encouraging and never overwhelming. The depth is there when they want it, never in their way (Harbir, 2026-12-02).
- **Trainers and their clients.** A personal trainer logs and follows clients' training (the Trainer Workspace: Clients, Activity, Sessions); the client sees it as their own.

## Product Purpose

A fitness app that records what a person actually does in the gym and makes it worth looking at. In order of priority (the master spec): record what the user actually does; remember their history; surface their previous performance while they train; identify meaningful progression; present achievements and statistics engagingly; combine training with nutrition. It surfaces useful information rather than dictating what to do, and it isn't primarily a workout-program app: people create and log their own workouts and splits.

Success: logging is fast enough to do between sets, and people feel like athletes whose performance is recorded and presented, not like they're filling in a spreadsheet.

## Positioning

**An athlete's honest record** (Harbir, 2026-12-02): your training recorded exactly as it happened, never invented, and presented like an athlete's profile -- stats, records, the muscles you've worked, your rank. Friends, cardio and nutrition sit around that record. Logging apps (Hevy, Strong) record but don't present; nutrition apps (MyFitnessPal) and social ones (Strava) cover one side. Progresso's difference is the honest record shown as an athlete's.

## Operating Context

- **In the gym, mid-workout:** one hand, between sets, sweaty, glancing. Sets save as they're typed; Last Time shows what was done before; a split's day can run as a guided workout. Group workouts with friends, and a trainer's live session with a client.
- **After training:** a workout's page, sharing it (the share card), reviewing progress -- top sets, records, muscles, cardio -- and achievements as they unlock.
- **Through the day:** logging food (several times a day, with Nutrition in the membership), the Friends feed, likes and comments.
- **Outside the app:** Home Screen widgets (Today's Nutrition, Next Workout, Today's Steps), the Lock Screen workout card during a workout, local reminders, Apple Health steps.

## Capabilities and Constraints

- **Training:** workout splits, live workouts (guided or free), warm-up and drop sets, cardio in a workout, group workouts, logging and editing past workouts, a 396-exercise built-in library with guides plus people's own exercises.
- **Progress:** top sets, rep PRs, true 1RMs (only from a logged 1-rep set), the muscle heat map, cardio, steps.
- **Social and the rest:** profiles (private by default), follows, a Friends feed, likes and comments, Find People; achievements and lifetime ranks; nutrition and micronutrients; a free membership choice (Workouts; Workouts + Nutrition; Everything) that decides which parts show.
- **Platform:** Expo SDK 58 / React Native, built for iPhone. Android has an emulator test build but is on hold until iOS is "in the perfect place". Dark only.
- **Needs Harbir's approval first:** AI features, server-sent push beyond what's built, leaderboards, and anything else beyond the current feature set (CLAUDE.md lists what's approved).
- **Waiting on Harbir's own material:** Workout Programs are Coming Soon until he sends his programs (never generated), and exercise demonstration videos wait for his licensed videos (never rendered, generated or sourced).
- **Terms to keep straight:** top set, rep PR, true 1RM, Last Time, warm-up, drop set, split, guided workout, Achievement Points (AP), rank. CLAUDE.md defines each.

## Brand Commitments

Harbir made each of these binding on every future design (2026-12-02):

- **The name Progresso and its P mark**, as they are.
- **Harbir's own art:** the heat-map figures, the Browse by Muscle tiles, the rank emblems and the other pictures he made. Used as he made them, never replaced by stand-ins.
- **Honest numbers:** missing is never shown as 0, and nothing is estimated or invented -- no recovery, readiness or fatigue score of Progresso's own.
- **Trainers and clients:** every design has to work for a trainer logging for a client, not only for one person's own training.

The master spec's reference for presenting a person's stats is the idea of an athlete card (as in EA FC's Ultimate Team): the concept only, never its branding or assets. The redesign brief (2026-12-02): a distinctive Progresso identity, never a copy of Apple Fitness or any other existing app.

## Evidence on Hand

- Harbir's art in the repo: `apps/mobile/assets/muscle-heatmap`, `apps/mobile/assets/muscle-groups`, `apps/mobile/assets/guide-cards`, `apps/mobile/assets/exercise-renders`, the rank emblems (drawn in code), the theme and launch photos, and the app icons (`assets/icon.png`, `assets/icon-classic.png`).
- No testimonials, user counts, reviews or press exist. Never invent them.
- No exercise demonstration videos yet (licensed videos to come).

## Product Principles

1. **Record, never invent.** Every figure comes from what was logged. A gap is shown as a gap.
2. **Fast at the rack.** Logging never waits on the app or asks for more than the set needs.
3. **Depth on demand.** Everything an experienced lifter wants is there; nothing a newcomer must get past first.
4. **Surface, don't dictate.** Suggestions such as the progression cue are never orders, and nothing judges a quiet week or a lighter set.
5. **The person decides who sees what.** Private by default; only the owner changes their own record.

## Accessibility & Inclusion

VoiceOver labels and actions throughout (including actions for what a gesture does), Reduce Motion honoured everywhere, 44pt touch targets, and readable at large text sizes. It's used one-handed and at a glance mid-set, so targets and figures need to read and work from arm's length.
