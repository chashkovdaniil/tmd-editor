import * as React from "react";
import { setIcon, type IconName } from "obsidian";
import type { WorkoutDetails, WorkoutExercise } from "../sqliteCatalog";
import { Button } from "./shadcn/button";
import { Empty, EmptyHeader, EmptyTitle } from "./shadcn/empty";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "./shadcn/table";
import { tmdUi } from "./tmdUi";
import { WorkoutExerciseCard, WorkoutTitleCard, workoutUi } from "./WorkoutLayout";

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

function ExerciseTable({ exercise }: { exercise: WorkoutExercise }) {
  if (!exercise.sets.length) return <DetailsEmpty>Пока нет подходов.</DetailsEmpty>;

  return (
    <div style={tmdUi.tableWrap}>
      <Table aria-label={`Подходы: ${exercise.name}`} className="tmd-tabular-nums" style={tmdUi.table}>
        <TableHeader>
          <TableRow className="tmd-border-0 hover:tmd-bg-transparent">
            <TableHead scope="col" style={{ ...tmdUi.tableHeaderCell, ...workoutUi.setNumberCell }}>#</TableHead>
            <TableHead scope="col" aria-label="Вес, кг" style={tmdUi.tableHeaderCell}>Вес</TableHead>
            <TableHead scope="col" aria-label="Повторы" style={{ ...tmdUi.tableHeaderCell, width: 70 }}>Пов.</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {exercise.sets.map((set, i) => {
            const borderBottom = i === exercise.sets.length - 1 ? "none" : workoutUi.setNumberCell.borderBottom;
            const cell = { ...tmdUi.tableCell, borderBottom };
            return (
              <TableRow key={set.position} className="tmd-border-0 hover:tmd-bg-transparent">
                <th scope="row" style={{ ...workoutUi.setNumberCell, borderBottom }}>{set.position}</th>
                {([set.weightKg, set.reps] as const).map((value, j) => (
                  <TableCell key={j} style={cell}>
                    <span style={{ ...workoutUi.tableInput, display: "block" }}>{value ?? "—"}</span>
                  </TableCell>
                ))}
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}

export function WorkoutPage({ workout, date, title, onBack, children }: React.PropsWithChildren<{
  workout?: WorkoutDetails; date?: string; title: string; onBack: () => void;
}>) {
  return (
    <div style={tmdUi.page}>
      <header style={tmdUi.topPanel}>
        <div style={tmdUi.fileInfo}>
          <span style={tmdUi.overline}>Дата тренировки</span>
          {date && <time dateTime={date} style={tmdUi.fileName}>{date}</time>}
        </div>
        <Button type="button" size="icon" variant="ghost" aria-label="Назад к списку тренировок"
          title="Назад к списку тренировок" onClick={onBack} className="tmd-shrink-0">
          <DetailsIcon name="arrow-left" />
        </Button>
      </header>
      <WorkoutTitleCard title={title} focusable />
      {children}
      {workout?.notes && <div style={{ ...tmdUi.note, whiteSpace: "pre-wrap" }}>{workout.notes}</div>}
      {workout && (workout.exercises.length ? workout.exercises.map(exercise => (
        <WorkoutExerciseCard key={exercise.id} position={exercise.position} name={exercise.name} note={exercise.notes}>
          <ExerciseTable exercise={exercise} />
        </WorkoutExerciseCard>
      )) : <DetailsEmpty>В этой тренировке пока нет упражнений.</DetailsEmpty>)}
    </div>
  );
}
