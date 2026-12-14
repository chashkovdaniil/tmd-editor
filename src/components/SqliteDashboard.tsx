import * as React from "react";
import type { WorkoutMetadata } from "./WorkoutMetadataDialog";
import type { ExerciseDraft, SetChanges } from "../workoutSetDraft";
import type { CatalogExercise } from "../exerciseCatalog";
import { ChevronDown, Database, Settings } from "lucide-react";
import { SQLITE_PREVIEW_LIMIT, type SchemaObject, type WorkoutDetails, type WorkoutListRow } from "../sqliteCatalog";
import { CatalogMenu, WorkoutCatalog, type CatalogSection, type CatalogProps } from "./WorkoutCatalog";
import { DetailsEmpty, DetailsIcon, WorkoutPage, type LoadPreviousSets } from "./WorkoutDetails";
import { WorkoutArchive } from "./WorkoutArchive";
import { formatScheduleDate, TrainingScheduleSettings } from "./TrainingScheduleSettings";
import { localDateKey, plannedWorkoutSource, trainingLabel, upcomingTraining, type TrainingSchedule } from "../trainingSchedule";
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

export function SqliteDashboard({ workoutFlush, path, version, objects, catalog, loadHistory, onSaveCatalogItem, workouts, syncError, schedule, scheduleError, onSaveSchedule, loadWorkout, onDeleteWorkout, onSaveSets, loadCatalog, loadPreviousSets }: {
  workoutFlush: { current?: () => Promise<void> };
  path: string;
  version: number;
  objects: SchemaObject[];
  workouts: WorkoutListRow[] | null;
  syncError?: string;
  schedule: TrainingSchedule | null;
  scheduleError?: string;
  loadPreviousSets: LoadPreviousSets;
  loadWorkout: (id: number) => Promise<WorkoutDetails | null>;
  onDeleteWorkout: (baseline: WorkoutDetails) => Promise<void>;
  onSaveSets: (baseline: WorkoutDetails, changes: SetChanges, exercises?: ExerciseDraft[], metadata?: WorkoutMetadata) => Promise<WorkoutDetails>;
  loadCatalog: () => Promise<CatalogExercise[]>;
  onSaveSchedule: (plan: TrainingSchedule, baseline: TrainingSchedule | null) => Promise<void>;
} & CatalogProps) {
  type Page = CatalogSection | "workouts" | "settings" | "workout";
  const [page, setPage] = React.useState<Page>("workouts");
  const [motion, setMotion] = React.useState<"forward" | "back">();
  // Freeze the baseline of an open draft while the daily plan follows synced snapshots.
  const [settingsBase, setSettingsBase] = React.useState<TrainingSchedule | null>();
  const [selectedWorkout, setSelectedWorkout] = React.useState<WorkoutListRow | null>(null);
  const [details, setDetails] = React.useState<WorkoutDetails | null>();
  const [template, setTemplate] = React.useState<WorkoutDetails>();
  const [starting, setStarting] = React.useState(false);
  const [startError, setStartError] = React.useState(false);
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
    if (discardDraft) setSettingsBase(undefined);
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
  const workoutId = page === "workout" ? selectedWorkout?.id : undefined;
  React.useEffect(() => {
    if (!workoutId) return; // ID 0 is an unsaved workout.
    let active = true;
    setDetailsError(false);
    void loadWorkout(workoutId).then(result => {
      if (active) setDetails(result);
    }).catch(() => {
      if (active) setDetailsError(true);
    });
    return () => { active = false; };
  }, [workoutId, workouts, loadWorkout]);

  async function startWorkout(trigger: HTMLButtonElement) {
    if (starting || !workouts) return;
    const date = localDateKey();
    const plan = schedule && upcomingTraining(schedule, date, 1)[0];
    const step = plan?.date === date ? plan.step : undefined;
    const source = step && plannedWorkoutSource(workouts, step, date);
    setStartError(false);
    setStarting(true);
    try {
      const previous = source ? await loadWorkout(source.id) : undefined;
      if (source && !previous) throw new Error("Missing workout");
      const draft = { id: 0, date, title: step ? trainingLabel(step) : null };
      setTemplate(previous ?? undefined);
      setSelectedWorkout(draft);
      setDetails({ ...draft, notes: null, exercises: [] });
      setDetailsError(false);
      forward("workout", trigger);
    } catch {
      setStartError(true);
    } finally {
      setStarting(false);
    }
  }

  const archiveRow = workouts?.find(row => row.id === selectedWorkout?.id);
  const onSettings = page === "settings";

  const next = schedule ? upcomingTraining(schedule, undefined, 1)[0] : undefined;

  return (
    <Scope>
      <main ref={root} className="tmd-dashboard-routes tmd-w-full tmd-text-foreground tmd-[overflow-wrap:anywhere]">
        <div data-tmd-page="workouts" hidden={page !== "workouts"}
          data-tmd-motion={page === "workouts" ? motion : undefined}>
          <header className="tmd-mb-2 tmd-flex tmd-flex-wrap tmd-items-center tmd-justify-between tmd-gap-3">
            <h2 tabIndex={-1} className="tmd-m-0 tmd-text-[22px] tmd-font-bold tmd-leading-tight">Тренировки</h2>
            <div className="tmd-flex tmd-items-center tmd-gap-2">
              <CatalogMenu onOpen={forward} />
              <Button type="button" size="icon" variant="outline" onClick={event => {
                setSettingsBase(previous => previous === undefined ? schedule : previous);
                forward("settings", event.currentTarget);
              }}
                disabled={version !== 2 || Boolean(scheduleError)}
                aria-label="Настройки расписания" title="Настройки расписания">
                <Settings aria-hidden="true" />
              </Button>
            </div>
          </header>
          {scheduleError && <Alert role="alert" variant="destructive" title={scheduleError}>
            <AlertDescription>Не удалось прочитать расписание из SQLite.</AlertDescription>
          </Alert>}
          {next && <p className="tmd-mb-2 tmd-mt-0 tmd-text-xs tmd-text-muted-foreground">
            По плану: {formatScheduleDate(next.date)} · {trainingLabel(next.step)}
          </p>}
          <Button type="button" className="tmd-mb-3 tmd-mt-1 tmd-h-11 tmd-w-full"
            disabled={starting || version !== 2 || !workouts || Boolean(syncError)}
            onClick={event => void startWorkout(event.currentTarget)}>
            <DetailsIcon name="play" />
            {starting ? "Загрузка…" : "Начать тренировку"}
          </Button>
          {startError && <Alert role="alert" variant="destructive" className="tmd-mb-2">
            <AlertDescription>Не удалось загрузить прошлую тренировку. Попробуй ещё раз.</AlertDescription>
          </Alert>}
          {syncError && <Alert role="status" title={syncError} className="tmd-mb-2 tmd-text-muted-foreground">
            <AlertDescription>База временно недоступна. Показываю последние загруженные тренировки.</AlertDescription>
          </Alert>}
          <SchemaPanel path={path} version={version} objects={objects} />
          <WorkoutArchive workouts={workouts} onOpenWorkout={(row, trigger) => {
            setTemplate(undefined);
            setSelectedWorkout(row);
            setDetails(undefined);
            setDetailsError(false);
            forward("workout", trigger);
          }} />
        </div>
        {(page === "exercises" || page === "groups") && (
          <div data-tmd-page={page} data-tmd-motion={motion}>
            <WorkoutCatalog section={page} catalog={catalog} loadHistory={loadHistory}
              onSaveCatalogItem={onSaveCatalogItem} onBack={() => back("workouts")} />
          </div>
        )}
        {settingsBase !== undefined && <div data-tmd-page="settings" hidden={!onSettings}
          data-tmd-motion={onSettings ? motion : undefined}>
          <TrainingScheduleSettings schedule={settingsBase} onBack={() => closeSettings()} onCancel={() => closeSettings(true)}
            onSave={async plan => {
              await onSaveSchedule(plan, settingsBase);
              closeSettings(true);
            }} />
        </div>}
        {page === "workout" && (
          <div data-tmd-page="workout" data-tmd-motion={motion}>
            <WorkoutPage workoutFlush={workoutFlush} template={template} onDelete={async baseline => {
                await onDeleteWorkout(baseline);
                setSelectedWorkout(null);
                setDetails(undefined);
                back("workouts");
              }} loadPreviousSets={loadPreviousSets} loadHistory={loadHistory} archive={workouts ?? []} catalog={catalog.exercises} groups={catalog.groups} workout={details ?? undefined} date={details?.date ?? selectedWorkout?.date}
              title={details?.title || archiveRow?.title || selectedWorkout?.title || "Тренировка"}
              onBack={() => back("workouts")} loadCatalog={loadCatalog} onSaveSets={onSaveSets} onSaved={saved => {
                setDetails(saved);
                setSelectedWorkout(saved);
                setDetailsError(false);
              }}>
              {detailsError && <Alert role="status" variant="destructive"><AlertDescription>
                Не удалось прочитать тренировку из SQLite.
              </AlertDescription></Alert>}
              {!details && !detailsError && (details === null
                ? <DetailsEmpty>Тренировка больше не найдена в базе.</DetailsEmpty>
                : <p role="status" className="tmd-text-sm tmd-text-muted-foreground">Загружаю тренировку…</p>)}
            </WorkoutPage>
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
