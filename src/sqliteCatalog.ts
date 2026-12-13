import { TFolder, type TFile, type Vault } from "obsidian";
import initSqlJs from "sql.js/dist/sql-wasm-browser.js";
import wasmBase64 from "sql.js/dist/sql-wasm-browser.wasm";
import catalogSchema from "./sql/catalog-v1.sql";
import workoutSchema from "./sql/workouts-v2.sql";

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

async function openReadOnly(vault: SqliteVault, path: string) {
  if (!(await vault.adapter.exists(path))) {
    throw new Error(`Не найден файл ${CATALOG_FILENAME} рядом с main.tmd.`);
  }
  const bytes = new Uint8Array(await vault.adapter.readBinary(path));
  if (bytes.length < 100 || String.fromCharCode(...bytes.subarray(0, 16)) !== "SQLite format 3\0") {
    throw new Error(`Файл ${CATALOG_FILENAME} не похож на базу SQLite.`);
  }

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

export async function readWorkoutDetails(vault: SqliteVault, file: TFile, workoutId: number): Promise<WorkoutDetails | null> {
  const db = await openReadOnly(vault, sqliteDashboardPath(file));
  try {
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
    for (const [id, position, weight, reps] of db.exec(`
      SELECT s.workout_exercise_id, s.position, s.weight_kg, s.reps
      FROM main.workout_exercises AS we
      JOIN main.workout_sets AS s ON s.workout_exercise_id = we.id
      WHERE we.workout_id = ? ORDER BY we.position, s.position
    `, [workoutId])[0]?.values ?? []) {
      byId.get(Number(id))?.sets.push({ position: Number(position), weightKg: nullableNumber(weight), reps: nullableNumber(reps) });
    }
    return workout;
  } finally {
    db.close();
  }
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
