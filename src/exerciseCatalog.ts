import type { DataAdapter } from "obsidian";

export interface CatalogExercise {
  name: string;
  category?: string;
  oneRepMax?: number;
}

type CatalogReader = Pick<DataAdapter, "exists" | "read">;

async function loadCategories(adapter: CatalogReader, path: string) {
  const categories = new Map<number, string>();
  try {
    if (!(await adapter.exists(path))) return categories;
    const rows: unknown = JSON.parse(await adapter.read(path));
    if (Array.isArray(rows)) {
      for (const row of rows) {
        if (typeof row?.id === "number" && typeof row.name === "string") {
          categories.set(row.id, row.name.trim());
        }
      }
    }
  } catch {
    // Category labels are optional, even if the category file is unreadable.
  }
  return categories;
}

export async function findCatalogPath(adapter: Pick<DataAdapter, "exists">, filePath: string) {
  const parts = filePath.split("/");
  while (parts.length) {
    parts.pop();
    const path = [...parts, "Данные", "Упражнения.json"].join("/");
    if (await adapter.exists(path)) return path;
  }
  return null;
}

export async function loadExerciseCatalog(
  adapter: CatalogReader,
  filePath: string
): Promise<CatalogExercise[]> {
  const path = await findCatalogPath(adapter, filePath);
  if (!path) return [];
  const folder = path.slice(0, path.lastIndexOf("/"));
  const rows: unknown = JSON.parse(await adapter.read(path));
  if (!Array.isArray(rows)) throw new Error("Ожидается список упражнений");
  const categories = await loadCategories(adapter, folder + "/Категории.json");
  return rows.map(row => {
    if (typeof row?.name !== "string" || !row.name.trim() || /[\r\n]/.test(row.name)) {
      throw new Error("Некорректное название упражнения");
    }
    return {
      name: row.name.trim(),
      category: categories.get(row.category_id),
      oneRepMax: typeof row["1RM"] === "number" ? row["1RM"] : undefined,
    };
  });
}
