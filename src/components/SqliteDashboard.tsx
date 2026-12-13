import * as React from "react";
import { SQLITE_PREVIEW_LIMIT, type SchemaObject, type WorkoutListRow } from "../sqliteCatalog";
import { WorkoutArchive } from "./WorkoutArchive";
import { disclosureUi, EditorButton, tmdUi } from "./tmdUi";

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
    <div style={tmdUi.tableWrap}>
      <table style={tmdUi.table}>
        <thead><tr>{headers.map((header, i) => <th scope="col" key={i} style={tmdUi.tableHeaderCell}>{header}</th>)}</tr></thead>
        <tbody>{rows.map((row, i) => (
          <tr key={i}>{row.map((cell, j) => <td key={j} style={tmdUi.tableCell}>{formatCell(cell)}</td>)}</tr>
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
    <main style={{ ...tmdUi.page, overflowWrap: "anywhere" }}>
      <header style={{ ...tmdUi.topPanel, flexWrap: "wrap" }}>
        <div style={{ ...tmdUi.fileInfo, flex: "1 1 200px" }}>
          <span style={tmdUi.overline}>SQLite · Только чтение</span>
          <h2 style={{ ...tmdUi.fileName, margin: 0, whiteSpace: "normal" }}>Тренировки</h2>
          <div style={{ ...disclosureUi.muted, fontSize: 12, marginTop: 4 }}>
            <code>{path}</code>{version > 0 && <> · Схема v{version}</>}
          </div>
        </div>
        <EditorButton type="button" onClick={refresh}>Обновить</EditorButton>
      </header>
      <details style={disclosureUi.card}>
        <summary style={disclosureUi.summary}>Схема SQLite</summary>
        <div style={disclosureUi.body}>
          {objects.length === 0 && <p>В базе пока нет таблиц и других объектов.</p>}
          {objects.map(object => (
            <details key={object.type + ":" + object.name} style={disclosureUi.card}
              open={object.type === "table" && singleTable}>
              <summary style={disclosureUi.summary}>
                {kinds[object.type] ?? object.type}: <code>{object.name}</code>
                {object.owner !== object.name && <> · <code>{object.owner}</code></>}
              </summary>
              <div style={disclosureUi.body}>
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
                  ? <pre style={{ ...tmdUi.note, overflowX: "auto", fontStyle: "normal", margin: 0 }}><code>{object.ddl}</code></pre>
                  : <p>Создано SQLite автоматически.</p>}
                {object.preview && <>
                  <h4>Данные</h4>
                  {object.preview.rows.length
                    ? <Grid headers={object.preview.columns} rows={object.preview.rows} />
                    : <p>Таблица пуста.</p>}
                  {object.preview.hasMore && <small>Показано не более {SQLITE_PREVIEW_LIMIT} строк.</small>}
                </>}
                {object.previewError && <p role="status" style={tmdUi.quoteError}>Не удалось загрузить детали: {object.previewError}</p>}
              </div>
            </details>
          ))}
        </div>
      </details>
      <WorkoutArchive workouts={workouts} />
    </main>
  );
}


export function SqliteDashboardError({ error, refresh }: { error: string; refresh: () => void }) {
  return (
    <section style={tmdUi.exerciseCard}>
      <h2 style={{ ...tmdUi.fileName, margin: "0 0 12px" }}>Тренировки</h2>
      <p role="status" style={tmdUi.quoteError}>Не удалось открыть базу: {error}</p>
      <EditorButton type="button" onClick={refresh}>Повторить</EditorButton>
    </section>
  );
}
