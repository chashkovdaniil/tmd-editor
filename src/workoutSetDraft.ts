import type { WorkoutDetails } from "./sqliteCatalog";

export type SetFields = { weight: string; reps: string };
export type SetDraft = SetFields & { id: number; position: number };
export type WorkoutSetDraft = Record<number, SetDraft[]>;
export type ExerciseDraft = { id: number; name: string; notes: string | null };
export const exerciseDraft = (workout: WorkoutDetails): ExerciseDraft[] =>
  workout.exercises.map(({ id, name, notes }) => ({ id, name, notes }));

export type SetChanges = Array<{
  exerciseId: number;
  sets: Array<{ id: number; position: number; weightKg: number | null; reps: number | null }>;
}>;

export function makeSetDraft(workout: WorkoutDetails): WorkoutSetDraft {
  return Object.fromEntries(workout.exercises.map(exercise => [exercise.id, exercise.sets.map(set => ({
    id: set.id, position: set.position, weight: set.weightKg?.toString() ?? "", reps: set.reps?.toString() ?? "",
  }))]));
}

export function parseSetField(value: string, field: keyof SetFields) {
  const clean = value.trim();
  if (!clean) return null;
  const valid = field === "weight" ? /^(?:\d+(?:[.,]\d+)?|[.,]\d+)$/.test(clean) : /^\d+$/.test(clean);
  const number = Number(clean.replace(",", "."));
  if (!valid || !Number.isFinite(number) || (field === "reps" && !Number.isSafeInteger(number))) {
    throw new Error(field === "weight" ? "Вес должен быть неотрицательным числом." : "Повторы должны быть целым неотрицательным числом.");
  }
  return number;
}

export function prepareSetChanges(workout: WorkoutDetails, draft: WorkoutSetDraft,
  exercises = exerciseDraft(workout)): SetChanges {
  const initial = makeSetDraft(workout);
  return exercises.flatMap(exercise => {
    const sets = draft[exercise.id];
    if (!sets || JSON.stringify(sets) === JSON.stringify(initial[exercise.id])) return [];
    return [{ exerciseId: exercise.id, sets: sets.map(set => {
      try {
        return { id: set.id, position: set.position, weightKg: parseSetField(set.weight, "weight"), reps: parseSetField(set.reps, "reps") };
      } catch (error) {
        throw new Error(`${exercise.name}, подход ${set.position}: ${(error as Error).message}`);
      }
    }) }];
  });
}

// Temporary IDs belong to the draft only. Do not copy completed repetitions,
// comments or additional metrics from the previous session.
export function templateDraft(source: WorkoutDetails) {
  const rows: WorkoutSetDraft = {};
  let id = 0;
  const exercises: ExerciseDraft[] = source.exercises.map(exercise => {
    const exerciseId = --id;
    rows[exerciseId] = exercise.sets.map((set, index) => ({
      id: --id, position: index + 1, weight: set.weightKg?.toString() ?? "", reps: "",
    }));
    return { id: exerciseId, name: exercise.name, notes: null };
  });
  return { rows, exercises, lastId: id };
}
