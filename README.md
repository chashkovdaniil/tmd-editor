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

## SQLite smoke test

Once Obsidian's workspace is ready, the plugin creates `TMD-SQLite-test.sqlite`
in «Тренировки» if the file is absent. It prefers the root «Тренировки» folder,
or a single existing nested folder with that name. If no such folder exists
it creates «Тренировки» at the vault root. If multiple nested folders match
and there is no root match, it stops without writing. To retry manually, use
**Создать тестовую базу SQLite** in the command palette.

The file contains the `test_exercises` table with two sample rows and is
read back after creation. The plugin also creates a marked `main.tmd` in the
same folder if it is absent. Open it to inspect the neighboring database:
tables, column types, keys, views, indexes, triggers, CREATE statements, and
up to 20 sample rows per table. Opening it or clicking **Обновить** reads a
fresh snapshot; neither action saves anything. A pre-existing unmarked
`main.tmd` is never replaced and remains a regular workout file.
Existing database files are never replaced either. sql.js and its
WebAssembly are bundled, with no external download at runtime. The command
does not read or change workouts or their exercise catalog. This experimental
file is not the storage for workouts. Use a test vault first; iCloud may sync
the file just like any other file in the vault.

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
