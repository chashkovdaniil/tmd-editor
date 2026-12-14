import * as React from "react";
import { Notice, setIcon, type IconName } from "obsidian";
import { WorkoutAutosave, type WorkoutDraft, type SaveWorkout } from "../workoutAutosave";
import { WorkoutSummaryPreview } from "./WorkoutSummaryPreview";
import { MOBILE_TOOLBAR_SPACE, usesMobileToolbar } from "../mobileToolbar";
import { WorkoutMetadataDialog } from "./WorkoutMetadataDialog";
import { previousSetHint, intensityHints } from "../weightHints";
import { parseWorkoutTitle, type Intensity } from "../trainingSchedule";
import type { Exercise, HistoryEntry, PreviousSets, Group, WorkoutDetails, WorkoutListRow } from "../sqliteCatalog";
import { templateDraft, exerciseDraft, makeSetDraft, type ExerciseDraft, type SetDraft } from "../workoutSetDraft";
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

function ExerciseTable({ exercise, sets, change, disabled, item, intensity, previous, offset }: {
  item?: Exercise; intensity: Intensity | ""; previous?: PreviousSets[number]; offset: number;
  exercise: ExerciseDraft; sets: SetDraft[]; change: (sets: SetDraft[]) => void; disabled?: boolean;
}) {
  const hintId = React.useId();
  const max = item?.oneRepMax;
  const model = max && max > 0 && intensity ? intensityHints(exercise.name, max, intensity, "") : undefined;
  if (!sets.length) return <DetailsEmpty>Пока нет подходов.</DetailsEmpty>;

  const hasHistory = !model && previous?.some(row => sets.some(set =>
    row.position === offset + set.position && row.reps > 0));
  return (
    <div style={tmdUi.tableWrap}>
      {(model || hasHistory) && <div className="tmd-mb-2 tmd-text-xs tmd-text-muted-foreground">
        {model ? model.source : intensity === "light" ? "Из прошлой лёгкой тренировки" : "Из прошлой тяжёлой тренировки"}
      </div>}
      <Table aria-label={`Подходы: ${exercise.name}`} className="tmd-tabular-nums" style={{ ...tmdUi.table, tableLayout: "fixed" }}>
        <colgroup>
          <col style={{ width: 26 }} />
          <col />
          <col />
          <col className="tmd-sqlite-set-actions-column" />
        </colgroup>
        <TableHeader>
          <TableRow className="tmd-border-0 hover:tmd-bg-transparent">
            <TableHead scope="col" style={{ ...tmdUi.tableHeaderCell, ...workoutUi.setNumberCell, paddingInline: 2 }}>#</TableHead>
            <TableHead scope="col" aria-label="Вес, кг" style={{ ...tmdUi.tableHeaderCell, paddingInline: 5 }}>Вес</TableHead>
            <TableHead scope="col" aria-label="Повторы" style={{ ...tmdUi.tableHeaderCell, paddingInline: 5 }}>Пов.</TableHead>
            <TableHead scope="col" style={tmdUi.tableHeaderCell}><span className="tmd-sr-only">Действия</span></TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {sets.map((set, i) => {
            const prior = previous?.find(row => row.position === offset + set.position);
            const hints = model && max && intensity
              ? intensityHints(exercise.name, max, intensity, set.weight)
              : previousSetHint(prior);
            const borderBottom = i === sets.length - 1 ? "none" : workoutUi.setNumberCell.borderBottom;
            const cell = { ...tmdUi.tableCell, borderBottom };
            const replace = (fields: Partial<Pick<SetDraft, "weight" | "reps">>) =>
              change(sets.map(row => row.id === set.id ? { ...row, ...fields } : row));
            return (
              <TableRow key={set.id} className="tmd-border-0 hover:tmd-bg-transparent" data-set-position={set.position}>
                <th scope="row" style={{ ...workoutUi.setNumberCell, paddingInline: 2, borderBottom }}>{set.position}</th>
                {(["weight", "reps"] as const).map(field => {
                  const value = set[field];
                  const hint = model && value ? undefined : hints[field];
                  const id = `${hintId}-${set.id}-${field}`;
                  return (
                    <TableCell key={field} style={{ ...cell, paddingInline: 5, verticalAlign: "top" }}>
                      <Input value={value} inputMode={field === "weight" ? "decimal" : "numeric"}
                        aria-label={`${field === "weight" ? "Вес" : "Повторы"}, подход ${set.position}`}
                        aria-describedby={hint ? id : undefined}
                        disabled={disabled} onChange={event => replace({ [field]: event.currentTarget.value })}
                        className="tmd-h-auto tmd-min-w-0" style={{ ...workoutUi.tableInput, paddingInline: 6 }} />
                      {hint && (
                        <span id={id} title={hints.source} className="tmd-set-hint">
                          {model ? (hint.startsWith("≈") ? hint : `≈ ${hint}`) : `Было: ${hint}`}
                        </span>
                      )}
                    </TableCell>
                  );
                })}
                <TableCell style={{ padding: "8px 4px", verticalAlign: "top", borderBottom }}>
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

function DeleteWorkoutDialog({ workout, busy, onCancel, onConfirm }: {
  workout: WorkoutDetails; busy: boolean; onCancel: () => void; onConfirm: () => void;
}) {
  const ref = React.useRef<HTMLDialogElement>(null);
  const titleId = React.useId();
  React.useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => { if (dialog?.open) dialog.close(); };
  }, []);
  return (
    <dialog ref={ref} aria-labelledby={titleId}
      className="tmd-exercise-dialog tmd-w-[calc(100%-24px)] tmd-max-w-[420px] tmd-rounded-xl tmd-bg-background tmd-p-5 tmd-text-foreground"
      onCancel={event => { event.preventDefault(); if (!busy) onCancel(); }}>
      <h3 id={titleId} className="tmd-m-0 tmd-text-lg tmd-font-semibold">Удалить тренировку?</h3>
      <p className="tmd-my-3 tmd-text-sm">{workout.date.split("-").reverse().join(".")} · {workout.title || "Тренировка"}</p>
      <p className="tmd-mb-5 tmd-text-sm tmd-text-muted-foreground">Все подходы этой тренировки будут удалены без возможности восстановления.</p>
      <div className="tmd-flex tmd-justify-end tmd-gap-2">
        <Button type="button" variant="outline" autoFocus disabled={busy} onClick={onCancel}>Отмена</Button>
        <Button type="button" variant="destructive" disabled={busy} onClick={onConfirm}>{busy ? "Удаляю…" : "Удалить"}</Button>
      </div>
    </dialog>
  );
}

export type LoadPreviousSets = (date: string, intensity: Intensity, id: number) => Promise<PreviousSets>;

function usePreviousSets(load: LoadPreviousSets, date: string | undefined, intensity: Intensity | "", id?: number) {
  const [snapshot, setSnapshot] = React.useState<{ key: string; sets: PreviousSets }>();
  const key = [date, intensity, id].join("/");
  React.useEffect(() => {
    if (!date || !intensity || id === undefined) return;
    let active = true;
    load(date, intensity, id).then(sets => {
      if (active) setSnapshot({ key, sets });
    }).catch(error => {
      if (active) console.warn("[TMD] Не удалось загрузить прошлые подходы", error);
    });
    return () => { active = false; };
  }, [date, intensity, id, key, load]);
  return snapshot?.key === key ? snapshot.sets : undefined;
}

export function WorkoutPage({ catalog, loadPreviousSets, loadHistory, archive, workoutFlush, workout, template, onDelete, groups, date, title, onBack, onSaveSets, onSaved, loadCatalog, children }: React.PropsWithChildren<{
  catalog: Exercise[]; loadPreviousSets: LoadPreviousSets;
  loadHistory: (id: number) => Promise<HistoryEntry[]>; archive: WorkoutListRow[];
  workoutFlush: { current?: () => Promise<void> };
  template?: WorkoutDetails; onDelete: (baseline: WorkoutDetails) => Promise<void>;
  groups: Group[]; workout?: WorkoutDetails; date?: string; title: string; onBack: () => void;
  onSaveSets: SaveWorkout; onSaved: (workout: WorkoutDetails) => void;
  loadCatalog: () => Promise<CatalogExercise[]>;
}>) {
  const [deleting, setDeleting] = React.useState<WorkoutDetails | null>(null);
  const [seed] = React.useState(() => template && workout?.id === 0 ? templateDraft(template) : null);
  const [draft, setDraft] = React.useState<WorkoutDraft | null>(
    () => seed && workout ? { baseline: workout, rows: seed.rows, exercises: seed.exercises } : null,
  );
  const [editing, setEditing] = React.useState<WorkoutDetails | null>(null);
  const [dialog, setDialog] = React.useState<ExerciseDialogAction | null>(null);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState("");
  const draftId = React.useRef(seed?.lastId ?? 0);
  const shown = draft?.baseline ?? editing ?? workout;
  const metadata = draft?.metadata;
  const displayDate = metadata?.date ?? shown?.date ?? date;
  const displayTitle = metadata ? metadata.title : shown ? shown.title : title;
  const initial = React.useMemo(() => shown ? makeSetDraft(shown) : {}, [shown]);
  const rows = draft?.rows ?? initial;
  const initialExercises = React.useMemo(() => shown ? exerciseDraft(shown) : [], [shown]);
  const exercises = draft?.exercises ?? initialExercises;
  const intensity = parseWorkoutTitle(displayTitle ?? null, []).intensity;
  const previous = usePreviousSets(loadPreviousSets, displayDate, intensity, shown?.id);
  const byName = React.useMemo(() => new Map(catalog.map(item => [item.name, item])), [catalog]);
  const offsets = new Map<number, number>();
  const structural = exercises.length !== initialExercises.length || exercises.some((item, index) => item.id !== initialExercises[index]?.id);
  const page = React.useRef<HTMLDivElement>(null);
  const mounted = React.useRef(true);
  const latest = React.useRef<WorkoutDetails>();
  const [autosave] = React.useState(() => new WorkoutAutosave(onSaveSets, current => {
    latest.current = current.baseline;
    if (!mounted.current) return;
    setDraft(current);
    setError("");
    onSaved(current.baseline);
  }, reportError));

  function reportError(reason: unknown) {
    const message = "Не удалось сохранить тренировку. " + (reason instanceof Error ? reason.message : String(reason));
    if (mounted.current) setError(message);
    else new Notice(message);
  }

  React.useEffect(() => {
    const doc = page.current?.ownerDocument;
    mounted.current = true;
    const flushOnUnload = async () => {
      try { await autosave.flush(); }
      catch (reason) { reportError(reason); throw reason; }
    };
    workoutFlush.current = flushOnUnload;
    const flush = () => { void autosave.flush().catch(reportError); };
    const hidden = () => { if (doc?.hidden) flush(); };
    doc?.addEventListener("visibilitychange", hidden);
    doc?.defaultView?.addEventListener("pagehide", flush);
    return () => {
      if (workoutFlush.current === flushOnUnload) delete workoutFlush.current;
      mounted.current = false;
      doc?.removeEventListener("visibilitychange", hidden);
      doc?.defaultView?.removeEventListener("pagehide", flush);
      flush();
    };
  }, [autosave, workoutFlush]);

  // A dashboard refresh may echo our own write. Preserve text and focus in
  // that case; accept an external revision only outside pending edits.
  React.useEffect(() => {
    if (autosave.busy || editing || dialog || deleting || workout?.id === 0) return;
    if (JSON.stringify(latest.current) !== JSON.stringify(workout)) {
      latest.current = workout;
      setDraft(null);
    }
  }, [workout, autosave, editing, dialog, deleting]);

  function edit(next: WorkoutDraft) {
    setError("");
    setDraft(next);
    autosave.edit(next);
  }

  async function leave(remove = false) {
    if (saving) return;
    setSaving(true);
    try {
      await autosave.flush();
      if (remove) setDeleting(latest.current ?? shown ?? null);
      else onBack();
    } catch (reason) {
      reportError(reason);
    } finally {
      if (mounted.current) setSaving(false);
    }
  }

  function change(exerciseId: number, sets: SetDraft[]) {
    if (!shown || saving) return;
    edit({ baseline: shown, metadata, rows: { ...rows, [exerciseId]: sets }, exercises });
  }

  function applyExercise(value: string) {
    if (!shown || !dialog || saving) return;
    setDialog(null);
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
    edit({ baseline: shown, metadata, rows: nextRows, exercises: nextExercises });
  }

  async function removeWorkout() {
    if (!deleting || saving) return;
    setSaving(true);
    try {
      await onDelete(deleting);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
      setDeleting(null);
      setSaving(false);
    }
  }

  return (
    <div ref={page} style={tmdUi.page}>
      <header className="tmd-page-topbar tmd-mb-3 tmd-flex tmd-min-w-0 tmd-items-center tmd-gap-2.5 tmd-bg-background">
        <Button type="button" size="icon" variant="ghost" aria-label="Назад к списку тренировок"
          title="Назад к списку тренировок" className="tmd-shrink-0" disabled={saving}
          onClick={() => void leave()}>
          <DetailsIcon name="arrow-left" />
        </Button>
        {displayDate && (
          <time dateTime={displayDate} className="tmd-shrink-0 tmd-text-sm tmd-tabular-nums tmd-text-muted-foreground">
            {displayDate.split("-").reverse().join(".")}
          </time>
        )}
        <h2 tabIndex={-1} className="tmd-m-0 tmd-min-w-0 tmd-flex-1 tmd-text-lg tmd-font-semibold tmd-leading-tight">
          {displayTitle || "Тренировка"}
        </h2>
        {shown && <Button type="button" size="icon" variant="outline" className="tmd-shrink-0"
          title="Изменить тренировку" aria-label="Изменить тренировку" disabled={saving}
          onClick={() => setEditing(shown)}>
          <DetailsIcon name="pencil" />
        </Button>}
        {shown && shown.id > 0 && <Button type="button" size="icon" variant="outline"
          className="tmd-shrink-0 tmd-text-destructive" title="Удалить тренировку" aria-label="Удалить тренировку"
          disabled={saving} onClick={() => void leave(true)}>
          <DetailsIcon name="trash-2" />
        </Button>}
      </header>
      {deleting && <DeleteWorkoutDialog workout={deleting} busy={saving}
        onCancel={() => setDeleting(null)} onConfirm={() => void removeWorkout()} />}
      {editing && <WorkoutMetadataDialog initial={metadata ?? editing} groups={groups}
        onClose={() => setEditing(null)}
        onApply={next => {
          setEditing(null);
          edit({ baseline: shown ?? editing, rows, exercises, metadata: next });
        }} />}
      {children}
      {shown?.notes && <div style={{ ...tmdUi.note, whiteSpace: "pre-wrap" }}>{shown.notes}</div>}
      {shown && !exercises.length && (
        <EditorButton type="button" variant="dashed" style={{ width: "100%" }} disabled={saving}
          onClick={() => setDialog({ kind: "add", afterId: null })}>+ Упражнение</EditorButton>
      )}
      {shown && exercises.map((exercise, index) => {
        const sets = rows[exercise.id] ?? [];
        const item = byName.get(exercise.name);
        const offset = item ? offsets.get(item.id) ?? 0 : 0;
        if (item && sets.length) offsets.set(item.id, offset + sets[sets.length - 1].position);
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
              <ExerciseTable exercise={exercise} sets={sets} item={item} intensity={intensity}
                previous={item && previous?.[item.id]} offset={offset} change={next => change(exercise.id, next)} disabled={saving} />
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
      {shown && displayDate && <WorkoutSummaryPreview id={shown.id} date={displayDate}
        catalog={catalog} exercises={exercises} rows={rows} previous={previous}
        intensity={intensity} archive={archive} loadHistory={loadHistory} />}
      {dialog && (
        <WorkoutExerciseDialog action={dialog} loadCatalog={loadCatalog} onClose={() => setDialog(null)} onConfirm={applyExercise} />
      )}
      {error && (
        <footer style={usesMobileToolbar() ? { bottom: MOBILE_TOOLBAR_SPACE } : undefined} className="tmd-sticky tmd-bottom-0 tmd-z-[3] tmd-rounded-md tmd-bg-background tmd-py-2">
          <Alert role="alert" variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>
          {autosave.busy && <div className="tmd-flex tmd-justify-end tmd-gap-2 tmd-mt-2">
            <Button type="button" variant="outline" disabled={saving} onClick={() => {
              autosave.discard();
              setDraft(null);
              setError("");
            }}>Сбросить правки</Button>
            <Button type="button" disabled={saving} onClick={() => {
              setError("");
              void autosave.flush().catch(reportError);
            }}>Повторить</Button>
          </div>}
        </footer>
      )}
    </div>
  );
}
