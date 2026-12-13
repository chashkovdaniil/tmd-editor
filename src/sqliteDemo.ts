import type { Vault } from "obsidian";
import initSqlJs from "sql.js/dist/sql-wasm-browser.js";
import wasmBase64 from "sql.js/dist/sql-wasm-browser.wasm";

export const SQLITE_DEMO_PATH = "TMD-SQLite-test.sqlite";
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

export async function createSqliteDemo(vault: Pick<Vault, "adapter" | "createBinary" | "readBinary">) {
  if (await vault.adapter.exists(SQLITE_DEMO_PATH)) return "exists";

  const { Database } = await getEngine();
  const db = new Database();
  let bytes: ArrayBuffer;
  try {
    db.run("CREATE TABLE test_exercises (id INTEGER PRIMARY KEY, name TEXT NOT NULL)");
    db.run("INSERT INTO test_exercises (id, name) VALUES (?, ?), (?, ?)", [
      1, "Жим лёжа", 2, "Присед со штангой",
    ]);
    bytes = new Uint8Array(db.export()).buffer;
  } finally {
    db.close();
  }

  // Never update a file already at this path, even if it is not a SQLite DB.
  const file = await vault.createBinary(SQLITE_DEMO_PATH, bytes);
  const reopened = new Database(new Uint8Array(await vault.readBinary(file)));
  try {
    const rows = reopened.exec("SELECT id, name FROM test_exercises ORDER BY id")[0]?.values;
    if (JSON.stringify(rows) !== JSON.stringify([[1, "Жим лёжа"], [2, "Присед со штангой"]])) {
      throw new Error("Содержимое тестовой таблицы не прошло проверку.");
    }
  } finally {
    reopened.close();
  }
  return "created";
}
