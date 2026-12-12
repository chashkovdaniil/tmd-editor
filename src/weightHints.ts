import type { CatalogExercise } from "./exerciseCatalog";

export function exerciseKey(name: string) {
  return name.trim().toLowerCase().replace(/ё/g, "е").replace(/\s+/g, " ");
}

export function weightHints(basename: string, exercises: CatalogExercise[]) {
  const hints = new Map<string, string>();
  // A marker may sit beside a date, an emoji or a copy number, but never inside a word.
  const markers = new Set(basename.toLowerCase().split(/[^\p{L}]+/u));
  if (markers.has("л") === markers.has("т")) return hints;
  const lower = markers.has("л") ? 55 : 75;

  for (const { name, oneRepMax } of exercises) {
    if (!oneRepMax || !Number.isFinite(oneRepMax) || oneRepMax <= 0) continue;
    const kg = (percent: number) =>
      String(Math.round(oneRepMax * percent) / 100).replace(".", ",");
    hints.set(exerciseKey(name), kg(lower) + "–" + kg(lower + 10) + " кг");
  }
  return hints;
}
