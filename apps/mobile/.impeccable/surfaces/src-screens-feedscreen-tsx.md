---
version: 1
slug: "src-screens-feedscreen-tsx"
primary_target: "src/screens/FeedScreen.tsx"
related_targets: []
---

Scope: Feed, the app's home tab, and the app shell around it (tab bar, header) -- the first surface of the app-wide redesign (Phase 2, section 1). Mode: operate.

Audience and job: a lifter opening the app to see what's up next and start it in one tap, and to see friends' finished workouts. Newcomers must read it without knowing powerlifting.

Constraints: PRODUCT.md's brand commitments; Harbir's pinned choices (warm near-black and amber, mono numbers lead, rows over cards, no eyebrows or icon circles, premium from touch: press, springs, haptics; one signature look). Every existing Feed feature stays.

Unresolved: whether themes stay as accent-only choices (approved in principle: one signature look); the holiday layer is opt-in.

## Direction contract

THESIS: Every set is an attempt, and three white lights say it counted: the honest record as a meet's attempt card. It refuses the category default of stacked stat cards, rings and a blue Start button.

OWN-WORLD: Warm near-black ground #12110F; raised #1C1916 for the one hero only; chalk #ECE7DD for the lights; amber #D99A50 for the one action, the selection and records; hairlines at 10% warm white. Barlow Condensed 600/700 for titles and names (scoreboard lettering), Barlow 400/500 for body, JetBrains Mono tabular for every figure. Rows on hairlines; planned sets are attempt boxes (6px radius, hairline edge); three dots mark done; PR is a small amber-edged mono mark.

STORY: The lifter sees what's up next with last time's numbers inside its attempt boxes, starts it in one tap, and sees friends' finished workouts with their top sets lit.

FIRST VIEWPORT: A large left title "Feed" (36pt condensed) with the bell and + at 44pt; the next workout as the one raised card -- its name at 28pt, Day N of M, exercise rows with attempt boxes, last time's figure faint in the first, and a full-width amber "Start Push Day" at 48pt; "Friends"; finished workouts as hairline rows (initials avatar, name and when, the workout at 21pt, a mono meta line, likes and comments, top sets each with three lit dots and a PR mark); the tab bar.

FORM: Meet Day -- the powerlifting meet's attempt card and judges' lights; #1 of my seven grounded candidates, chosen as IMPECCABLE'S PICK over the assigned #5 (Results Sheet). seed:6e995c7d581ccdd5. Signature interaction: a set saved fills its attempt box and lights its three dots left to right (60ms apart, critically damped) with a selection haptic; a PR adds the amber mark with a success haptic. Motion grammar: press-down scale to 0.97, springs at damping ratio 1 and response 0.3s, momentum springs (0.85) only after a flick, no entrance cascades, a crossfade under Reduce Motion.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
