import * as React from "react";
import type { WorkoutListRow } from "../sqliteCatalog";
import { Badge } from "./shadcn/badge";
import { Card, CardContent } from "./shadcn/card";

const MONTHS = [
  "Январь", "Февраль", "Март", "Апрель", "Май", "Июнь",
  "Июль", "Август", "Сентябрь", "Октябрь", "Ноябрь", "Декабрь",
];

type Year = Map<number, WorkoutListRow[]>;

function groupByYear(rows: WorkoutListRow[]): Map<number, Year> {
  const years = new Map<number, Year>();
  for (const row of rows) {
    // ISO dates are calendar dates. Do not parse them as UTC timestamps.
    const year = Number(row.date.slice(0, 4));
    const month = Number(row.date.slice(5, 7));
    const months = years.get(year) ?? new Map<number, WorkoutListRow[]>();
    const list = months.get(month) ?? [];
    list.push(row);
    months.set(month, list);
    years.set(year, months);
  }
  return years;
}

function ArchiveCard({ title, count, open, children }: React.PropsWithChildren<{
  title: string | number; count: number; open?: boolean;
}>) {
  return (
    <Card className="tmd-mb-3">
      <details open={open}>
        <summary className="tmd-min-h-11 tmd-cursor-pointer tmd-rounded-xl tmd-px-4 tmd-py-3 tmd-text-[15px]">
          <strong>{title}</strong>
          <Badge variant="secondary" className="tmd-ml-2 tmd-rounded-full tmd-text-muted-foreground">{count}</Badge>
        </summary>
        <CardContent className="tmd-min-w-0 tmd-px-3.5 tmd-pb-3">{children}</CardContent>
      </details>
    </Card>
  );
}

function MonthList({ months, openNewest = false }: { months: Year; openNewest?: boolean }) {
  return (
    <div>
      {[...months.entries()].sort(([a], [b]) => b - a).map(([month, rows], index) => (
        <ArchiveCard key={month} title={MONTHS[month - 1]} count={rows.length} open={openNewest && index === 0}>
          <ul className="tmd-m-0 tmd-list-none tmd-p-0">
            {rows.map(row => (
              <li key={row.id} className="tmd-grid tmd-grid-cols-[max-content_minmax(0,1fr)] tmd-items-baseline tmd-gap-3 tmd-border-b tmd-border-0 tmd-border-solid tmd-border-border tmd-p-2">
                <time dateTime={row.date} className="tmd-tabular-nums tmd-text-muted-foreground">
                  {row.date.slice(8, 10)}.{row.date.slice(5, 7)}
                </time>{" "}
                <span>{row.title || "Тренировка"}</span>
              </li>
            ))}
          </ul>
        </ArchiveCard>
      ))}
    </div>
  );
}

function EmptyMessage({ children }: React.PropsWithChildren) {
  return (
    <Card className="tmd-mb-3 tmd-border-l-[3px] tmd-border-l-primary tmd-bg-secondary tmd-px-3 tmd-py-2.5 tmd-text-muted-foreground">
      {children}
    </Card>
  );
}

export function WorkoutArchive({ workouts }: { workouts: WorkoutListRow[] | null }) {
  if (workouts === null) return <EmptyMessage>Для списка тренировок нужна схема SQLite v2 или новее.</EmptyMessage>;

  const currentYear = new Date().getFullYear();
  const years = groupByYear(workouts);
  const current = years.get(currentYear);
  const history = [...years.entries()].filter(([year]) => year !== currentYear).sort(([a], [b]) => b - a);
  return (
    <>
      {current ? (
        <section aria-label="Тренировки этого года">
          <MonthList months={current} openNewest />
        </section>
      ) : workouts.length === 0 && <EmptyMessage>В SQLite пока нет тренировок.</EmptyMessage>}
      {history.length > 0 && (
        <section>
          <h3 className="tmd-mb-2 tmd-mt-5 tmd-text-[11px] tmd-font-bold tmd-uppercase tmd-tracking-widest tmd-text-muted-foreground">Архив по годам</h3>
          {history.map(([year, months]) => (
            <ArchiveCard key={year} title={year} count={[...months.values()].reduce((sum, rows) => sum + rows.length, 0)}>
              <MonthList months={months} />
            </ArchiveCard>
          ))}
        </section>
      )}
    </>
  );
}
