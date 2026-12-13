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
    hints.set(exerciseKey(name), weightRange(oneRepMax, lower) + " кг");
  }
  return hints;
}

function weightRange(max: number, lower: number) {
  const kg = (percent: number) => String(Math.round(max * percent) / 100).replace(".", ",");
  return kg(lower) + "–" + kg(lower + 10);
}

export function previousSetHint(previous?: { weightKg: number | null; reps: number }) {
  if (!previous || previous.reps <= 0) return {};
  const weight = previous.weightKg?.toString().replace(".", ",");
  return {
    weight, reps: String(previous.reps),
    source: "В прошлый раз — " + (weight === undefined ? "" : weight + " кг × ") + previous.reps + " повт.",
  };
}

// Mean repetitions to failure on a fresh set, Nuzzo et al., Sports Medicine
// (2024), figures 2–4. https://doi.org/10.1007/s40279-023-01937-7
// Each column is 5 percentage points, from 50% through 95% of 1RM.
const capacity = {
  general: [25.99, 22.43, 19.53, 17.11, 14.80, 12.37, 9.75, 7.15, 4.94, 3.28],
  bench:   [27.25, 22.79, 19.34, 16.59, 14.08, 11.51, 8.82, 6.23, 4.11, 2.59],
  leg:     [36.86, 31.47, 26.74, 22.59, 18.96, 15.79, 13.05, 10.69, 8.69, 7.04],
};

export function workingReps(name: string, percent: number, reserve: number) {
  // Do not extrapolate to warm-ups or near-maximal singles.
  if (!Number.isFinite(percent) || percent < 50 || percent > 95) return undefined;
  const key = exerciseKey(name);
  const means = key === "жим лежа" ? capacity.bench : key === "жим ногами" ? capacity.leg : capacity.general;
  const index = (percent - 50) / 5;
  const i = Math.min(Math.floor(index), means.length - 2);
  const mean = means[i] + (means[i + 1] - means[i]) * (index - i);
  const reps = Math.round(mean) - reserve;
  return reps > 0 ? reps : undefined;
}

export function intensityHints(name: string, max: number, intensity: "light" | "heavy", weight: string) {
  const lower = intensity === "light" ? 55 : 75;
  const reserve = intensity === "light" ? 3 : 2;
  const text = weight.trim();
  const actual = /^(?:\d+(?:[.,]\d+)?|[.,]\d+)$/.test(text) ? Number(text.replace(",", ".")) : NaN;
  const target = text ? workingReps(name, actual * 100 / max, reserve) : undefined;
  const minimum = workingReps(name, lower + 10, reserve);
  const maximum = workingReps(name, lower, reserve);
  return {
    weight: weightRange(max, lower),
    reps: text ? (target ? "≈" + target : undefined) : minimum + "–" + maximum,
    source: "1RM " + max.toLocaleString("ru-RU") + " кг · запас " + reserve + " повт.",
  };
}
