import * as React from "react";
import { setIcon, type IconName } from "obsidian";
import type { WorkoutDetails, WorkoutExercise } from "../sqliteCatalog";
import { Badge } from "./shadcn/badge";
import { Button } from "./shadcn/button";
import { Empty, EmptyHeader, EmptyTitle } from "./shadcn/empty";
import { Item } from "./shadcn/item";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "./shadcn/table";

export function DetailsIcon({ name, className = "" }: { name: IconName; className?: string }) {
  const icon = React.useRef<HTMLSpanElement>(null);
  React.useEffect(() => { if (icon.current) setIcon(icon.current, name); }, [name]);
  return <span ref={icon} className={"tmd-flex tmd-shrink-0 " + className} aria-hidden="true" />;
}

export function DetailsHeader({ title, backLabel, onBack }: {
  title: string; backLabel: string; onBack: () => void;
}) {
  return (
    <header className="tmd-schedule-topbar tmd-mb-4 tmd-flex tmd-min-w-0 tmd-items-center tmd-gap-2.5 tmd-bg-background">
      <Button type="button" size="icon" variant="ghost" aria-label={backLabel} title={backLabel}
        onClick={onBack} className="tmd-shrink-0">
        <DetailsIcon name="arrow-left" />
      </Button>
      <h2 tabIndex={-1} className="tmd-m-0 tmd-min-w-0 tmd-text-lg tmd-font-semibold tmd-leading-tight">{title}</h2>
    </header>
  );
}

export function DetailsEmpty({ children }: { children: React.ReactNode }) {
  return (
    <Empty className="tmd-border-0 tmd-p-4">
      <EmptyHeader><EmptyTitle className="tmd-text-sm tmd-text-muted-foreground">{children}</EmptyTitle></EmptyHeader>
    </Empty>
  );
}

export function WorkoutExercises({ workout, onOpen }: {
  workout: WorkoutDetails; onOpen: (exercise: WorkoutExercise, trigger: HTMLButtonElement) => void;
}) {
  const [year, month, day] = workout.date.split("-");
  return (
    <>
      <time dateTime={workout.date} className="tmd-text-sm tmd-text-muted-foreground">{day}.{month}.{year}</time>
      {workout.notes && <p className="tmd-whitespace-pre-wrap">{workout.notes}</p>}
      <h3 className="tmd-mb-2 tmd-mt-4 tmd-text-base tmd-font-semibold">Упражнения</h3>
      {workout.exercises.length ? (
        <ul className="tmd-m-0 tmd-list-none tmd-p-0">
          {workout.exercises.map(exercise => (
            <li key={exercise.id}>
              <Item asChild size="sm" className="tmd-border-0">
                <Button type="button" variant="ghost"
                  className="tmd-h-auto tmd-w-full tmd-flex-nowrap tmd-justify-start tmd-whitespace-normal tmd-px-2 tmd-py-2 tmd-text-left"
                  onClick={event => onOpen(exercise, event.currentTarget)}>
                  <Badge variant="secondary" className="tmd-shrink-0 tmd-tabular-nums">{exercise.position}</Badge>
                  <span className="tmd-min-w-0 tmd-flex-1">{exercise.name}</span>
                  <DetailsIcon name="chevron-right" className="tmd-text-muted-foreground" />
                </Button>
              </Item>
            </li>
          ))}
        </ul>
      ) : <DetailsEmpty>В этой тренировке пока нет упражнений.</DetailsEmpty>}
    </>
  );
}

const weightFormat = new Intl.NumberFormat("ru-RU", { useGrouping: false, maximumFractionDigits: 12 });

export function ExerciseSets({ exercise }: { exercise: WorkoutExercise }) {
  return (
    <>
      {exercise.muscleGroup && <Badge variant="secondary">{exercise.muscleGroup}</Badge>}
      {exercise.notes && <p className="tmd-whitespace-pre-wrap">{exercise.notes}</p>}
      <h3 className="tmd-mb-2 tmd-mt-4 tmd-text-base tmd-font-semibold">Подходы</h3>
      {exercise.sets.length ? (
        <Table aria-label="Подходы" className="tmd-tabular-nums">
          <TableHeader>
            <TableRow>
              <TableHead scope="col">№</TableHead>
              <TableHead scope="col">Вес, кг</TableHead>
              <TableHead scope="col">Повторы</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {exercise.sets.map(set => (
              <TableRow key={set.position}>
                <TableCell>{set.position}</TableCell>
                <TableCell>{set.weightKg === null ? "—" : weightFormat.format(set.weightKg)}</TableCell>
                <TableCell>{set.reps ?? "—"}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      ) : <DetailsEmpty>У этого упражнения пока нет подходов.</DetailsEmpty>}
    </>
  );
}
