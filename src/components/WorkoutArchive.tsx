import * as React from "react";
import type { WorkoutListRow } from "../sqliteCatalog";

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

function MonthList({ months, openNewest = false }: { months: Year; openNewest?: boolean }) {
  return (
    <div>
      {[...months.entries()].sort(([a], [b]) => b - a).map(([month, rows], index) => (
        <details key={month} open={openNewest && index === 0} style={{ margin: "8px 0" }}>
          <summary style={{ cursor: "pointer", padding: "8px 0" }}>
            <strong>{MONTHS[month - 1]}</strong> <small>({rows.length})</small>
          </summary>
          <ul style={{ margin: "0 0 8px", paddingInlineStart: 24 }}>
            {rows.map(row => (
              <li key={row.id} style={{ padding: "6px 0", borderBottom: "1px solid var(--background-modifier-border)" }}>
                <time dateTime={row.date} style={{ color: "var(--text-muted)" }}>
                  {row.date.slice(8, 10)}.{row.date.slice(5, 7)}
                </time>{" "}
                <span>{row.title || "Тренировка"}</span>
              </li>
            ))}
          </ul>
        </details>
      ))}
    </div>
  );
}

export function WorkoutArchive({ workouts }: { workouts: WorkoutListRow[] | null }) {
  if (workouts === null) return <p>Для списка тренировок нужна схема SQLite v2 или новее.</p>;

  const currentYear = new Date().getFullYear();
  const years = groupByYear(workouts);
  const current = years.get(currentYear);
  const history = [...years.entries()].filter(([year]) => year !== currentYear).sort(([a], [b]) => b - a);
  return (
    <>
      <section>
        <h3>Текущий год · {currentYear}</h3>
        {current ? <MonthList months={current} openNewest /> : <p>
          {workouts.length ? "За текущий год записей нет." : "В SQLite пока нет тренировок."}
        </p>}
      </section>
      {history.length > 0 && (
        <section>
          <h3>Архив по годам</h3>
          {history.map(([year, months]) => (
            <details key={year} style={{ margin: "8px 0" }}>
              <summary style={{ cursor: "pointer", padding: "8px 0" }}>
                <strong>{year}</strong>{" "}
                <small>({[...months.values()].reduce((sum, rows) => sum + rows.length, 0)})</small>
              </summary>
              <div style={{ paddingInlineStart: 16 }}><MonthList months={months} /></div>
            </details>
          ))}
        </section>
      )}
    </>
  );
}
