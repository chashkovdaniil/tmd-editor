import * as React from "react";
import { SQLITE_PREVIEW_LIMIT, type SchemaObject, type WorkoutListRow } from "../sqliteCatalog";
import { WorkoutArchive } from "./WorkoutArchive";
import { Button } from "./shadcn/button";
import { Card, CardContent, CardDescription, CardHeader } from "./shadcn/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "./shadcn/table";

declare const __TMD_SHADCN_CSS__: string;

const kinds: Record<string, string> = {
  table: "Таблица",
  view: "Представление",
  index: "Индекс",
  trigger: "Триггер",
};

function Scope({ children }: React.PropsWithChildren) {
  return (
    <div className="tmd-shadcn">
      <style>{__TMD_SHADCN_CSS__}</style>
      {children}
    </div>
  );
}

function formatCell(value: SchemaObject["columns"][number][number]) {
  if (value === null) return "NULL";
  if (typeof value === "number") return String(value);
  if (typeof value !== "string") return `BLOB (${value.byteLength} байт)`;
  return value.length > 200 ? value.slice(0, 200) + "…" : value;
}

function Grid({ headers, rows }: { headers: string[]; rows: SchemaObject["columns"] }) {
  return (
    <Table>
      <TableHeader>
        <TableRow>{headers.map((header, i) => <TableHead scope="col" key={i}>{header}</TableHead>)}</TableRow>
      </TableHeader>
      <TableBody>{rows.map((row, i) => (
        <TableRow key={i}>{row.map((cell, j) => <TableCell key={j} className="tmd-border-b tmd-border-0 tmd-border-solid tmd-border-border">{formatCell(cell)}</TableCell>)}</TableRow>
      ))}</TableBody>
    </Table>
  );
}

function SchemaPanel({ objects }: { objects: SchemaObject[] }) {
  const singleTable = objects.filter(item => item.type === "table").length === 1;
  return (
    <Card className="tmd-mb-3">
      <details>
        <summary className="tmd-min-h-11 tmd-cursor-pointer tmd-rounded-xl tmd-px-4 tmd-py-3 tmd-font-semibold">Схема SQLite</summary>
        <CardContent className="tmd-min-w-0 tmd-px-3.5 tmd-pb-3">
          {objects.length === 0 && <p>В базе пока нет таблиц и других объектов.</p>}
          {objects.map(object => (
            <Card key={object.type + ":" + object.name} className="tmd-mb-3 tmd-shadow-none">
              <details open={object.type === "table" && singleTable}>
                <summary className="tmd-min-h-11 tmd-cursor-pointer tmd-rounded-xl tmd-px-3 tmd-py-3 tmd-font-semibold">
                  {kinds[object.type] ?? object.type}: <code>{object.name}</code>
                  {object.owner !== object.name && <> · <code>{object.owner}</code></>}
                </summary>
                <CardContent className="tmd-min-w-0 tmd-px-3 tmd-pb-3">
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
                    ? <pre className="tmd-overflow-x-auto tmd-rounded-md tmd-bg-muted tmd-p-3 tmd-text-muted-foreground"><code>{object.ddl}</code></pre>
                    : <p>Создано SQLite автоматически.</p>}
                  {object.preview && <>
                    <h4>Данные</h4>
                    {object.preview.rows.length
                      ? <Grid headers={object.preview.columns} rows={object.preview.rows} />
                      : <p>Таблица пуста.</p>}
                    {object.preview.hasMore && <small>Показано не более {SQLITE_PREVIEW_LIMIT} строк.</small>}
                  </>}
                  {object.previewError && <p role="status" className="tmd-text-destructive">Не удалось загрузить детали: {object.previewError}</p>}
                </CardContent>
              </details>
            </Card>
          ))}
        </CardContent>
      </details>
    </Card>
  );
}

export function SqliteDashboard({ path, version, objects, workouts, refresh }: {
  path: string;
  version: number;
  objects: SchemaObject[];
  workouts: WorkoutListRow[] | null;
  refresh: () => void;
}) {
  return (
    <Scope>
      <main className="tmd-w-full tmd-text-foreground tmd-[overflow-wrap:anywhere]">
        <Card className="tmd-mb-3 tmd-rounded-[14px] tmd-bg-secondary tmd-shadow-[0_8px_24px_rgba(0,0,0,0.08)]">
          <CardHeader className="tmd-flex-row tmd-flex-wrap tmd-items-center tmd-justify-between tmd-gap-4 tmd-space-y-0 tmd-px-[18px] tmd-py-4">
            <div className="tmd-min-w-0 tmd-flex-[1_1_185px]">
              <div className="tmd-mb-1 tmd-text-[11px] tmd-font-bold tmd-uppercase tmd-tracking-[0.08em] tmd-text-muted-foreground">SQLite · Только чтение</div>
              <h2 className="tmd-m-0 tmd-text-[22px] tmd-font-bold tmd-leading-tight">Тренировки</h2>
              <CardDescription className="tmd-mt-1 tmd-text-xs">
                <code>{path}</code>{version > 0 && <> · <span className="tmd-whitespace-nowrap">Схема v{version}</span></>}
              </CardDescription>
            </div>
            <Button className="tmd-h-[34px] tmd-bg-secondary tmd-px-3 tmd-text-[13px] tmd-font-semibold" type="button" variant="outline" onClick={refresh}>Обновить</Button>
          </CardHeader>
        </Card>
        <SchemaPanel objects={objects} />
        <WorkoutArchive workouts={workouts} />
      </main>
    </Scope>
  );
}

export function SqliteDashboardError({ error, refresh }: { error: string; refresh: () => void }) {
  return (
    <Scope>
      <Card className="tmd-p-4">
        <h2 className="tmd-m-0 tmd-text-[22px] tmd-font-bold">Тренировки</h2>
        <p role="status" className="tmd-text-destructive">Не удалось открыть базу: {error}</p>
        <Button type="button" variant="outline" onClick={refresh}>Повторить</Button>
      </Card>
    </Scope>
  );
}
