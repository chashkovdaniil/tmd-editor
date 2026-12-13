# tmd-editor

**A plugin to manage and edit workout .tmd files in a convenient custom interface.**

---

## Features

- Custom workout editor with support for:
  - Adding, deleting, and editing exercises and sets
  - Autosave
  - Parsing and serializing the .tmd format
- Context menu:
  - Create an empty workout with the current date as its default name
  - Duplicate a .md or .tmd file as an independent workout
- Delete and edit exercises with confirmation dialogs
- Rename the file directly from the editor, with emoji support and quick date insertion

---

## SQLite catalog (prepared separately from workouts)

After layout is ready, the plugin creates `Тренировки/workouts.sqlite` and
the `main.tmd` overview in the same folder if missing. It prefers a root
«Тренировки» folder, otherwise a single existing nested folder with that name.
If none exists it creates the root folder. If several nested folders match
with no root match, nothing is created. **Подготовить каталог SQLite** retries
the same setup from the command palette.

A fresh database starts empty at schema version 2. It applies
[`catalog-v1.sql`](src/sql/catalog-v1.sql) followed by
[`workouts-v2.sql`](src/sql/workouts-v2.sql). The catalog tables are
`exercises` and `muscle_groups`. Exercise IDs can be copied unchanged from the JSON catalog;
`one_rep_max` and `aliases_json` can preserve its optional `1RM` and
`aliases` fields. `muscle_group_id` is an optional link to the primary
muscle group. Do not copy `category_id` as a muscle group ID unless you've
verified the mapping. Enable `PRAGMA foreign_keys = ON` on any connection
you use to import data, and run `PRAGMA foreign_key_check` after import.
Workout history adds three tables:

| Table | What it stores |
| --- | --- |
| `workouts` | Date in `YYYY-MM-DD`, optional title and notes. Multiple sessions can share a date. |
| `workout_exercises` | Each occurrence of a catalog exercise in a workout, its 1-based position, and optional notes. The same exercise can occur twice. |
| `workout_sets` | Each set's 1-based position within an exercise occurrence, decimal kilograms, integer repetitions, and an `extra_json` object for optional metrics such as RPE or rest time. |

Order by `position` explicitly. Positions are unique within each parent and
need not be contiguous. Weight and reps can be `NULL` if not recorded; zero
is distinct from missing. Frequently queried metrics can become typed columns
in a later schema version. Legacy nonnumeric cells and custom columns would
need an explicit import policy; no JSON importer is run.

An existing v1 file is not upgraded by the plugin. If it's still empty, use the
new empty v2 file. If it has data, back it up and apply only `workouts-v2.sql`
to a copy with a client that stops on the first error (e.g.
`sqlite3 -bail workouts-copy.sqlite < workouts-v2.sql`). Then verify
`PRAGMA user_version` returns 2, `PRAGMA integrity_check` returns `ok`,
and `PRAGMA foreign_key_check` has no rows. The v2 script adds tables without
rewriting the catalog rows.

The marked `main.tmd` lists SQLite workouts newest first. The current year shows
months without a year heading; earlier years are grouped into collapsible years
and months. On opening the view, the latest populated month is expanded even if
it is in the archive. **Схема SQLite** displays the schema and up to 20 sample
rows per table. The dashboard reloads the local database on vault events and
checks file metadata every five seconds without resetting open sections or
discarding a workout draft. It does not force iCloud to sync or read a separate
WAL file. Setup does not replace existing databases or an unmarked `main.tmd`.
WASM is bundled for offline use.

Opening a workout shows all exercises and sets on one scrollable page. Edit
weight and repetitions in place, or use the set controls to add, copy the
previous set, clear both fields, clear repetitions only, or delete. Each
exercise card supports notes, a name change for this workout, and removal from
this workout. **+ Упражнение** inserts after that card and uses the SQLite
catalog; a new name is added to the catalog on save. Use **Начать тренировку** to start a draft for the current local date.
If a workout is scheduled for today, its muscle group and intensity supply
the title. The most recent matching workout supplies exercises, set order
and weights, with blank repetitions. When no workout matches or today is
a rest day, the editor starts with an empty list. Opening the template alone
does not create a database record. The trash button on a saved workout asks for confirmation before
removing that workout and its sets from SQLite. The catalog stays intact.

The pencil in the workout header edits its date, muscle group, intensity and
optional name. **Готово** applies the changes and schedules an automatic save. The group and intensity are
part of the display title, so changing one workout leaves the schedule and
catalog entries intact.

The library icon next to schedule settings opens **Упражнения** and **Группы**.
Use **+** to add a catalog entry, or select a row to open its details. Rename a
group with the pencil button. Adding an exercise from a group preselects it.
Editing an exercise changes its catalog name, group and optional 1RM in kg.
Existing workouts keep their links to the same IDs.

The exercise chart shows the maximum recorded weight or repetitions per set
for up to 12 recent workouts with that metric. Select a point to see its date
and value. Axis labels show the range without selecting a point. Both history
and charts require at least two sets with positive reps for the same exercise
in one workout. Single sets and weight-only rows remain
editable and can carry over into a planned workout.
The catalog and history on this screen use SQLite only.

SQLite editing requires schema v2. Workout and set edits save automatically
after 450 ms of inactivity. Going back waits for pending writes. The editor
also requests a flush on backgrounding and when unloading the file. If input
is invalid or the database changed externally, correct the draft, retry, or
discard pending edits. Conflict checks do not merge changes across devices.

The separate schedule screen supports either an interval with a configurable
number of rest days, or selected weekdays, and a configurable cycle of muscle
groups and intensities. The plan lives in the same `workouts.sqlite` as the
workout history. Schedule changes do not create or modify any workouts.

**Legacy workout files.** Normal workout files and the existing exercise
picker still use their JSON code paths. The plugin does not import historical JSON into SQLite. Populate it separately.
With iCloud, edit from one device at a time and allow sync to complete.

### SQLite set hints

For light and heavy workouts, empty fields show placeholders only. Without a
positive 1RM, the editor uses the most recent earlier workout of the same
intensity with at least two completed sets for that exercise. Set positions
are matched without shifting gaps. A missing weight stays blank.

With 1RM, the weight range is 55–65% for light and 75–85% for heavy.
The repetition estimate interpolates the mean repetitions to failure at
5 percentage point intervals in [Nuzzo et al., figures 2–4](https://doi.org/10.1007/s40279-023-01937-7).
The model uses separate tables for Жим лёжа and Жим ногами. It rounds
the estimate and subtracts a chosen reserve of three reps for light days or
two for heavy days. These are adjustable training assumptions in the code,
not an individual measurement. Estimates are for a fresh set. The editor
does not extrapolate beyond 50–95% or show nonpositive targets.

## Workout files

The editor opens `day.tmd` and reads its exercises from `day.json` in the
same folder. The .tmd file is normally empty or contains only the optional
`[[title]]`. Tables are rendered from JSON and exercise edits only update
the JSON. A shared introductory note is stored as `workout_note` on the first
row. When no exercises remain, the header preserves this note until a new
row is added. Do not edit a workout using a legacy version of the plugin.

```json
[
  {
    "position": 1,
    "name_id": 16,
    "sets": [
      { "position": 1, "weight": 70, "reps": 10 },
      { "position": 2, "weight": null, "reps": null }
    ]
  }
]
```

Positions start at 1. Exercises may include a string `note`. Blank cells
are null. Text values such as band colors are preserved. If JSON is missing,
opening a legacy .tmd imports its exercise tables, verifies the JSON and
removes the imported tables. A numbered copy with identical header can
inherit the source JSON. If the companion is missing for a header-only file,
wait for sync or restore the JSON from backup. Invalid JSON or unresolved
IDs stop loading instead of overwriting either file.

Use the plugin's duplicate command and the editor's rename button to keep
both files together. For older .md notes, use **Duplicate as tmd**. A .md
file itself still opens in the standard Obsidian editor. Back up the entire
workout folder, including its catalog, when moving to another vault.

## Exercise catalog

Place `Данные/Упражнения.json` in your workout folder. The editor checks the
current folder and its parents up to the vault root each time you add or rename
an exercise. The closest catalog wins.

```json
[{"id": 16, "name": "Жим лёжа", "category_id": 1, "1RM": 120}]
```

Optionally add `Данные/Категории.json` beside it for muscle group labels and search.

```json
[{"id": 1, "name": "Грудь"}]
```

Type part of a name or group, then click a suggestion or use the arrow keys
and Enter. The workout references the selected exercise by its stable `id`.
Keep IDs unchanged when renaming or reordering catalog entries. Optional
`aliases` are alternative names used during import. Missing IDs are assigned
automatically. New names are added with null category and 1RM. If no catalog
exists, it is created under `Данные` next to the workout. The categories
file is read-only.

### Weight hints

Set an optional positive numeric `1RM` in kilograms. A standalone Cyrillic
`л` in the filename (e.g. `05.12.26➡️л.tmd`) shows 55–65% of that weight in
empty `Вес` fields. A `т` shows 75–85%. For 120 kg the hints are 66–78 kg
and 90–102 kg. Neither hint is saved. Files with both markers or neither
marker show no hint. Names match regardless of case, extra spaces or е/ё.

## Checks

Run `npx tsc --noEmit` and `node --test tests/workoutStore.cjs` after installing dependencies.

## CI build

Use the project CI entrypoint to install dependencies from `package-lock.json`
and build the plugin:

```bash
npm run ci:build
```

The command runs `scripts/ci-build.sh`, which executes `npm ci` and
`npm run build`.

GitHub Actions uses the same entrypoint:

- pull requests to `main` run a build check and upload `dist/main.js` plus
  `dist/manifest.json` as an artifact;
- pushes to `main` bump the patch version in `manifest.json`, `package.json`,
  and `package-lock.json`, then build and create a release with the built
  plugin files attached.

---

## Screenshots

- **Main Editor**

[SCREENSHOT: main editor interface]

- **Context menu with create/duplicate buttons**

[SCREENSHOT: Context menu]

- **Exercise deletion dialog**

[SCREENSHOT: exercise deletion confirmation dialog]

- **Edit exercise name dialog**

[SCREENSHOT: exercise name edit dialog]

- **File rename dialog with emoji and date**

[SCREENSHOT: file rename dialog]

## Feedback

Feel free to send your suggestions and feedback — the plugin is actively developed! 


### SQLite screen components

`main.tmd` uses the shadcn/ui New York registry Accordion, Collapsible, Card, Button, Badge, Table, Input, Select, Breadcrumb and Separator
components vendored under `src/components/shadcn/`. It also uses ToggleGroup
for schedule choices, Label for inputs, Item for list rows, and Alert / Empty
for status and empty states. Their theme maps to
Obsidian's CSS variables in `src/styles/main-shadcn.css`. The build embeds the
compiled CSS in `main.js`; Tailwind is prefixed and scoped to this view, with
no Preflight/reset. The existing JSON editor is not affected.


### Workout schedule

The gear button in `main.tmd` opens a separate schedule screen. Back returns
to the same expanded sections; it keeps the unsaved draft until **Отмена** is
pressed or the file is closed. **Сохранить** stores the plan and goes back.
The top bar uses Breadcrumb, Separator and Button. Page transitions and
list expansion/collapse respect the system's reduced-motion preference. Pick an interval (3 days
means two full rest days between sessions) or one or more weekdays. The chosen
start date anchors step 1; in weekday mode the first step occurs on the first
selected weekday on or after that date. The cycle advances on scheduled dates,
does not reset on Monday, and does not change based on completion history.
Reorder, add or delete cycle steps, and use the themed Selects for muscle group and intensity on
each. Nothing is scheduled until a start date is explicitly saved. The plan
is stored as one validated JSON document in `training_schedule` (row 1,
column `plan_json`). This optional table is created on first save or import
without changing the SQLite v2 workout schema.

When opening a v2 dashboard with no stored plan, a valid legacy
`trainingSchedule` from plugin settings is imported once. An existing database
plan always wins. The schedule screen preserves a draft across refreshes and
refuses to overwrite a plan changed elsewhere. Cancel and reopen settings to
load the synced plan. Other device preferences stay in Obsidian settings.
