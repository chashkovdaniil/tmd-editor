import * as React from "react";
import type { WorkoutListRow } from "../sqliteCatalog";
import { Badge } from "./shadcn/badge";
import { Item, ItemContent, ItemMedia, ItemTitle } from "./shadcn/item";
import { Empty, EmptyHeader, EmptyTitle } from "./shadcn/empty";
import { Alert, AlertDescription } from "./shadcn/alert";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "./shadcn/accordion";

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

function AccordionLabel({ title, count }: { title: string | number; count: number }) {
  return (
    <span className="tmd-flex tmd-min-w-0 tmd-flex-1 tmd-items-center tmd-justify-between tmd-gap-3">
      <strong className="tmd-font-semibold">{title}</strong>
      <Badge variant="secondary" className="tmd-rounded-full tmd-text-muted-foreground">{count}</Badge>
    </span>
  );
}

function MonthList({ months, openNewest = false }: { months: Year; openNewest?: boolean }) {
  const sorted = [...months.entries()].sort(([a], [b]) => b - a);
  const initial = openNewest && sorted.length ? [String(sorted[0][0])] : [];
  return (
    <Accordion type="multiple" defaultValue={initial} className="tmd-w-full">
      {sorted.map(([month, rows]) => (
        <AccordionItem key={month} value={String(month)} className="tmd-border-b-0">
          <AccordionTrigger><AccordionLabel title={MONTHS[month - 1]} count={rows.length} /></AccordionTrigger>
          <AccordionContent className="tmd-pb-2">
            <ul className="tmd-m-0 tmd-list-none tmd-px-2 tmd-py-0">
              {rows.map(row => (
                <Item key={row.id} asChild size="sm" className="tmd-border-0 tmd-px-0 tmd-py-2">
                  <li>
                    <ItemMedia className="tmd-min-w-[3rem] tmd-justify-start tmd-tabular-nums tmd-text-muted-foreground">
                      <time dateTime={row.date}>{row.date.slice(8, 10)}.{row.date.slice(5, 7)}</time>
                    </ItemMedia>
                    <ItemContent className="tmd-min-w-0">
                      <ItemTitle className="tmd-font-normal">{row.title || "Тренировка"}</ItemTitle>
                    </ItemContent>
                  </li>
                </Item>
              ))}
            </ul>
          </AccordionContent>
        </AccordionItem>
      ))}
    </Accordion>
  );
}

export function WorkoutArchive({ workouts }: { workouts: WorkoutListRow[] | null }) {
  if (workouts === null) return (
    <Alert role="status"><AlertDescription>Для списка тренировок нужна схема SQLite v2 или новее.</AlertDescription></Alert>
  );

  const currentYear = new Date().getFullYear();
  const years = groupByYear(workouts);
  const current = years.get(currentYear);
  const latestYear = Math.max(...years.keys());
  const history = [...years.entries()].filter(([year]) => year !== currentYear).sort(([a], [b]) => b - a);
  const openArchiveYear = latestYear === currentYear ? [] : [String(latestYear)];
  return (
    <>
      {current ? (
        <section aria-label="Тренировки этого года">
          <MonthList months={current} openNewest={latestYear === currentYear} />
        </section>
      ) : workouts.length === 0 && (
        <Empty className="tmd-border-0 tmd-p-4">
          <EmptyHeader><EmptyTitle className="tmd-text-sm tmd-text-muted-foreground">В SQLite пока нет тренировок.</EmptyTitle></EmptyHeader>
        </Empty>
      )}
      {history.length > 0 && (
        <section aria-label="Архив по годам" className="tmd-mt-6">
          <Accordion type="multiple" defaultValue={openArchiveYear} className="tmd-w-full">
            {history.map(([year, months]) => (
              <AccordionItem key={year} value={String(year)} className="tmd-border-b-0">
                <AccordionTrigger>
                  <AccordionLabel title={year} count={[...months.values()].reduce((sum, rows) => sum + rows.length, 0)} />
                </AccordionTrigger>
                <AccordionContent className="tmd-pb-2 tmd-pl-3">
                  <MonthList months={months} openNewest={year === latestYear} />
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </section>
      )}
    </>
  );
}
