import { TFolder, TFile, type Vault } from "obsidian";
import initSqlJs from "sql.js/dist/sql-wasm-browser.js";
import wasmBase64 from "sql.js/dist/sql-wasm-browser.wasm";
import catalogSchema from "./sql/catalog-v1.sql";
import workoutSchema from "./sql/workouts-v2.sql";
import type { CatalogExercise } from "./exerciseCatalog";
import type { Database } from "sql.js";
import type { ExerciseDraft, SetChanges } from "./workoutSetDraft";

const WORKOUTS_FOLDER = "Тренировки";
const CATALOG_FILENAME = "workouts.sqlite";
const DASHBOARD_FILENAME = "main.tmd";
const DASHBOARD_MARKER = "<!-- tmd-editor:sqlite-dashboard:v1 -->";
export const SQLITE_PREVIEW_LIMIT = 20;
let engine: ReturnType<typeof initSqlJs> | undefined;

function getEngine() {
  if (!engine) {
    // Pack the WASM into main.js so the desktop/mobile plugin never needs a fetch.
    const wasmBinary = Uint8Array.from(atob(wasmBase64), char => char.charCodeAt(0));
    engine = initSqlJs({ wasmBinary }).catch(error => {
      engine = undefined;
      throw error;
    });
  }
  return engine;
}

type CatalogVault = Pick<Vault, "adapter" | "getAllLoadedFiles" | "createFolder" | "createBinary" | "readBinary" | "create">;

async function resolveFolder(vault: CatalogVault): Promise<string> {
  const folders = vault.getAllLoadedFiles().filter(
    file => file instanceof TFolder && file.name === WORKOUTS_FOLDER,
  );
  if (folders.some(folder => folder.path === WORKOUTS_FOLDER)) return WORKOUTS_FOLDER;
  if (folders.length === 1) return folders[0].path;
  if (folders.length > 1) {
    throw new Error("Найдено несколько папок «Тренировки». Создание базы пропущено.");
  }
  await vault.createFolder(WORKOUTS_FOLDER);
  return WORKOUTS_FOLDER;
}

async function ensureDatabase(vault: CatalogVault, path: string) {
  if (await vault.adapter.exists(path)) return { status: "exists", path } as const;

  const { Database } = await getEngine();
  const db = new Database();
  let bytes: ArrayBuffer;
  try {
    db.run(catalogSchema);
    db.run(workoutSchema);
    bytes = new Uint8Array(db.export()).buffer;
  } finally {
    db.close();
  }

  // Never update a file already at this path, even if it is not a SQLite DB.
  if (await vault.adapter.exists(path)) return { status: "exists", path } as const;
  const file = await vault.createBinary(path, bytes);
  const reopened = new Database(new Uint8Array(await vault.readBinary(file)));
  try {
    const version = reopened.exec("PRAGMA user_version")[0]?.values[0]?.[0];
    const result = reopened.exec("PRAGMA quick_check")[0]?.values[0]?.[0];
    const count = reopened.exec(
      `SELECT (SELECT count(*) FROM exercises) + (SELECT count(*) FROM muscle_groups)
        + (SELECT count(*) FROM workouts) + (SELECT count(*) FROM workout_exercises)
        + (SELECT count(*) FROM workout_sets)`,
    )[0]?.values[0]?.[0];
    if (version !== 2 || result !== "ok" || count !== 0) {
      throw new Error("Схема каталога SQLite не прошла проверку.");
    }
  } finally {
    reopened.close();
  }
  return { status: "created", path } as const;
}

export async function prepareSqliteCatalog(vault: CatalogVault) {
  const folder = await resolveFolder(vault);
  const database = await ensureDatabase(vault, `${folder}/${CATALOG_FILENAME}`);
  const dashboardPath = `${folder}/${DASHBOARD_FILENAME}`;
  if (!(await vault.adapter.exists(dashboardPath))) {
    await vault.create(dashboardPath, DASHBOARD_MARKER + "\n");
    return { ...database, dashboardPath };
  }
  return database;
}

export function isSqliteDashboardCandidate(file: TFile): boolean {
  return file.name === DASHBOARD_FILENAME && file.parent?.name === WORKOUTS_FOLDER;
}

export function isSqliteDashboardMarker(contents: string): boolean {
  return contents.trim() === DASHBOARD_MARKER;
}

export interface WorkoutListRow {
  id: number;
  date: string;
  title: string | null;
}

type Cell = string | number | null | Uint8Array;
export interface SchemaObject {
  type: string;
  name: string;
  owner: string;
  ddl: string | null;
  columns: Cell[][];
  foreignKeys: Cell[][];
  preview?: { columns: string[]; rows: Cell[][]; hasMore: boolean };
  previewError?: string;
}

export function sqliteDashboardPath(file: TFile): string {
  if (!file.parent) throw new Error("Папка базы не найдена.");
  return `${file.parent.path}/${CATALOG_FILENAME}`;
}

type SqliteVault = Pick<Vault, "adapter">;

async function readSqliteBytes(vault: SqliteVault, path: string) {
  if (!(await vault.adapter.exists(path))) {
    throw new Error(`Не найден файл ${CATALOG_FILENAME} рядом с main.tmd.`);
  }
  const bytes = new Uint8Array(await vault.adapter.readBinary(path));
  if (bytes.length < 100 || String.fromCharCode(...bytes.subarray(0, 16)) !== "SQLite format 3\0") {
    throw new Error(`Файл ${CATALOG_FILENAME} не похож на базу SQLite.`);
  }

  return bytes;
}

async function openReadOnly(vault: SqliteVault, path: string) {
  const bytes = await readSqliteBytes(vault, path);
  const { Database } = await getEngine();
  const db = new Database(bytes);
  try {
    db.run("PRAGMA query_only = ON; PRAGMA trusted_schema = OFF");
    return db;
  } catch (error) {
    db.close();
    throw error;
  }
}

export interface WorkoutSet {
  id: number;
  extraJson: string;
  position: number;
  weightKg: number | null;
  reps: number | null;
}

export interface WorkoutExercise {
  id: number;
  position: number;
  name: string;
  notes: string | null;
  muscleGroup: string | null;
  sets: WorkoutSet[];
}

export interface WorkoutDetails extends WorkoutListRow {
  notes: string | null;
  exercises: WorkoutExercise[];
}

const nullableText = (value: Cell) => typeof value === "string" ? value : null;
const nullableNumber = (value: Cell) => typeof value === "number" ? value : null;

function workoutFromDatabase(db: Database, workoutId: number): WorkoutDetails | null {
  const row = db.exec("SELECT id, workout_date, title, notes FROM main.workouts WHERE id = ?", [workoutId])[0]?.values[0];
  if (!row) return null;
  const workout: WorkoutDetails = {
    id: Number(row[0]), date: String(row[1]), title: nullableText(row[2]), notes: nullableText(row[3]), exercises: [],
  };
  const byId = new Map<number, WorkoutExercise>();
  for (const [id, position, name, notes, muscleGroup] of db.exec(`
    SELECT we.id, we.position, e.name, we.notes, mg.name
    FROM main.workout_exercises AS we
    JOIN main.exercises AS e ON e.id = we.exercise_id
    LEFT JOIN main.muscle_groups AS mg ON mg.id = e.muscle_group_id
    WHERE we.workout_id = ? ORDER BY we.position
  `, [workoutId])[0]?.values ?? []) {
    const exercise = { id: Number(id), position: Number(position), name: String(name),
      notes: nullableText(notes), muscleGroup: nullableText(muscleGroup), sets: [] };
    workout.exercises.push(exercise);
    byId.set(exercise.id, exercise);
  }
  for (const [exerciseId, setId, position, weight, reps, extraJson] of db.exec(`
    SELECT s.workout_exercise_id, s.id, s.position, s.weight_kg, s.reps, s.extra_json
    FROM main.workout_exercises AS we
    JOIN main.workout_sets AS s ON s.workout_exercise_id = we.id
    WHERE we.workout_id = ? ORDER BY we.position, s.position
  `, [workoutId])[0]?.values ?? []) {
    byId.get(Number(exerciseId))?.sets.push({
      id: Number(setId), position: Number(position), weightKg: nullableNumber(weight),
      reps: nullableNumber(reps), extraJson: String(extraJson),
    });
  }
  return workout;
}

export async function readWorkoutDetails(vault: SqliteVault, file: TFile, workoutId: number) {
  const db = await openReadOnly(vault, sqliteDashboardPath(file));
  try {
    return workoutFromDatabase(db, workoutId);
  } finally { db.close(); }
}

export async function readSqliteExercises(vault: SqliteVault, file: TFile): Promise<CatalogExercise[]> {
  const db = await openReadOnly(vault, sqliteDashboardPath(file));
  try {
    return (db.exec(`
      SELECT e.name, mg.name FROM main.exercises e
      LEFT JOIN main.muscle_groups mg ON mg.id=e.muscle_group_id
      ORDER BY e.name
    `)[0]?.values ?? []).map(([name, group]) => ({ name: String(name), category: nullableText(group) ?? undefined }));
  } finally { db.close(); }
}

function applyExerciseEdits(db: Database, current: WorkoutDetails, requested: ExerciseDraft[]) {
  const original = new Map(current.exercises.map(exercise => [exercise.id, exercise]));
  const seen = new Set<number>();
  for (const exercise of requested) {
    if (!Number.isSafeInteger(exercise.id) || !exercise.id || seen.has(exercise.id)
        || (exercise.id > 0 && !original.has(exercise.id))
        || exercise.name !== exercise.name.trim() || !exercise.name || /[\r\n\0]/.test(exercise.name)
        || (exercise.notes !== null && typeof exercise.notes !== "string")) {
      throw new Error("Некорректное упражнение.");
    }
    seen.add(exercise.id);
  }

  const structural = requested.length !== current.exercises.length ||
    requested.some((exercise, i) => exercise.id !== current.exercises[i]?.id);
  if (structural) {
    for (const exercise of current.exercises) {
      if (!seen.has(exercise.id)) {
        // With foreign_keys enabled, only the deleted occurrence's sets are cascaded.
        db.run("DELETE FROM workout_exercises WHERE id=? AND workout_id=?", [exercise.id, current.id]);
      }
    }
    // Move affected surviving rows off the final positions first to avoid UNIQUE collisions.
    const occupied = new Set(current.exercises.map(exercise => exercise.position));
    let spare = requested.length + 1;
    requested.forEach(({ id }, index) => {
      const exercise = original.get(id);
      if (!exercise || exercise.position === index + 1) return;
      while (occupied.has(spare)) spare++;
      db.run("UPDATE workout_exercises SET position=? WHERE id=? AND workout_id=?", [spare++, id, current.id]);
    });
  }

  const resolved = new Map<number, number>();
  for (const [index, edit] of requested.entries()) {
    const prior = original.get(edit.id);
    const position = structural ? index + 1 : prior!.position;
    let catalogId: number | null = null;
    if (!prior || edit.name !== prior.name) {
      const match = db.exec("SELECT id FROM exercises WHERE name=?", [edit.name])[0]?.values[0]?.[0];
      if (typeof match === "number") catalogId = match;
      else {
        db.run("INSERT INTO exercises (name) VALUES (?)", [edit.name]);
        catalogId = Number(db.exec("SELECT last_insert_rowid()")[0].values[0][0]);
      }
    }
    if (prior) {
      db.run("UPDATE workout_exercises SET exercise_id=coalesce(?,exercise_id), position=?, notes=? WHERE id=? AND workout_id=?",
        [catalogId, position, edit.notes, edit.id, current.id]);
      resolved.set(edit.id, edit.id);
    } else {
      db.run("INSERT INTO workout_exercises (workout_id, exercise_id, position, notes) VALUES (?,?,?,?)",
        [current.id, catalogId, position, edit.notes]);
      resolved.set(edit.id, Number(db.exec("SELECT last_insert_rowid()")[0].values[0][0]));
    }
  }
  return resolved;
}

type WriteVault = Pick<Vault, "adapter" | "getAbstractFileByPath" | "modifyBinary">;
const writeQueues = new WeakMap<WriteVault, Promise<unknown>>();
const conflict = () => new Error("Тренировка изменилась в другом окне или после синхронизации. Черновик не перезаписал базу.");

async function assertNoJournal(vault: WriteVault, path: string, bytes: Uint8Array) {
  if (bytes[18] !== 1 || bytes[19] !== 1 || (await Promise.all(
    ["-wal", "-shm", "-journal"].map(suffix => vault.adapter.exists(path + suffix)),
  )).some(Boolean)) {
    throw new Error("У базы открыт журнал SQLite. Закрой другое приложение, которое работает с базой.");
  }
}

export function saveWorkoutSets(vault: WriteVault, file: TFile, baseline: WorkoutDetails, changes: SetChanges, exercises?: ExerciseDraft[]) {
  const path = sqliteDashboardPath(file);
  const job = (writeQueues.get(vault) ?? Promise.resolve()).catch(() => undefined).then(async () => {
    if (!changes.length && !exercises) return baseline;
    const target = vault.getAbstractFileByPath(path);
    if (!(target instanceof TFile) || sqliteDashboardPath(file) !== path) throw conflict();
    const before = await readSqliteBytes(vault, path);
    await assertNoJournal(vault, path, before);
    const { Database } = await getEngine();
    const db = new Database(before);
    let next: WorkoutDetails;
    let bytes: ArrayBuffer;
    try {
      db.run("PRAGMA foreign_keys = ON; PRAGMA trusted_schema = OFF");
      if (db.exec("PRAGMA user_version")[0]?.values[0]?.[0] !== 2) throw new Error("Редактирование доступно для схемы SQLite v2.");
      // Don't export a file with custom triggers or virtual tables whose side effects aren't known.
      if (db.exec("SELECT 1 FROM sqlite_schema WHERE type='trigger' OR (type='table' AND upper(sql) LIKE 'CREATE VIRTUAL TABLE%') LIMIT 1").length) {
        throw new Error("В базе есть нестандартные триггеры или виртуальные таблицы. Изменения не сохранены.");
      }
      const current = workoutFromDatabase(db, baseline.id);
      if (!current || JSON.stringify(current) !== JSON.stringify(baseline)) throw conflict();
      db.run("BEGIN IMMEDIATE");
      if (exercises && current.exercises.some(row => !exercises.some(edit => edit.id === row.id))) {
        const dependent = db.exec(`
          SELECT 1 FROM sqlite_schema AS s JOIN pragma_foreign_key_list(s.name) AS fk
          WHERE s.type='table' AND (
            (fk."table"='workout_exercises' AND s.name<>'workout_sets')
            OR fk."table"='workout_sets'
          ) LIMIT 1
        `)[0]?.values.length;
        if (dependent) throw new Error("К упражнению привязаны дополнительные таблицы. Удаление не сохранено.");
      }
      const resolved = exercises ? applyExerciseEdits(db, current, exercises) : undefined;
      const seen = new Set<number>();
      for (const { exerciseId: draftId, sets } of changes) {
        const exerciseId = resolved ? resolved.get(draftId) : draftId;
        if (exerciseId === undefined || seen.has(exerciseId)) throw conflict();
        const original = current.exercises.find(exercise => exercise.id === draftId);
        if (!original && (!resolved || draftId > 0)) throw conflict();
        seen.add(exerciseId);
        const originalSets = original?.sets ?? [];
        const ids = new Set<number>();
        const originals = new Map(originalSets.map(set => [set.id, set]));
        let previousPosition = 0;
        let previousOriginalPosition = 0;
        let hasNew = false;
        for (const set of sets) {
          const prior = originals.get(set.id);
          // The UI can remove and append sets, but cannot reorder old ones or move them between exercises.
          if (!Number.isSafeInteger(set.id) || !set.id || ids.has(set.id)
              || !Number.isSafeInteger(set.position) || set.position <= previousPosition
              || (set.id > 0 && (hasNew || !prior || prior.position <= previousOriginalPosition || set.position > prior.position))
              || (set.weightKg !== null && (!Number.isFinite(set.weightKg) || set.weightKg < 0))
              || (set.reps !== null && (!Number.isSafeInteger(set.reps) || set.reps < 0))) {
            throw new Error("Некорректные данные подходов.");
          }
          ids.add(set.id);
          previousPosition = set.position;
          hasNew ||= set.id < 0;
          if (prior) previousOriginalPosition = prior.position;
        }
        for (const set of originalSets) {
          if (!ids.has(set.id)) db.run("DELETE FROM workout_sets WHERE id = ? AND workout_exercise_id = ?", [set.id, exerciseId]);
        }
        for (const set of sets) {
          const old = originals.get(set.id);
          if (!old) {
            db.run("INSERT INTO workout_sets (workout_exercise_id, position, weight_kg, reps) VALUES (?, ?, ?, ?)",
              [exerciseId, set.position, set.weightKg, set.reps]);
          } else if (old.position !== set.position || old.weightKg !== set.weightKg || old.reps !== set.reps) {
            // Keep the original row ID and any additional metrics.
            db.run("UPDATE workout_sets SET position=?, weight_kg=?, reps=? WHERE id=? AND workout_exercise_id=?",
              [set.position, set.weightKg, set.reps, set.id, exerciseId]);
          }
        }
      }
      db.run("COMMIT");
      if (db.exec("PRAGMA quick_check")[0]?.values[0]?.[0] !== "ok") throw new Error("Не удалось проверить изменённую базу.");
      const reloaded = workoutFromDatabase(db, baseline.id);
      if (!reloaded) throw conflict();
      next = reloaded;
      bytes = new Uint8Array(db.export()).buffer;
    } finally { db.close(); }

    // Obsidian does not expose a binary compare-and-swap. Serialize our own
    // writers and exclude changes visible before modifyBinary; don't claim
    // protection against a different device writing at the exact same time.
    await assertNoJournal(vault, path, before);
    const latest = await readSqliteBytes(vault, path);
    if (vault.getAbstractFileByPath(path) !== target || sqliteDashboardPath(file) !== path
        || latest.length !== before.length || !latest.every((byte, i) => byte === before[i])) throw conflict();
    await vault.modifyBinary(target, bytes);
    return next;
  });
  writeQueues.set(vault, job);
  const cleanup = () => { if (writeQueues.get(vault) === job) writeQueues.delete(vault); };
  void job.then(cleanup, cleanup);
  return job;
}

export async function readSqliteDashboard(vault: SqliteVault, file: TFile) {
  const path = sqliteDashboardPath(file);
  const db = await openReadOnly(vault, path);
  try {
    const objects: SchemaObject[] = (db.exec(`
      SELECT type, name, tbl_name, sql FROM main.sqlite_schema
      WHERE name NOT GLOB 'sqlite_*' OR (type = 'index' AND sql IS NULL)
      ORDER BY CASE type WHEN 'table' THEN 0 WHEN 'view' THEN 1 WHEN 'index' THEN 2 ELSE 3 END, name
    `)[0]?.values ?? []).map(([type, name, owner, ddl]) => ({
      type: String(type), name: String(name), owner: String(owner),
      ddl: typeof ddl === "string" ? ddl : null,
      columns: [], foreignKeys: [],
    }));

    for (const object of objects) {
      if (object.type !== "table" && object.type !== "view") continue;
      try {
        object.columns = db.exec(
          `SELECT name, type, "notnull", dflt_value, pk FROM pragma_table_xinfo(?, 'main') ORDER BY cid`,
          [object.name],
        )[0]?.values ?? [];
        if (object.type === "table") {
          object.foreignKeys = db.exec(
            `SELECT "from", "table", "to", on_update, on_delete FROM pragma_foreign_key_list(?, 'main') ORDER BY id, seq`,
            [object.name],
          )[0]?.values ?? [];
          const identifier = '"' + object.name.replace(/"/g, '""') + '"';
          const sample = db.exec(`SELECT * FROM main.${identifier} LIMIT ${SQLITE_PREVIEW_LIMIT + 1}`)[0];
          object.preview = {
            columns: sample?.columns ?? [],
            rows: (sample?.values ?? []).slice(0, SQLITE_PREVIEW_LIMIT),
            hasMore: (sample?.values.length ?? 0) > SQLITE_PREVIEW_LIMIT,
          };
        }
      } catch (error) {
        // Keep the rest of the schema visible even if one view/table cannot be read.
        object.previewError = String(error);
      }
    }
    const version = Number(db.exec("PRAGMA user_version")[0]?.values[0]?.[0] ?? 0);
    const workouts: WorkoutListRow[] | null = objects.some(o => o.type === "table" && o.name === "workouts")
      ? (db.exec("SELECT id, workout_date, title FROM main.workouts ORDER BY workout_date DESC, id DESC")[0]?.values ?? [])
        .map(([id, date, title]) => ({ id: Number(id), date: String(date), title: typeof title === "string" ? title : null }))
      : null;
    return { path, version, objects, workouts };
  } finally {
    db.close();
  }
}
