import * as React from "react";
import { ChevronDown, Database } from "lucide-react";
import { SQLITE_PREVIEW_LIMIT, type SchemaObject, type WorkoutListRow } from "../sqliteCatalog";
import { WorkoutArchive } from "./WorkoutArchive";
import { TrainingScheduleSettings } from "./TrainingScheduleSettings";
import type { TrainingSchedule } from "../trainingSchedule";
import { Button } from "./shadcn/button";
import { Card } from "./shadcn/card";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "./shadcn/accordion";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "./shadcn/collapsible";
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

function SchemaPanel({ path, version, objects }: { path: string; version: number; objects: SchemaObject[] }) {
  const identity = (object: SchemaObject) => object.type + ":" + object.name;
  const tables = objects.filter(item => item.type === "table");
  const initial = tables.length === 1 ? [identity(tables[0])] : [];
  return (
    <Collapsible className="tmd-mb-2">
      <CollapsibleTrigger asChild>
        <Button type="button" variant="ghost" size="sm"
          className="tmd-gap-2 tmd-px-2 tmd-text-muted-foreground [&[data-state=open]>svg:last-child]:tmd-rotate-180">
          <Database aria-hidden="true" />
          Схема SQLite
          <ChevronDown aria-hidden="true" />
        </Button>
      </CollapsibleTrigger>
      <CollapsibleContent className="tmd-rounded-md tmd-bg-secondary tmd-px-3 tmd-py-2">
        <p className="tmd-my-2 tmd-text-xs tmd-text-muted-foreground">
          <code>{path}</code>{version > 0 && <> · Схема v{version}</>} · Только чтение
        </p>
        {objects.length === 0 && <p>В базе пока нет таблиц и других объектов.</p>}
        <Accordion type="multiple" defaultValue={initial}>
          {objects.map(object => (
            <AccordionItem key={identity(object)} value={identity(object)}>
              <AccordionTrigger>
                <span>{kinds[object.type] ?? object.type}: <code>{object.name}</code>
                  {object.owner !== object.name && <> · <code>{object.owner}</code></>}</span>
              </AccordionTrigger>
              <AccordionContent>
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
                  ? <pre className="tmd-overflow-x-auto tmd-rounded-md tmd-bg-background tmd-p-3 tmd-text-muted-foreground"><code>{object.ddl}</code></pre>
                  : <p>Создано SQLite автоматически.</p>}
                {object.preview && <>
                  <h4>Данные</h4>
                  {object.preview.rows.length
                    ? <Grid headers={object.preview.columns} rows={object.preview.rows} />
                    : <p>Таблица пуста.</p>}
                  {object.preview.hasMore && <small>Показано не более {SQLITE_PREVIEW_LIMIT} строк.</small>}
                </>}
                {object.previewError && <p role="status" className="tmd-text-destructive">Не удалось загрузить детали: {object.previewError}</p>}
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </CollapsibleContent>
    </Collapsible>
  );
}

export function SqliteDashboard({ path, version, objects, workouts, syncError, schedule, onSaveSchedule }: {
  path: string;
  version: number;
  objects: SchemaObject[];
  workouts: WorkoutListRow[] | null;
  syncError?: string;
  schedule: TrainingSchedule | null;
  onSaveSchedule: (plan: TrainingSchedule) => Promise<void>;
}) {
  const [savedSchedule, setSavedSchedule] = React.useState(schedule);
  return (
    <Scope>
      <main className="tmd-w-full tmd-text-foreground tmd-[overflow-wrap:anywhere]">
        <TrainingScheduleSettings schedule={savedSchedule} onSave={async plan => {
          await onSaveSchedule(plan);
          setSavedSchedule(plan);
        }} />
        {syncError && <p role="status" title={syncError} className="tmd-text-xs tmd-text-muted-foreground">
          База временно недоступна. Показываю последние загруженные тренировки.
        </p>}
        <SchemaPanel path={path} version={version} objects={objects} />
        <WorkoutArchive workouts={workouts} />
      </main>
    </Scope>
  );
}

export function SqliteDashboardError({ error, retry }: { error: string; retry?: () => void }) {
  return (
    <Scope>
      <Card className="tmd-p-4">
        <h2 className="tmd-m-0 tmd-text-[22px] tmd-font-bold">Тренировки</h2>
        <p role="status" className="tmd-text-destructive">Не удалось открыть базу: {error}</p>
        {retry
          ? <Button type="button" variant="outline" onClick={retry}>Повторить</Button>
          : <p className="tmd-text-xs tmd-text-muted-foreground">Проверю снова автоматически.</p>}
      </Card>
    </Scope>
  );
}
