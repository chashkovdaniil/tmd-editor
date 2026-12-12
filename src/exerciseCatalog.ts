import type { DataAdapter } from "obsidian";

export interface CatalogExercise {
  name: string;
  category?: string;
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

export async function loadExerciseCatalog(
  adapter: CatalogReader,
  filePath: string
): Promise<CatalogExercise[]> {
  const parts = filePath.split("/");
  while (parts.length) {
    parts.pop();
    const folder = [...parts, "Данные"].join("/");
    const path = folder + "/Упражнения.json";
    if (!(await adapter.exists(path))) continue;

    const rows: unknown = JSON.parse(await adapter.read(path));
    if (!Array.isArray(rows)) throw new Error("Ожидается список упражнений");
    const categories = await loadCategories(adapter, folder + "/Категории.json");
    return rows.map(row => {
      if (typeof row?.name !== "string" || !row.name.trim() || /[\r\n]/.test(row.name)) {
        throw new Error("Некорректное название упражнения");
      }
      return { name: row.name.trim(), category: categories.get(row.category_id) };
    });
  }
  return [];
}
