type LoggedSet = { weightKg: number | null; reps: number };

// Use the logged load as-is; don't infer body mass or double dumbbell weights.
export function workoutTonnage(sets: readonly LoggedSet[]): number | null {
  let total = 0;
  let hasWeight = false;
  for (const { weightKg, reps } of sets) {
    if (weightKg === null || !Number.isFinite(weightKg) || weightKg < 0 ||
        !Number.isSafeInteger(reps) || reps <= 0) continue;
    hasWeight = true;
    total += weightKg * reps;
  }
  return hasWeight && Number.isFinite(total) ? total : null;
}
