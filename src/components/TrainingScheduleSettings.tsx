import * as React from "react";
import { ArrowDown, ArrowLeft, ArrowUp, Plus, Trash2 } from "lucide-react";
import {
  defaultTrainingSchedule, MUSCLES, trainingLabel,
  upcomingTraining, validTrainingSchedule, type TrainingSchedule, type TrainingStep,
} from "../trainingSchedule";
import { Button } from "./shadcn/button";
import { Input } from "./shadcn/input";
import { Label } from "./shadcn/label";
import { ToggleGroup, ToggleGroupItem } from "./shadcn/toggle-group";
import { Item, ItemContent, ItemGroup, ItemMedia, ItemTitle } from "./shadcn/item";
import { Alert, AlertDescription } from "./shadcn/alert";
import { Card } from "./shadcn/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./shadcn/select";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "./shadcn/breadcrumb";
import { Separator } from "./shadcn/separator";

const WEEK = [[1,"Пн"],[2,"Вт"],[3,"Ср"],[4,"Чт"],[5,"Пт"],[6,"Сб"],[0,"Вс"]] as const;
const field = "tmd-min-w-0 tmd-bg-background tmd-px-2 tmd-text-base tmd-text-foreground";
const muted = "tmd-text-xs tmd-text-muted-foreground";
const selectedToggle = "data-[state=on]:tmd-border-primary data-[state=on]:tmd-bg-primary data-[state=on]:tmd-text-primary-foreground";

export function formatScheduleDate(iso: string) {
  return new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "short", weekday: "short", timeZone: "UTC" })
    .format(new Date(iso + "T00:00:00Z"));
}

export function TrainingScheduleSettings({ schedule, onSave, onBack, onCancel }: {
  schedule: TrainingSchedule | null;
  onSave: (plan: TrainingSchedule) => Promise<void>;
  onBack: () => void;
  onCancel: () => void;
}) {
  const [draft, setDraft] = React.useState(() => schedule ?? defaultTrainingSchedule());
  const [intervalInput, setIntervalInput] = React.useState(String(draft.intervalDays));
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState("");
  const id = React.useId();
  const header = React.useRef<HTMLElement>(null);
  const [portal, setPortal] = React.useState<HTMLDivElement | null>(null);
  React.useEffect(() => {
    const doc = header.current?.ownerDocument;
    if (!doc) return;
    // Use this Obsidian window and the same isolated theme as main.tmd.
    const host = doc.createElement("div");
    host.className = "tmd-shadcn";
    doc.body.appendChild(host);
    setPortal(host);
    return () => host.remove();
  }, []);
  const validationError = !draft.startDate ? "Укажи дату начала цикла." :
    draft.mode === "weekdays" && !draft.weekdays.length ? "Выбери хотя бы один день недели." :
    validTrainingSchedule(draft) ? "" : "Проверь дату начала и интервал от 1 до 365 дней.";
  const valid = !validationError;
  const next = valid ? upcomingTraining(draft) : [];

  function editStep(i: number, patch: Partial<TrainingStep>) {
    setDraft(old => ({ ...old, steps: old.steps.map((step, index) => index === i ? { ...step, ...patch } : step) }));
  }

  function move(i: number, offset: number) {
    setDraft(old => {
      const next = i + offset;
      if (next < 0 || next >= old.steps.length) return old;
      const steps = old.steps.slice();
      [steps[i], steps[next]] = [steps[next], steps[i]];
      return { ...old, steps };
    });
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (saving) return;
    if (!valid) {
      setError(validationError);
      return;
    }
    setSaving(true);
    setError("");
    try {
      await onSave({
        ...draft,
        intervalDays: Number.isInteger(draft.intervalDays) && draft.intervalDays >= 1 && draft.intervalDays <= 365
          ? draft.intervalDays : 3,
      });
    } catch (reason) {
      setError("Не удалось сохранить расписание. " + String(reason));
    } finally { setSaving(false); }
  }

  return (
    <>
      <header ref={header} className="tmd-schedule-topbar tmd-mb-4 tmd-flex tmd-min-w-0 tmd-items-center tmd-gap-2.5 tmd-bg-background">
        <Button type="button" size="icon" variant="ghost" aria-label="Назад к тренировкам"
          title="Назад к тренировкам" disabled={saving} onClick={onBack} className="tmd-shrink-0">
          <ArrowLeft aria-hidden="true" />
        </Button>
        <Separator decorative orientation="vertical" className="tmd-h-5" />
        <Breadcrumb aria-label="Разделы тренировок" className="tmd-min-w-0">
          <BreadcrumbList className="tmd-m-0 tmd-list-none tmd-p-0">
            <BreadcrumbItem className="tmd-hidden sm:tmd-inline-flex">
              <BreadcrumbLink asChild>
                <Button type="button" size="sm" variant="link" disabled={saving} onClick={onBack}
                  className="tmd-h-auto tmd-p-0 tmd-text-muted-foreground">Тренировки</Button>
              </BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator className="tmd-hidden sm:tmd-block" />
            <BreadcrumbItem>
              <h2 tabIndex={-1} className="tmd-m-0 tmd-text-lg tmd-font-semibold tmd-leading-tight">
                <BreadcrumbPage className="tmd-font-semibold">Расписание тренировок</BreadcrumbPage>
              </h2>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
      </header>
      <form noValidate onSubmit={submit}>
        <fieldset disabled={saving} className="tmd-m-0 tmd-min-w-0 tmd-border-0 tmd-p-0">
          <ToggleGroup type="single" value={draft.mode} variant="outline" size="sm"
            aria-label="Режим расписания" className="tmd-flex-wrap tmd-justify-start tmd-gap-2"
            onValueChange={value => {
              if (value === "interval" || value === "weekdays") setDraft(old => ({ ...old, mode: value }));
            }}>
            <ToggleGroupItem value="interval" className={selectedToggle + " tmd-px-3"}>По интервалу</ToggleGroupItem>
            <ToggleGroupItem value="weekdays" className={selectedToggle + " tmd-px-3"}>По дням недели</ToggleGroupItem>
          </ToggleGroup>
          {draft.mode === "interval" ? (
            <div className="tmd-mt-3">
              <Label className="tmd-block tmd-text-sm tmd-font-medium" htmlFor={id + "-interval"}>Интервал между тренировками (дни)</Label>
              <div className="tmd-mt-1 tmd-flex tmd-flex-wrap tmd-items-center tmd-gap-2">
                <Input id={id + "-interval"} type="number" min={1} max={365} step={1} inputMode="numeric"
                  className={field + " tmd-max-w-24"} value={intervalInput}
                  onChange={event => {
                    setIntervalInput(event.target.value);
                    const number = Number(event.target.value);
                    setDraft(old => ({ ...old, intervalDays: number }));
                  }} />
                {Number.isInteger(draft.intervalDays) && draft.intervalDays > 0 && draft.intervalDays <= 365 &&
                  <span className={muted}>Дней отдыха: {draft.intervalDays - 1}</span>}
              </div>
            </div>
          ) : (
            <ToggleGroup type="multiple" value={draft.weekdays.map(String)} variant="outline" size="sm"
              aria-label="Дни тренировок" className="tmd-mt-3 tmd-flex-wrap tmd-justify-start tmd-gap-1.5"
              onValueChange={values => setDraft(old => ({ ...old, weekdays: values.map(Number) }))}>
              {WEEK.map(([day, label]) => (
                <ToggleGroupItem key={day} value={String(day)} className={selectedToggle + " tmd-px-2"}>{label}</ToggleGroupItem>
              ))}
            </ToggleGroup>
          )}

          <Label className="tmd-mt-3 tmd-block tmd-text-sm tmd-font-medium" htmlFor={id + "-start"}>Дата начала цикла</Label>
          <Input id={id + "-start"} className={field + " tmd-mt-1 tmd-max-w-48"} type="date" value={draft.startDate}
            onChange={event => setDraft(old => ({ ...old, startDate: event.target.value }))} />

          <div className="tmd-mb-2 tmd-mt-4 tmd-flex tmd-flex-wrap tmd-items-center tmd-justify-between tmd-gap-2">
            <h4 className="tmd-m-0 tmd-font-semibold">Цикл тренировок</h4>
            <Button type="button" size="sm" variant="outline" disabled={draft.steps.length >= 24}
              onClick={() => setDraft(old => ({ ...old, steps: [...old.steps, { muscle: "back", intensity: "heavy" }] }))}>
              <Plus aria-hidden="true" /> Шаг
            </Button>
          </div>
          <ol className="tmd-m-0 tmd-list-none tmd-space-y-2 tmd-p-0">
            {draft.steps.map((step, i) => <li key={i} className="tmd-flex tmd-flex-wrap tmd-items-center tmd-gap-1.5">
              <span className="tmd-w-4 tmd-text-right tmd-text-xs tmd-tabular-nums tmd-text-muted-foreground">{i + 1}</span>
              <div className="tmd-grid tmd-min-w-[168px] tmd-flex-1 tmd-grid-cols-2 tmd-gap-1.5">
                <Select value={step.muscle} disabled={saving}
                  onValueChange={value => editStep(i, { muscle: value as TrainingStep["muscle"] })}>
                  <SelectTrigger className={field} aria-label={"Группа мышц, шаг " + (i + 1)}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent portalContainer={portal} sideOffset={4} collisionPadding={8}>
                    {MUSCLES.map(([value, name]) => <SelectItem key={value} value={value}>{name}</SelectItem>)}
                  </SelectContent>
                </Select>
                <Select value={step.intensity} disabled={saving}
                  onValueChange={value => editStep(i, { intensity: value as TrainingStep["intensity"] })}>
                  <SelectTrigger className={field} aria-label={"Нагрузка, шаг " + (i + 1)}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent portalContainer={portal} sideOffset={4} collisionPadding={8}>
                    <SelectItem value="heavy">Тяжёлая</SelectItem>
                    <SelectItem value="light">Лёгкая</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="tmd-ml-auto tmd-flex tmd-items-center">
                <Button type="button" size="icon" variant="ghost" className="tmd-h-8 tmd-w-8" disabled={!i}
                  aria-label={"Шаг " + (i + 1) + " выше"} onClick={() => move(i, -1)}><ArrowUp aria-hidden="true" /></Button>
                <Button type="button" size="icon" variant="ghost" className="tmd-h-8 tmd-w-8" disabled={i === draft.steps.length - 1}
                  aria-label={"Шаг " + (i + 1) + " ниже"} onClick={() => move(i, 1)}><ArrowDown aria-hidden="true" /></Button>
                <Button type="button" size="icon" variant="ghost" className="tmd-h-8 tmd-w-8" disabled={draft.steps.length === 1}
                  aria-label={"Удалить шаг " + (i + 1)} onClick={() =>
                    setDraft(old => ({ ...old, steps: old.steps.filter((_, n) => n !== i) }))}><Trash2 aria-hidden="true" /></Button>
              </div>
            </li>)}
          </ol>

          {next.length > 0 && (
            <Card className="tmd-mt-4 tmd-border-0 tmd-bg-secondary tmd-p-3 tmd-shadow-none">
              <h4 id={id + "-upcoming"} className="tmd-m-0 tmd-text-sm tmd-font-semibold">Ближайшие тренировки</h4>
              <ItemGroup aria-labelledby={id + "-upcoming"} className="tmd-mt-1">
                {next.map(event => (
                  <Item key={event.date} role="listitem" size="sm" className="tmd-border-0 tmd-px-0 tmd-py-1">
                    <ItemMedia className="tmd-min-w-20 tmd-justify-start tmd-text-muted-foreground">
                      <time dateTime={event.date}>{formatScheduleDate(event.date)}</time>
                    </ItemMedia>
                    <ItemContent>
                      <ItemTitle className="tmd-font-normal">{trainingLabel(event.step)}</ItemTitle>
                    </ItemContent>
                  </Item>
                ))}
              </ItemGroup>
            </Card>
          )}
          {error && <Alert variant="destructive" className="tmd-mt-3"><AlertDescription>{error}</AlertDescription></Alert>}
          <div className="tmd-mt-3 tmd-flex tmd-flex-wrap tmd-justify-end tmd-gap-2">
            <Button type="button" variant="ghost" onClick={onCancel}>Отмена</Button>
            <Button type="submit">{saving ? "Сохраняю…" : "Сохранить"}</Button>
          </div>
        </fieldset>
      </form>
    </>
  );
}
