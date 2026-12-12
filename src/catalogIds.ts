import type { DataAdapter } from "obsidian";
import { findCatalogPath } from "./exerciseCatalog";
import { exerciseKey } from "./weightHints";

function validName(value: unknown): string {
  if (typeof value !== "string" || !value.trim() || /[\r\n]/.test(value)) {
    throw new Error("Некорректное название упражнения");
  }
  return value.trim();
}

export async function openCatalog(adapter: DataAdapter, filePath: string) {
  const existing = await findCatalogPath(adapter, filePath);
  const path = existing ?? filePath.slice(0, filePath.lastIndexOf("/") + 1) + "Данные/Упражнения.json";
  let original = existing ? await adapter.read(existing) : null;
  const parsed: unknown = original === null ? [] : JSON.parse(original);
  if (!Array.isArray(parsed)) throw new Error("Ожидается список упражнений");

  const rows = parsed;
  const names = new Map<number, string>();
  const ids = new Map<string, number>();
  let highest = 0;
  let changed = false;

  // Reserve every existing ID before assigning any, even in a partially migrated list.
  for (const row of rows) {
    validName(row?.name);
    if (row.id == null) continue;
    if (!Number.isSafeInteger(row.id) || row.id < 1 || names.has(row.id)) {
      throw new Error("Некорректный или повторяющийся id упражнения: " + row.id);
    }
    names.set(row.id, row.name.trim());
    highest = Math.max(highest, row.id);
  }

  function allocate(name: string) {
    if (highest === Number.MAX_SAFE_INTEGER) throw new Error("Нет свободных id упражнений");
    const id = ++highest;
    names.set(id, name);
    changed = true;
    return id;
  }

  for (const row of rows) {
    row.id ??= allocate(row.name.trim());
    const aliases = row.aliases ?? [];
    if (!Array.isArray(aliases)) throw new Error("Ожидается массив aliases для " + row.name);
    for (const name of [row.name, ...aliases]) {
      const key = exerciseKey(validName(name));
      if (ids.has(key) && ids.get(key) !== row.id) {
        throw new Error("Неоднозначное название упражнения: " + name);
      }
      ids.set(key, row.id);
    }
  }

  function idForName(value: string) {
    const name = validName(value);
    const key = exerciseKey(name);
    const found = ids.get(key);
    if (found !== undefined) return found;
    const id = allocate(name);
    ids.set(key, id);
    rows.push({ id, name, category_id: null, "1RM": null });
    return id;
  }

  function nameForId(id: number) {
    const name = names.get(id);
    if (!name) throw new Error("Упражнение не найдено в справочнике: " + id);
    return name;
  }

  async function commit() {
    if (!changed) return;
    const next = JSON.stringify(rows, null, 2) + "\n";
    const conflict = new Error("Справочник упражнений изменился. Откройте тренировку заново.");
    if (original === null) {
      const folder = path.slice(0, path.lastIndexOf("/"));
      if (!(await adapter.exists(folder))) await adapter.mkdir(folder);
      if (await findCatalogPath(adapter, filePath)) throw conflict;
      await adapter.write(path, next);
    } else {
      await adapter.process(path, current => {
        if (current !== original) throw conflict;
        return next;
      });
    }
    original = next;
    changed = false;
  }

  return { idForName, nameForId, commit };
}
