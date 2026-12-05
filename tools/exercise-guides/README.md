# Exercise guides: demonstration videos

The Exercise Guide (`apps/mobile/src/exercises/guide/ExerciseDemoGuide.tsx`, Harbir's design,
laid out after his reference on 2026-12-04) plays an exercise's demonstration video on a white
stage at its top, edge to edge, muted and round and round with no controls -- the page's only
picture.
**The videos are Harbir's licensed videos, to be added later** -- nothing is rendered or generated
here (a 3D character pipeline was started and dropped at his call, 2026-11-27). Only add a video
whose licence covers showing it in the app.

It began as a pilot of one exercise (`pl-t-bar-row-upper`) and is now every exercise Harbir sends
a video for (his call, 2026-12-04) -- `demos.json` lists them. Until one has a video, the guide
shows the exercise's own picture where the video goes; with one, the video replaces every old
picture. A video for an exercise the library hasn't got
needs that exercise made first (`supabase/catalog`, its poses and a migration, applied only with
his approval).

## Adding a video

1. Put the files in `apps/mobile/assets/exercise-guides/<slug>/`:
   - `demo.mp4` -- the video (H.264); and `demo.json` -- `{"seconds": 18.0, "width": 1080, "height": 720, "audio": false}`
     (his videos so far: 512 x 512, a few seconds, silent -- a GIF is made an H.264 MP4 first)
   - optionally `poster.webp` (its first frame), `step-1.webp`... (a still for each Step-by-Step
     step) and `equipment.webp` (the machine, for Equipment & Details)
2. List the slug in `demos.json` (it must be an active built-in).
3. Run `python tools/exercise-guides/publish.py`, which writes the app's
   `exerciseDemos.generated.ts` (never edit that by hand).

Sound is offered only for a video with `"audio": true`.
