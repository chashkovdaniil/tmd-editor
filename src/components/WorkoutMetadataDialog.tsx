import * as React from "react";
import type { WorkoutListRow, Group } from "../sqliteCatalog";
import { MUSCLES, parseWorkoutTitle, formatWorkoutTitle } from "../trainingSchedule";
import { Button } from "./shadcn/button";
import { Input } from "./shadcn/input";
import { Label } from "./shadcn/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./shadcn/select";
import { ToggleGroup, ToggleGroupItem } from "./shadcn/toggle-group";

export type WorkoutMetadata = Pick<WorkoutListRow, "date" | "title">;

export function WorkoutMetadataDialog({ initial, groups, onApply, onClose }: {
  initial: WorkoutMetadata;
  groups: Group[];
  onApply: (value: WorkoutMetadata) => void;
  onClose: () => void;
}) {
  const ref = React.useRef<HTMLDialogElement>(null);
  const [portal, setPortal] = React.useState<HTMLDivElement | null>(null);
  const id = React.useId();
  const names = [...new Set([...groups.map(group => group.name), ...MUSCLES.map(([, name]) => name)])];
  const [date, setDate] = React.useState(initial.date);
  const [fields, setFields] = React.useState(() => parseWorkoutTitle(initial.title, names));
  const title = formatWorkoutTitle(fields);
  const valid = /^\d{4}-\d{2}-\d{2}$/.test(date);
  React.useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => { if (dialog?.open) dialog.close(); };
  }, []);

  return (
    <dialog ref={ref} aria-labelledby={id}
      className="tmd-exercise-dialog tmd-w-[calc(100%-24px)] tmd-max-w-[420px] tmd-rounded-xl tmd-bg-background tmd-p-5 tmd-text-foreground"
      onCancel={event => { event.preventDefault(); onClose(); }}>
      <form className="tmd-grid tmd-gap-4" onSubmit={event => {
        event.preventDefault();
        if (valid) onApply({ date, title });
      }}>
        <h3 id={id} className="tmd-m-0 tmd-text-lg tmd-font-semibold">Изменить тренировку</h3>
        <div className="tmd-grid tmd-gap-2 tmd-min-w-0">
          <Label htmlFor={id + "-date"}>Дата</Label>
          <Input type="date" id={id + "-date"} required min="0001-01-01" max="9999-12-31"
            value={date} onChange={event => setDate(event.currentTarget.value)} />
        </div>
        <div className="tmd-grid tmd-gap-2 tmd-min-w-0">
          <Label htmlFor={id + "-group"}>Группа мышц</Label>
          <Select value={fields.group ? "+" + fields.group : "-"} onValueChange={value => setFields({ ...fields, group: value.slice(1) })}>
            <SelectTrigger id={id + "-group"}><SelectValue placeholder="Без группы" /></SelectTrigger>
            <SelectContent portalContainer={portal} sideOffset={4} collisionPadding={8}>
              <SelectItem value="-">Без группы</SelectItem>
              {names.map(name => <SelectItem key={name} value={"+" + name}>{name}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div className="tmd-grid tmd-gap-2">
          <Label id={id + "-intensity"}>Нагрузка</Label>
          <ToggleGroup type="single" variant="outline" aria-labelledby={id + "-intensity"}
            value={fields.intensity} onValueChange={value => setFields({ ...fields,
              intensity: value === "light" || value === "heavy" ? value : "" })}>
            <ToggleGroupItem className="tmd-metric tmd-flex-1" value="light">Лёгкая</ToggleGroupItem>
            <ToggleGroupItem className="tmd-metric tmd-flex-1" value="heavy">Тяжёлая</ToggleGroupItem>
          </ToggleGroup>
        </div>
        <div className="tmd-grid tmd-gap-2">
          <Label htmlFor={id + "-name"}>Название</Label>
          <Input id={id + "-name"} placeholder="Необязательно" value={fields.name}
            onChange={event => setFields({ ...fields, name: event.currentTarget.value })} />
          <span className="tmd-text-sm tmd-text-muted-foreground" aria-live="polite">{title || "Тренировка"}</span>
        </div>
        <div className="tmd-flex tmd-justify-end tmd-gap-2">
          <Button type="button" variant="outline" onClick={onClose}>Отмена</Button>
          <Button type="submit" disabled={!valid}>Готово</Button>
        </div>
      </form>
      <div ref={setPortal} />
    </dialog>
  );
}
