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

The catalog starts empty, with schema version 1 from
[`src/sql/catalog-v1.sql`](src/sql/catalog-v1.sql): `exercises` and
`muscle_groups`. Exercise IDs can be copied unchanged from the JSON catalog;
`one_rep_max` and `aliases_json` can preserve its optional `1RM` and
`aliases` fields. `muscle_group_id` is an optional link to the primary
muscle group. Do not copy `category_id` as a muscle group ID unless you've
verified the mapping. Enable `PRAGMA foreign_keys = ON` on any connection
you use to import data, and run `PRAGMA foreign_key_check` after import.
The same schema can initialize a fresh SQLite file outside Obsidian.

The marked `main.tmd` only reads the neighboring database. It displays the
schema and up to 20 rows per table; **Обновить** rereads the file. It does not
write anything. An existing `main.tmd` without the marker is not converted
or overwritten. The old `TMD-SQLite-test.sqlite` and any existing
`workouts.sqlite` are left untouched. WASM is bundled for offline use.

**No migration or cutover.** Normal workout files and the existing exercise
picker still use their JSON code paths. The plugin does not copy data into
SQLite. Populate it separately, preferably from one device while iCloud
syncs, not through concurrent writes on different devices.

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
