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

export async function readSqliteDashboard(vault: Pick<Vault, "adapter">, file: TFile) {
  const path = sqliteDashboardPath(file);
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
