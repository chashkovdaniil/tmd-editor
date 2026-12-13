import type { WorkoutDetails, WorkoutListRow } from "./sqliteCatalog";
import { exerciseDraft, prepareSetChanges, type ExerciseDraft, type SetChanges, type WorkoutSetDraft } from "./workoutSetDraft";

type Metadata = Pick<WorkoutListRow, "date" | "title">;
export type SaveWorkout = (baseline: WorkoutDetails, changes: SetChanges,
  exercises?: ExerciseDraft[], metadata?: Metadata) => Promise<WorkoutDetails>;

export interface WorkoutDraft {
  baseline: WorkoutDetails;
  rows: WorkoutSetDraft;
  exercises: ExerciseDraft[];
  metadata?: Metadata;
}

// React keeps the original row keys and raw text (including "72,") while the
// database assigns IDs and normalizes numbers. Only translate IDs on write.
export class WorkoutAutosave {
  private ids = new Map<number, number>();
  private timer?: ReturnType<typeof setTimeout>;
  private active?: Promise<void>;
  private pending?: WorkoutDraft;

  constructor(
    private save: SaveWorkout,
    private committed: (draft: WorkoutDraft) => void,
    private failed: (error: unknown) => void,
  ) {}

  get busy() { return Boolean(this.pending || this.active); }

  edit(draft: WorkoutDraft) {
    this.pending = draft;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => { void this.flush().catch(this.failed); }, 450);
  }

  discard() {
    clearTimeout(this.timer);
    this.pending = undefined;
    this.ids.clear();
  }

  flush(): Promise<void> {
    clearTimeout(this.timer);
    if (!this.pending) return Promise.resolve();
    if (!this.active) {
      this.active = this.drain().finally(() => { this.active = undefined; });
    }
    return this.active;
  }

  private async drain() {
    while (this.pending) {
      const sent: WorkoutDraft = this.pending;
      const { baseline, metadata } = sent;
      const resolve = (id: number) => this.ids.get(id) ?? id;
      const rows: WorkoutSetDraft = {};
      const exercises = sent.exercises.map(item => {
        const id = resolve(item.id);
        rows[id] = sent.rows[item.id].map(set => ({ ...set, id: resolve(set.id) }));
        return { ...item, id };
      });
      const changes = prepareSetChanges(baseline, rows, exercises);
      const structureChanged = JSON.stringify(exercises) !== JSON.stringify(exerciseDraft(baseline));
      const renamed = metadata && (metadata.date !== baseline.date || metadata.title !== baseline.title);
      if (!baseline.id && !exercises.length && !renamed) {
        this.pending = undefined;
        return;
      }

      const saved = await this.save(baseline, changes, structureChanged ? exercises : undefined,
        renamed ? metadata : undefined);
      // Map the exact submitted order, even if rows have since been inserted or removed.
      exercises.forEach((exercise, index) => {
        const stored = saved.exercises[index];
        if (exercise.id < 0) this.ids.set(exercise.id, stored.id);
        rows[exercise.id].forEach((set, i) => {
          if (set.id < 0) this.ids.set(set.id, stored.sets[i].id);
        });
      });
      const latest: WorkoutDraft = { ...this.pending, baseline: saved };
      this.pending = this.pending === sent ? undefined : latest;
      this.committed(latest);
    }
  }
}
