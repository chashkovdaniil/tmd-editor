import * as React from "react";
import { ChevronDown, Database, Settings } from "lucide-react";
import { SQLITE_PREVIEW_LIMIT, type SchemaObject, type WorkoutListRow } from "../sqliteCatalog";
import { WorkoutArchive } from "./WorkoutArchive";
import { formatScheduleDate, TrainingScheduleSettings } from "./TrainingScheduleSettings";
import { trainingLabel, upcomingTraining, type TrainingSchedule } from "../trainingSchedule";
import { Button } from "./shadcn/button";
import { Card } from "./shadcn/card";
import { Alert, AlertDescription } from "./shadcn/alert";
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
      <CollapsibleContent>
        <div className="tmd-rounded-md tmd-bg-secondary tmd-px-3 tmd-py-2">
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
                  {object.previewError && (
                    <Alert role="status" variant="destructive">
                      <AlertDescription>Не удалось загрузить детали: {object.previewError}</AlertDescription>
                    </Alert>
                  )}
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </div>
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
  const [onSettings, setOnSettings] = React.useState(false);
  const [hasSettings, setHasSettings] = React.useState(false);
  const root = React.useRef<HTMLElement>(null);
  const settingsScreen = React.useRef<HTMLDivElement>(null);
  const gear = React.useRef<HTMLButtonElement>(null);
  const priorScroll = React.useRef(0);
  const navigated = React.useRef(false);

  const getScrollArea = () =>
    root.current?.closest(".view-content") ?? root.current?.ownerDocument.scrollingElement;

  function openSettings() {
    priorScroll.current = getScrollArea()?.scrollTop ?? 0;
    navigated.current = true;
    setHasSettings(true);
    setOnSettings(true);
  }

  function goBack(discardDraft = false) {
    if (discardDraft) setHasSettings(false);
    setOnSettings(false);
  }

  React.useEffect(() => {
    if (!navigated.current) return;
    const target = onSettings ? settingsScreen.current?.querySelector("h2") : gear.current;
    target?.focus({ preventScroll: true });
    const scroller = getScrollArea();
    if (scroller) scroller.scrollTop = onSettings ? 0 : priorScroll.current;
  }, [onSettings]);

  const next = savedSchedule ? upcomingTraining(savedSchedule, undefined, 1)[0] : undefined;

  return (
    <Scope>
      <main ref={root} className="tmd-dashboard-routes tmd-w-full tmd-text-foreground tmd-[overflow-wrap:anywhere]">
        <div data-tmd-page="workouts" hidden={onSettings}
          data-tmd-motion={!onSettings && navigated.current ? "back" : undefined}>
          <header className="tmd-mb-2 tmd-flex tmd-flex-wrap tmd-items-center tmd-justify-between tmd-gap-3">
            <h2 className="tmd-m-0 tmd-text-[22px] tmd-font-bold tmd-leading-tight">Тренировки</h2>
            <Button ref={gear} type="button" size="icon" variant="outline" onClick={openSettings}
              aria-label="Настройки расписания" title="Настройки расписания">
              <Settings aria-hidden="true" />
            </Button>
          </header>
          {next && <p className="tmd-mb-2 tmd-mt-0 tmd-text-xs tmd-text-muted-foreground">
            По плану: {formatScheduleDate(next.date)} · {trainingLabel(next.step)}
          </p>}
          {syncError && <Alert role="status" title={syncError} className="tmd-mb-2 tmd-text-muted-foreground">
            <AlertDescription>База временно недоступна. Показываю последние загруженные тренировки.</AlertDescription>
          </Alert>}
          <SchemaPanel path={path} version={version} objects={objects} />
          <WorkoutArchive workouts={workouts} />
        </div>
        {hasSettings && <div ref={settingsScreen} data-tmd-page="settings" hidden={!onSettings}
          data-tmd-motion={onSettings ? "forward" : undefined}>
          <TrainingScheduleSettings schedule={savedSchedule} onBack={() => goBack()} onCancel={() => goBack(true)}
            onSave={async plan => {
              await onSaveSchedule(plan);
              setSavedSchedule(plan);
              goBack(true);
            }} />
        </div>}
      </main>
    </Scope>
  );
}

export function SqliteDashboardError({ error, retry }: { error: string; retry?: () => void }) {
  return (
    <Scope>
      <Card className="tmd-p-4">
        <h2 className="tmd-m-0 tmd-text-[22px] tmd-font-bold">Тренировки</h2>
        <Alert role="status" variant="destructive" className="tmd-my-3">
          <AlertDescription>Не удалось открыть базу: {error}</AlertDescription>
        </Alert>
        {retry
          ? <Button type="button" variant="outline" onClick={retry}>Повторить</Button>
          : <p className="tmd-text-xs tmd-text-muted-foreground">Проверю снова автоматически.</p>}
      </Card>
    </Scope>
  );
}
