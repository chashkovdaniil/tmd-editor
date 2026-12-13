import * as React from "react";
import { ChevronDown, Database, Settings } from "lucide-react";
import { SQLITE_PREVIEW_LIMIT, type SchemaObject, type WorkoutDetails, type WorkoutExercise, type WorkoutListRow } from "../sqliteCatalog";
import { DetailsEmpty, DetailsHeader, ExerciseSets, WorkoutExercises } from "./WorkoutDetails";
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

export function SqliteDashboard({ path, version, objects, workouts, syncError, schedule, onSaveSchedule, loadWorkout }: {
  path: string;
  version: number;
  objects: SchemaObject[];
  workouts: WorkoutListRow[] | null;
  syncError?: string;
  schedule: TrainingSchedule | null;
  loadWorkout: (id: number) => Promise<WorkoutDetails | null>;
  onSaveSchedule: (plan: TrainingSchedule) => Promise<void>;
}) {
  const [savedSchedule, setSavedSchedule] = React.useState(schedule);
  type Page = "workouts" | "settings" | "workout" | "exercise";
  const [page, setPage] = React.useState<Page>("workouts");
  const [motion, setMotion] = React.useState<"forward" | "back">();
  const [hasSettings, setHasSettings] = React.useState(false);
  const [selectedWorkout, setSelectedWorkout] = React.useState<WorkoutListRow | null>(null);
  const [selectedExercise, setSelectedExercise] = React.useState<WorkoutExercise | null>(null);
  const [details, setDetails] = React.useState<WorkoutDetails | null>();
  const [detailsError, setDetailsError] = React.useState(false);
  const root = React.useRef<HTMLElement>(null);
  const returnTo = React.useRef<Partial<Record<Page, { trigger: HTMLButtonElement; scroll: number }>>>({});

  const getScrollArea = () =>
    root.current?.closest(".view-content") ?? root.current?.ownerDocument.scrollingElement;

  function forward(next: Page, trigger: HTMLButtonElement) {
    returnTo.current[page] = { trigger, scroll: getScrollArea()?.scrollTop ?? 0 };
    setMotion("forward");
    setPage(next);
  }

  function back(previous: Page) {
    setMotion("back");
    setPage(previous);
  }

  function closeSettings(discardDraft = false) {
    if (discardDraft) setHasSettings(false);
    back("workouts");
  }

  React.useEffect(() => {
    if (!motion) return;
    const screen = root.current?.querySelector(`[data-tmd-page="${page}"]`);
    const restore = motion === "back" ? returnTo.current[page] : undefined;
    const target = restore?.trigger.isConnected ? restore.trigger : screen?.querySelector("h2");
    target?.focus({ preventScroll: true });
    const scroller = getScrollArea();
    if (scroller) scroller.scrollTop = restore?.scroll ?? 0;
  }, [page, motion]);

  // Refresh open details only when this dashboard receives a new database snapshot.
  // Ignore responses after navigation or a newer snapshot.
  const workoutId = page === "workout" || page === "exercise" ? selectedWorkout?.id : undefined;
  React.useEffect(() => {
    if (workoutId === undefined) return;
    let active = true;
    setDetailsError(false);
    void loadWorkout(workoutId).then(result => {
      if (active) setDetails(result);
    }).catch(() => {
      if (active) setDetailsError(true);
    });
    return () => { active = false; };
  }, [workoutId, workouts, loadWorkout]);

  const archiveRow = workouts?.find(row => row.id === selectedWorkout?.id);
  const exercise = details?.exercises.find(item => item.id === selectedExercise?.id);
  const onSettings = page === "settings";

  const next = savedSchedule ? upcomingTraining(savedSchedule, undefined, 1)[0] : undefined;

  return (
    <Scope>
      <main ref={root} className="tmd-dashboard-routes tmd-w-full tmd-text-foreground tmd-[overflow-wrap:anywhere]">
        <div data-tmd-page="workouts" hidden={page !== "workouts"}
          data-tmd-motion={page === "workouts" ? motion : undefined}>
          <header className="tmd-mb-2 tmd-flex tmd-flex-wrap tmd-items-center tmd-justify-between tmd-gap-3">
            <h2 tabIndex={-1} className="tmd-m-0 tmd-text-[22px] tmd-font-bold tmd-leading-tight">Тренировки</h2>
            <Button type="button" size="icon" variant="outline" onClick={event => {
              setHasSettings(true);
              forward("settings", event.currentTarget);
            }}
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
          <WorkoutArchive workouts={workouts} onOpenWorkout={(row, trigger) => {
            setSelectedWorkout(row);
            setDetails(undefined);
            setDetailsError(false);
            forward("workout", trigger);
          }} />
        </div>
        {hasSettings && <div data-tmd-page="settings" hidden={!onSettings}
          data-tmd-motion={onSettings ? motion : undefined}>
          <TrainingScheduleSettings schedule={savedSchedule} onBack={() => closeSettings()} onCancel={() => closeSettings(true)}
            onSave={async plan => {
              await onSaveSchedule(plan);
              setSavedSchedule(plan);
              closeSettings(true);
            }} />
        </div>}
        {(page === "workout" || page === "exercise") && (
          <div data-tmd-page="workout" hidden={page !== "workout"}
            data-tmd-motion={page === "workout" ? motion : undefined}>
            <DetailsHeader title={details?.title || archiveRow?.title || selectedWorkout?.title || "Тренировка"}
              backLabel="Назад к списку тренировок" onBack={() => back("workouts")} />
            {detailsError && <Alert role="status" variant="destructive"><AlertDescription>
              Не удалось прочитать тренировку из SQLite.
            </AlertDescription></Alert>}
            {details ? <WorkoutExercises workout={details} onOpen={(item, trigger) => {
              setSelectedExercise(item);
              forward("exercise", trigger);
            }} /> : !detailsError && (details === null
              ? <DetailsEmpty>Тренировка больше не найдена в базе.</DetailsEmpty>
              : <p role="status" className="tmd-text-sm tmd-text-muted-foreground">Загружаю тренировку…</p>)}
          </div>
        )}
        {page === "exercise" && (
          <div data-tmd-page="exercise" data-tmd-motion={motion}>
            <DetailsHeader title={exercise?.name || selectedExercise?.name || "Упражнение"}
              backLabel="Назад к упражнениям" onBack={() => back("workout")} />
            {detailsError && <Alert role="status" variant="destructive"><AlertDescription>
              Не удалось обновить подходы из SQLite.
            </AlertDescription></Alert>}
            {exercise ? <ExerciseSets exercise={exercise} />
              : !detailsError && <DetailsEmpty>Упражнение больше не найдено в тренировке.</DetailsEmpty>}
          </div>
        )}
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
