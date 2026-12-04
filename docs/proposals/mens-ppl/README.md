# Men's Push / Pull / Legs — proposal

Status: **decided and built 2026-12-04, awaiting Harbir's review** (app only; it reaches phones in the next build). Harbir's brief (2026-12-04): a ready-made Push /
Pull / Legs for men, with three days, each exercise's alternatives and 3 sets of 8–12. He chose
every recommendation in §4: the main Push / Pull / Legs title, programs switched on with only
ready ones listed, recommended to men who train 3 or 6 days, and 8–12 set per exercise.

## 1. Where it fits

Progresso already has the system for this. **Workout Programs** (`apps/mobile/src/programs`,
docs/WORKOUT_PROGRAMS.md) are Harbir's own programs:
- A program's days, exercises, sets, rep ranges, notes, tips and alternatives go in
  `programContent.ts`, keyed to his catalogue.
- Its pages already exist: Overview, Schedule and each exercise with an Alternatives tab.
- **Use Program** makes it an ordinary split of the person's own, active, each day's plan with its
  sets.
- Onboarding's split question recommends written programs from their answers (days a week, goal,
  equipment, level, priorities).

The whole system is switched off ("Coming Soon", `PROGRAMS_OPEN`) until programs are sent, and
**this is the first**. His catalogue already has Push / Pull / Legs, with **3-Day** and **6-Day**
variations, a **Glute-Focused** pair and a **No Direct Glutes** pair, all empty. So this is
content plus a few small additions, not a new structure:
- no migration and no API change;
- the existing exercise library, live workout, progression cues and rep-range exceptions as they
  are.

The split presets (Start From a Preset) hold only day names and muscle groups, no exercises, so
they can't carry this. Their Push / Pull / Legs stays as it is.

## 2. The program

**One three-day rotation for both schedules:** Push → Pull → Legs, repeated. A split moves on to
the day after the last one done, and a rest day is a day without a workout, so 3-Day and 6-Day are
the same split, run once or twice a week. Its Schedule page shows the week (6-Day: Push, Pull,
Legs, Push, Pull, Legs, Rest; 3-Day: one round, with rest days between). Every exercise is
**3 sets of 8–12**. The line under each exercise names the part of the muscle it's for ("Upper
chest"), so a swap keeps that aim. The program states no rest times, tips or guidance, so none
are added.

Each exercise is matched to a built-in. **Bold** marks the first choice; a mark after an exercise
means a match to check (§3).

### Push — chest, shoulders, triceps

| For | Exercise | Alternatives (in order) |
| --- | --- | --- |
| Upper chest | **Machine Incline Chest Press** | Smith Machine Incline Bench Press · Incline Dumbbell Bench Press |
| Mid chest | **Pec Deck** | Cable Fly · Machine Chest Press · Dumbbell Bench Press · Barbell Bench Press |
| Front delts | **Machine Shoulder Press** | Smith Machine Shoulder Press · Seated Dumbbell Shoulder Press |
| Side delts | **Machine Lateral Raise** | Single-Arm Cable Lateral Raise · Dumbbell Lateral Raise |
| Triceps | **Cable Triceps Pushdown — Straight Bar** ① | Machine Triceps Extension · Overhead Cable Triceps Extension — Rope ① · Overhead Dumbbell Triceps Extension |

### Pull — back, shoulders, biceps

| For | Exercise | Alternatives (in order) |
| --- | --- | --- |
| Upper and mid back | **Chest-Supported T-Bar Row — Upper Handles (Pronated Grip)** (elbows out) | Machine Seated Row — Wide Overhand Grip (its chest pad) · Seated Cable Row — Wide-Grip Straight Bar |
| Lats | **Lat Pulldown — Wide-Grip Straight Bar** | Lat Pulldown — Neutral-Grip Parallel Handle · Assisted Pull-Up · Plate-Loaded Lat Pulldown ② |
| Lats and mid back | **Seated Cable Row — Close-Grip V-Handle** (elbows in) ① | Machine Seated Row — Neutral Grip ② · Seated Cable Row — Single-Arm D-Handle |
| Rear delts | **Reverse Pec Deck** | Cable Rear Delt Fly · Dumbbell Rear Delt Fly (Reverse Fly) |
| Biceps | **Machine Preacher Curl** | Barbell Preacher Curl (EZ-bar) · Incline Dumbbell Curl · Cable Biceps Curl — Straight Bar ① |
| Biceps (hammer) | **Cable Biceps Curl — Rope** | Hammer Curl · Cross-Body Hammer Curl · ~~Hammer Curl Machine~~ ③ |

### Legs — hamstrings, quads, adductors, calves

| For | Exercise | Alternatives (in order) |
| --- | --- | --- |
| Hamstrings and glutes | **Romanian Deadlift (RDL)** | Smith Machine Romanian Deadlift · Dumbbell Romanian Deadlift · ~~Barbell RDL~~ ④ |
| Quads | **Hack Squat** (feet low on the platform, for the quads) | Leg Press (feet low) · Smith Machine Squat |
| Hamstrings | **Seated Leg Curl** | Lying Leg Curl · Standing Leg Curl (one leg at a time) |
| Quads | **Leg Extension** | Single-Leg Extension · ~~Cable Leg Extension~~ ③ |
| Adductors | **Hip Adduction** | Cable Hip Adduction |
| Calves | **Standing Calf Raise** (the machine) | Smith Machine Calf Raise · ~~Standing Calf Raise Machine~~ ④ |

The Legs day lists no glutes: it has no glute exercise of its own. The RDL still works them.

## 3. The matches to check

- **① A handle chosen.** The library keeps each handle as its own exercise, and the brief names
  none. Proposed: the straight bar for the pushdown and the cable curl, the rope for the overhead
  extension, and the V-handle for the close-grip row.
- **② The nearest built-in.** "Machine Pulldown" → Plate-Loaded Lat Pulldown (the only machine
  pulldown). "Close-Grip Machine Row" → Machine Seated Row — Neutral Grip.
- **③ Not in the library.** Hammer Curl Machine and Cable Leg Extension. Left out, so those two
  have one fewer alternative. Adding them as built-ins means a drawing and a render each.
- **④ The main exercise again.** "Barbell RDL" is the Romanian Deadlift, and "Standing Calf Raise
  Machine" is the Standing Calf Raise. Left out.

## 4. Decisions for Harbir

1. **Its title in the library:** the main **Push / Pull / Legs** (3-Day, 6-Day, recommended — the
   standard PPL, with Glute-Focused PPL as its glute version); **Push / Pull / Legs (No Direct
   Glutes)**; or a new **Men's Push / Pull / Legs** title.
2. **Switching programs on:** list **only programs that are ready** (just this one for now) and
   take Workout Programs out of Coming Soon (recommended); list every title, with only this one
   opening; or development builds only, for now.
3. **Who onboarding recommends it to:** **men** who train 3 or 6 days a week (recommended — it's a
   men's program); or anyone whose answers fit, whatever their sex. Either way, never someone who
   puts glutes first.
4. **Rep ranges:** someone whose own range isn't 8–12 (an experienced lifter starts on 5–10).
   **Use Program sets 8–12 as each of its exercises' own range** (recommended): the per-exercise
   ranges they can change any time, never over one they set themselves. Or keep their own range.

## 5. What gets built (once decided)

- **Content:** the program in `programContent.ts`, checked by the catalogue's tests (every slug an
  active built-in, no alternative that repeats its exercise).
- **One rotation for 3-Day and 6-Day:** the catalogue's check that a variation has as many days as
  days a week allows a rotation that repeats evenly, and the Schedule page shows the week.
- **Swap before using it:** each exercise on the program's day page offers its alternatives. The
  one picked goes into the split; the first is picked until another is.
- **Swap afterwards:** in the split's day plan, an exercise from the program offers the same
  alternatives in place of it, so its aim stays. The sets stay as they are.
- **Reps:** per §4.4, through the existing rep-range exceptions. Sets live in the split's plan, as
  now.
- **Onboarding:** its recommendations read the person's sex where §4.3 says so.
- **UI:** a pass with the Impeccable and Apple Design skills, in the app's look (DESIGN.md).
- **Tests:** the program's content, the swaps, the activation with ranges, and the
  recommendation.
- **Release:** everything is app-side, so it reaches phones in the next build.
