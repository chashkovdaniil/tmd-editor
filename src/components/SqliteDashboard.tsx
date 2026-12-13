import * as React from "react";
import { SQLITE_PREVIEW_LIMIT, type SchemaObject, type WorkoutListRow } from "../sqliteCatalog";
import { WorkoutArchive } from "./WorkoutArchive";

const kinds: Record<string, string> = {
  table: "Таблица",
  view: "Представление",
  index: "Индекс",
  trigger: "Триггер",
};

function formatCell(value: SchemaObject["columns"][number][number]) {
  if (value === null) return "NULL";
  if (typeof value === "number") return String(value);
  if (typeof value !== "string") return `BLOB (${value.byteLength} байт)`;
  return value.length > 200 ? value.slice(0, 200) + "…" : value;
}

function Grid({ headers, rows }: { headers: string[]; rows: SchemaObject["columns"] }) {
  return (
    <div style={{ overflowX: "auto" }}>
      <table>
        <thead><tr>{headers.map((header, i) => <th scope="col" key={i}>{header}</th>)}</tr></thead>
        <tbody>{rows.map((row, i) => (
          <tr key={i}>{row.map((cell, j) => <td key={j}>{formatCell(cell)}</td>)}</tr>
        ))}</tbody>
      </table>
    </div>
  );
}

export function SqliteDashboard({ path, version, objects, workouts, refresh }: {
  path: string;
  version: number;
  objects: SchemaObject[];
  workouts: WorkoutListRow[] | null;
  refresh: () => void;
}) {
  const singleTable = objects.filter(item => item.type === "table").length === 1;
  return (
    <main style={{ padding: 20, overflowWrap: "anywhere" }}>
      <h2>Тренировки</h2>
      <p><code>{path}</code>{version > 0 && <> · Схема v{version}</>} · Только чтение</p>
      <button type="button" onClick={refresh}>Обновить</button>
      <details style={{ marginTop: 16 }}>
        <summary style={{ cursor: "pointer" }}>Схема SQLite</summary>
        {objects.length === 0 && <p>В базе пока нет таблиц и других объектов.</p>}
        {objects.map(object => (
          <details key={object.type + ":" + object.name} style={{ marginTop: 16 }}
            open={object.type === "table" && singleTable}>
            <summary>
              {kinds[object.type] ?? object.type}: <code>{object.name}</code>
              {object.owner !== object.name && <> · <code>{object.owner}</code></>}
            </summary>
            {object.columns.length > 0 && <>
              <h4>Столбцы</h4>
              <Grid headers={["Имя", "Тип", "NOT NULL", "По умолчанию", "PK"]} rows={object.columns} />
            </>}
            {object.foreignKeys.length > 0 && <>
              <h4>Внешние ключи</h4>
              <Grid headers={["Столбец", "Таблица", "Целевой столбец", "ON UPDATE", "ON DELETE"]}
                rows={object.foreignKeys} />
            </>}
            <h4>SQL-схема</h4>
            {object.ddl
              ? <pre style={{ overflowX: "auto" }}><code>{object.ddl}</code></pre>
              : <p>Создано SQLite автоматически.</p>}
            {object.preview && <>
              <h4>Данные</h4>
              {object.preview.rows.length
                ? <Grid headers={object.preview.columns} rows={object.preview.rows} />
                : <p>Таблица пуста.</p>}
              {object.preview.hasMore && <small>Показано не более {SQLITE_PREVIEW_LIMIT} строк.</small>}
            </>}
            {object.previewError && <p role="status">Не удалось загрузить детали: {object.previewError}</p>}
          </details>
        ))}
      </details>
      <WorkoutArchive workouts={workouts} />
    </main>
  );
}
