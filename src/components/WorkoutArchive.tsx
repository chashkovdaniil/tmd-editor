import * as React from "react";
import { disclosureUi, tmdUi } from "./tmdUi";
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
        <details key={month} open={openNewest && index === 0} style={disclosureUi.card}>
          <summary style={disclosureUi.summary}>
            <strong>{MONTHS[month - 1]}</strong><small style={disclosureUi.count}>{rows.length}</small>
          </summary>
          <ul style={{ ...disclosureUi.body, listStyle: "none", margin: 0 }}>
            {rows.map(row => (
              <li key={row.id} style={{
                ...tmdUi.tableCell,
                display: "grid",
                gridTemplateColumns: "max-content minmax(0, 1fr)",
                alignItems: "baseline",
                columnGap: 12,
              }}>
                <time dateTime={row.date} style={{ ...disclosureUi.muted, fontVariantNumeric: "tabular-nums" }}>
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
  if (workouts === null) return <p style={tmdUi.note}>Для списка тренировок нужна схема SQLite v2 или новее.</p>;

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
      ) : workouts.length === 0 && <p style={tmdUi.note}>В SQLite пока нет тренировок.</p>}
      {history.length > 0 && (
        <section>
          <h3 style={{ ...tmdUi.overline, margin: "20px 0 8px" }}>Архив по годам</h3>
          {history.map(([year, months]) => (
            <details key={year} style={disclosureUi.card}>
              <summary style={disclosureUi.summary}>
                <strong>{year}</strong>
                <small style={disclosureUi.count}>{[...months.values()].reduce((sum, rows) => sum + rows.length, 0)}</small>
              </summary>
              <div style={disclosureUi.body}><MonthList months={months} /></div>
            </details>
          ))}
        </section>
      )}
    </>
  );
}
