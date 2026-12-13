import * as React from "react";
import { setIcon, type IconName } from "obsidian";
import type { WorkoutDetails } from "../sqliteCatalog";
import { exerciseDraft, makeSetDraft, prepareSetChanges, type ExerciseDraft, type SetChanges, type SetDraft, type WorkoutSetDraft } from "../workoutSetDraft";
import { Alert, AlertDescription } from "./shadcn/alert";
import { Button } from "./shadcn/button";
import { Empty, EmptyHeader, EmptyTitle } from "./shadcn/empty";
import { Input } from "./shadcn/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "./shadcn/table";
import { EditorButton, tmdUi } from "./tmdUi";
import type { CatalogExercise } from "../exerciseCatalog";
import { WorkoutExerciseDialog, type ExerciseDialogAction } from "./WorkoutExerciseDialog";
import { AddSetButton, WorkoutExerciseCard, workoutUi } from "./WorkoutLayout";

export function DetailsIcon({ name, className = "" }: { name: IconName; className?: string }) {
  const icon = React.useRef<HTMLSpanElement>(null);
  React.useEffect(() => { if (icon.current) setIcon(icon.current, name); }, [name]);
  return <span ref={icon} className={"tmd-flex tmd-shrink-0 " + className} aria-hidden="true" />;
}

export function DetailsEmpty({ children }: { children: React.ReactNode }) {
  return (
    <Empty className="tmd-border-0 tmd-p-4">
      <EmptyHeader><EmptyTitle className="tmd-text-sm tmd-text-muted-foreground">{children}</EmptyTitle></EmptyHeader>
    </Empty>
  );
}

function SetButton({ icon, title, action, disabled, danger }: {
  icon: IconName; title: string; action: () => void; disabled?: boolean; danger?: boolean;
}) {
  return (
    <EditorButton type="button" compact title={title} aria-label={title} disabled={disabled}
      variant={danger ? "danger" : "ghost"} onClick={action}>
      <DetailsIcon name={icon} />
    </EditorButton>
  );
}

function ExerciseTable({ exercise, sets, change, disabled }: {
  exercise: ExerciseDraft; sets: SetDraft[]; change: (sets: SetDraft[]) => void; disabled?: boolean;
}) {
  if (!sets.length) return <DetailsEmpty>Пока нет подходов.</DetailsEmpty>;

  return (
    <div style={tmdUi.tableWrap}>
      <Table aria-label={`Подходы: ${exercise.name}`} className="tmd-tabular-nums" style={tmdUi.table}>
        <TableHeader>
          <TableRow className="tmd-border-0 hover:tmd-bg-transparent">
            <TableHead scope="col" style={{ ...tmdUi.tableHeaderCell, ...workoutUi.setNumberCell }}>#</TableHead>
            <TableHead scope="col" aria-label="Вес, кг" style={tmdUi.tableHeaderCell}>Вес</TableHead>
            <TableHead scope="col" aria-label="Повторы" style={{ ...tmdUi.tableHeaderCell, width: 70 }}>Пов.</TableHead>
            <TableHead scope="col" className="tmd-w-px"><span className="tmd-sr-only">Действия</span></TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {sets.map((set, i) => {
            const borderBottom = i === sets.length - 1 ? "none" : workoutUi.setNumberCell.borderBottom;
            const cell = { ...tmdUi.tableCell, borderBottom };
            const replace = (fields: Partial<Pick<SetDraft, "weight" | "reps">>) =>
              change(sets.map(row => row.id === set.id ? { ...row, ...fields } : row));
            return (
              <TableRow key={set.id} className="tmd-border-0 hover:tmd-bg-transparent" data-set-position={set.position}>
                <th scope="row" style={{ ...workoutUi.setNumberCell, borderBottom }}>{set.position}</th>
                {(["weight", "reps"] as const).map(field => (
                  <TableCell key={field} style={cell}>
                    <Input value={set[field]} inputMode={field === "weight" ? "decimal" : "numeric"}
                      aria-label={`${field === "weight" ? "Вес" : "Повторы"}, подход ${set.position}`}
                      disabled={disabled} onChange={event => replace({ [field]: event.currentTarget.value })}
                      className="tmd-h-auto tmd-min-w-0" style={workoutUi.tableInput} />
                  </TableCell>
                ))}
                <TableCell style={{ width: 1, padding: "6px 8px", borderBottom }}>
                  <div className="tmd-sqlite-set-actions">
                    <SetButton icon="copy" title="Скопировать предыдущую строку" disabled={disabled || i === 0}
                      action={() => { const previous = sets[i - 1]; if (previous) replace({ weight: previous.weight, reps: previous.reps }); }} />
                    <SetButton icon="eraser" title="Очистить подход" disabled={disabled}
                      action={() => replace({ weight: "", reps: "" })} />
                    <SetButton icon="delete" title="Очистить только повторы" disabled={disabled}
                      action={() => replace({ reps: "" })} />
                    <SetButton icon="trash-2" title="Удалить подход" disabled={disabled} danger
                      action={() => change(sets.filter(row => row.id !== set.id).map(row =>
                        row.position > set.position ? { ...row, position: row.position - 1 } : row))} />
                  </div>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}

export function WorkoutPage({ workout, date, title, onBack, onSaveSets, loadCatalog, children }: React.PropsWithChildren<{
  workout?: WorkoutDetails; date?: string; title: string; onBack: () => void;
  onSaveSets: (baseline: WorkoutDetails, changes: SetChanges, exercises?: ExerciseDraft[]) => Promise<void>;
  loadCatalog: () => Promise<CatalogExercise[]>;
}>) {
  const [draft, setDraft] = React.useState<{ baseline: WorkoutDetails; rows: WorkoutSetDraft; exercises: ExerciseDraft[] } | null>(null);
  const [dialog, setDialog] = React.useState<ExerciseDialogAction | null>(null);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState("");
  const draftId = React.useRef(0);
  const shown = draft?.baseline ?? workout;
  const initial = React.useMemo(() => shown ? makeSetDraft(shown) : {}, [shown]);
  const rows = draft?.rows ?? initial;
  const initialExercises = React.useMemo(() => shown ? exerciseDraft(shown) : [], [shown]);
  const exercises = draft?.exercises ?? initialExercises;
  const exerciseEdits = JSON.stringify(initialExercises) !== JSON.stringify(exercises);
  const structural = exercises.length !== initialExercises.length || exercises.some((item, index) => item.id !== initialExercises[index]?.id);
  const dirty = draft !== null && (exerciseEdits || JSON.stringify(initial) !== JSON.stringify(rows));

  function change(exerciseId: number, sets: SetDraft[]) {
    if (!shown || saving) return;
    setError("");
    setDraft({ baseline: shown, rows: { ...rows, [exerciseId]: sets }, exercises });
  }

  function applyExercise(value: string) {
    if (!shown || !dialog || saving) return;
    setDialog(null);
    setError("");
    const nextRows = { ...rows };
    let nextExercises: ExerciseDraft[];
    if (dialog.kind === "add") {
      const afterId = dialog.afterId;
      const at = afterId === null ? 0 : exercises.findIndex(item => item.id === afterId) + 1;
      const id = --draftId.current;
      nextExercises = [...exercises.slice(0, at), { id, name: value, notes: null }, ...exercises.slice(at)];
      nextRows[id] = Array.from({ length: 4 }, (_, i) => ({ id: --draftId.current, position: i + 1, weight: "", reps: "" }));
    } else {
      const id = dialog.exercise.id;
      if (dialog.kind === "remove") {
        nextExercises = exercises.filter(item => item.id !== id);
        delete nextRows[id];
      } else {
        nextExercises = exercises.map(item => item.id !== id ? item : dialog.kind === "note"
          ? { ...item, notes: value || null } : { ...item, name: value });
      }
    }
    setDraft({ baseline: shown, rows: nextRows, exercises: nextExercises });
  }

  async function save() {
    if (!draft || !dirty || saving) return;
    setError("");
    try {
      const changes = prepareSetChanges(draft.baseline, draft.rows, draft.exercises);
      setSaving(true);
      await onSaveSets(draft.baseline, changes, exerciseEdits ? draft.exercises : undefined);
      setDraft(null);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    } finally { setSaving(false); }
  }

  return (
    <div style={tmdUi.page}>
      <header className="tmd-page-topbar tmd-mb-3 tmd-flex tmd-min-w-0 tmd-items-center tmd-gap-2.5 tmd-bg-background">
        <Button type="button" size="icon" variant="ghost" aria-label="Назад к списку тренировок"
          title="Назад к списку тренировок" className="tmd-shrink-0" disabled={saving}
          onClick={() => dirty ? setError("Сохрани или отмени изменения перед выходом.") : onBack()}>
          <DetailsIcon name="arrow-left" />
        </Button>
        {date && (
          <time dateTime={date} className="tmd-shrink-0 tmd-text-sm tmd-tabular-nums tmd-text-muted-foreground">
            {date.split("-").reverse().join(".")}
          </time>
        )}
        <h2 tabIndex={-1} className="tmd-m-0 tmd-min-w-0 tmd-text-lg tmd-font-semibold tmd-leading-tight">
          {title}
        </h2>
      </header>
      {children}
      {shown?.notes && <div style={{ ...tmdUi.note, whiteSpace: "pre-wrap" }}>{shown.notes}</div>}
      {shown && !exercises.length && (
        <EditorButton type="button" variant="dashed" style={{ width: "100%" }} disabled={saving}
          onClick={() => setDialog({ kind: "add", afterId: null })}>+ Упражнение</EditorButton>
      )}
      {shown && exercises.map((exercise, index) => {
        const sets = rows[exercise.id] ?? [];
        return (
          <React.Fragment key={exercise.id}>
            <WorkoutExerciseCard position={structural ? index + 1 : shown.exercises[index].position}
              name={exercise.name} note={exercise.notes} actions={(
                <div className="tmd-flex tmd-shrink-0 tmd-gap-2">
                  <SetButton icon="message-square" title={exercise.notes ? "Редактировать примечание" : "Добавить примечание"}
                    disabled={saving} action={() => setDialog({ kind: "note", exercise })} />
                  <SetButton icon="pencil" title="Редактировать название"
                    disabled={saving} action={() => setDialog({ kind: "rename", exercise })} />
                  <SetButton icon="trash-2" title="Удалить упражнение" danger
                    disabled={saving} action={() => setDialog({ kind: "remove", exercise })} />
                </div>
              )}>
              <ExerciseTable exercise={exercise} sets={sets} change={next => change(exercise.id, next)} disabled={saving} />
              <div className="tmd-mt-3.5">
                <AddSetButton disabled={saving} onClick={() => change(exercise.id, [
                  ...sets, { id: --draftId.current, position: (sets[sets.length - 1]?.position ?? 0) + 1, weight: "", reps: "" },
                ])} />
              </div>
            </WorkoutExerciseCard>
            <div style={{ display: "flex", paddingBottom: 16 }}>
              <EditorButton type="button" variant="dashed" style={{ width: "100%" }} disabled={saving}
                onClick={() => setDialog({ kind: "add", afterId: exercise.id })}>+ Упражнение</EditorButton>
            </div>
          </React.Fragment>
        );
      })}
      {dialog && (
        <WorkoutExerciseDialog action={dialog} loadCatalog={loadCatalog} onClose={() => setDialog(null)} onConfirm={applyExercise} />
      )}
      {(dirty || error) && (
        <footer className="tmd-sticky tmd-bottom-0 tmd-z-[3] tmd-rounded-md tmd-bg-background tmd-py-2">
          {error && <Alert role="alert" variant="destructive" className="tmd-mb-2"><AlertDescription>{error}</AlertDescription></Alert>}
          {dirty && <div className="tmd-flex tmd-flex-wrap tmd-justify-end tmd-gap-2">
            <Button type="button" variant="outline" disabled={saving}
              onClick={() => { setDraft(null); setError(""); }}>Отменить</Button>
            <Button type="button" disabled={saving} onClick={() => void save()}>{saving ? "Сохраняю…" : exerciseEdits ? "Сохранить тренировку" : "Сохранить подходы"}</Button>
          </div>}
        </footer>
      )}
    </div>
  );
}
