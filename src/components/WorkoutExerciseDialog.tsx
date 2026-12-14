import * as React from "react";
import { fitDialogAroundKeyboard } from "../mobileKeyboard";
import type { CatalogExercise } from "../exerciseCatalog";
import type { ExerciseDraft } from "../workoutSetDraft";
import { ExerciseNameField } from "./ExerciseNameField";
import { Button } from "./shadcn/button";

export type ExerciseDialogAction =
  | { kind: "add"; afterId: number | null }
  | { kind: "rename" | "note" | "remove"; exercise: ExerciseDraft };

export function WorkoutExerciseDialog({ action, loadCatalog, onClose, onConfirm }: {
  action: ExerciseDialogAction;
  loadCatalog: () => Promise<CatalogExercise[]>;
  onClose: () => void;
  onConfirm: (value: string) => void;
}) {
  const ref = React.useRef<HTMLDialogElement>(null);
  const titleId = React.useId();
  const editingName = action.kind === "rename" || action.kind === "add";
  const [value, setValue] = React.useState(action.kind === "rename" ? action.exercise.name
    : action.kind === "note" ? action.exercise.notes ?? "" : "");
  const [items, setItems] = React.useState<CatalogExercise[]>([]);
  const [failed, setFailed] = React.useState(false);

  React.useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    const stop = dialog && fitDialogAroundKeyboard(dialog);
    return () => {
      stop?.();
      if (dialog?.open) dialog.close();
    };
  }, []);
  React.useEffect(() => {
    if (!editingName) return;
    let active = true;
    void loadCatalog().then(list => { if (active) setItems(list); })
      .catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [editingName, loadCatalog]);

  const title = { add: "Новое упражнение", rename: "Название упражнения", note: "Примечание", remove: "Удалить упражнение?" }[action.kind];
  const confirmLabel = { add: "Добавить", rename: "Готово", note: "Готово", remove: "Удалить" }[action.kind];
  const valid = !editingName || Boolean(value.trim() && !/[\r\n\0]/.test(value));
  const confirm = () => { if (valid) onConfirm(value.trim()); };

  return (
    <dialog ref={ref} aria-labelledby={titleId}
      className="tmd-exercise-dialog tmd-w-[calc(100%-24px)] tmd-max-w-[420px] tmd-rounded-xl tmd-bg-background tmd-p-5 tmd-text-foreground"
      onCancel={event => { event.preventDefault(); onClose(); }}>
      <form onSubmit={event => { event.preventDefault(); confirm(); }}>
        <h3 id={titleId} className="tmd-mb-4 tmd-mt-0 tmd-text-lg tmd-font-semibold">{title}</h3>
        {editingName && (
          <ExerciseNameField value={value} onChange={setValue} items={items} failed={failed}
            onCancel={onClose} onConfirm={confirm} />
        )}
        {action.kind === "note" && (
          <textarea aria-label="Примечание к упражнению" autoFocus rows={3}
            className="tmd-mb-4 tmd-w-full tmd-resize-y tmd-rounded-md tmd-bg-background tmd-p-2 tmd-text-base tmd-text-foreground"
            value={value} onChange={event => setValue(event.target.value)} />
        )}
        {action.kind === "remove" && (
          <p className="tmd-mb-4 tmd-text-sm">«{action.exercise.name}» и его подходы будут удалены из этой тренировки.</p>
        )}
        <div className="tmd-flex tmd-justify-end tmd-gap-2">
          <Button type="button" variant="outline" onClick={onClose}>Отмена</Button>
          <Button type="submit" variant={action.kind === "remove" ? "destructive" : "default"} disabled={!valid}>
            {confirmLabel}
          </Button>
        </div>
      </form>
    </dialog>
  );
}
