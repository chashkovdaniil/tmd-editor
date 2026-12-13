import * as React from "react";
import { ArrowDown, ArrowUp, Plus, Settings, Trash2 } from "lucide-react";
import {
  defaultTrainingSchedule, localDateKey, MUSCLES, trainingLabel,
  upcomingTraining, validTrainingSchedule, type TrainingSchedule, type TrainingStep,
} from "../trainingSchedule";
import { Button } from "./shadcn/button";
import { Input } from "./shadcn/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./shadcn/select";
import { Card, CardContent, CardHeader } from "./shadcn/card";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "./shadcn/collapsible";

const WEEK = [[1,"Пн"],[2,"Вт"],[3,"Ср"],[4,"Чт"],[5,"Пт"],[6,"Сб"],[0,"Вс"]] as const;
const field = "tmd-min-w-0 tmd-bg-background tmd-px-2 tmd-text-base tmd-text-foreground";
const muted = "tmd-text-xs tmd-text-muted-foreground";

function formatDate(iso: string) {
  return new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "short", weekday: "short", timeZone: "UTC" })
    .format(new Date(iso + "T00:00:00Z"));
}

export function TrainingScheduleSettings({ schedule, onSave, children }: React.PropsWithChildren<{
  schedule: TrainingSchedule | null;
  onSave: (plan: TrainingSchedule) => Promise<void>;
}>) {
  const [open, setOpen] = React.useState(false);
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

  function changeOpen(nextOpen: boolean) {
    if (saving) return;
    if (nextOpen) {
      const current = schedule ?? defaultTrainingSchedule();
      setDraft(current);
      setIntervalInput(String(current.intervalDays));
      setError("");
    }
    setOpen(nextOpen);
  }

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
      setOpen(false);
    } catch (reason) {
      setError("Не удалось сохранить расписание. " + String(reason));
    } finally { setSaving(false); }
  }

  return (
    <Collapsible open={open} onOpenChange={changeOpen}>
      <header ref={header} className="tmd-mb-2 tmd-flex tmd-flex-wrap tmd-items-center tmd-justify-between tmd-gap-3">
        <h2 className="tmd-m-0 tmd-text-[22px] tmd-font-bold tmd-leading-tight">Тренировки</h2>
        <div className="tmd-flex tmd-items-center tmd-gap-2">
          {children}
          <CollapsibleTrigger asChild>
            <Button type="button" size="icon" variant={open ? "secondary" : "outline"} aria-label="Настройки расписания" title="Настройки расписания">
              <Settings aria-hidden="true" />
            </Button>
          </CollapsibleTrigger>
        </div>
      </header>
      <CollapsibleContent>
        <Card className="tmd-mb-4 tmd-shadow-none">
          <CardHeader className="tmd-px-3.5 tmd-py-3.5">
            <h3 className="tmd-m-0 tmd-text-lg tmd-font-semibold">Расписание тренировок</h3>
            <p className={muted}>План не меняет историю тренировок.</p>
          </CardHeader>
          <CardContent className="tmd-px-3.5 tmd-pb-3.5">
            <form noValidate onSubmit={submit}>
              <fieldset disabled={saving} className="tmd-m-0 tmd-min-w-0 tmd-border-0 tmd-p-0">
                <div className="tmd-flex tmd-flex-wrap tmd-gap-2" role="group" aria-label="Режим расписания">
                  <Button type="button" size="sm" variant={draft.mode === "interval" ? "default" : "outline"}
                    aria-pressed={draft.mode === "interval"} onClick={() => setDraft(old => ({ ...old, mode: "interval" }))}>
                    По интервалу
                  </Button>
                  <Button type="button" size="sm" variant={draft.mode === "weekdays" ? "default" : "outline"}
                    aria-pressed={draft.mode === "weekdays"} onClick={() => setDraft(old => ({ ...old, mode: "weekdays" }))}>
                    По дням недели
                  </Button>
                </div>
                {draft.mode === "interval" ? (
                  <div className="tmd-mt-3">
                    <label className="tmd-block tmd-text-sm tmd-font-medium" htmlFor={id + "-interval"}>Интервал между тренировками (дни)</label>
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
                  <div className="tmd-mt-3 tmd-flex tmd-flex-wrap tmd-gap-1.5" role="group" aria-label="Дни тренировок">
                    {WEEK.map(([day, label]) => {
                      const selected = draft.weekdays.includes(day);
                      return <Button key={day} type="button" size="sm" aria-pressed={selected}
                        variant={selected ? "default" : "outline"} className="tmd-px-2"
                        onClick={() => setDraft(old => ({ ...old, weekdays: selected
                          ? old.weekdays.filter(x => x !== day) : [...old.weekdays, day] }))}>{label}</Button>;
                    })}
                  </div>
                )}

                <label className="tmd-mt-3 tmd-block tmd-text-sm tmd-font-medium" htmlFor={id + "-start"}>Дата начала цикла</label>
                <Input id={id + "-start"} className={field + " tmd-mt-1 tmd-max-w-48"} type="date" value={draft.startDate}
                  onChange={event => setDraft(old => ({ ...old, startDate: event.target.value }))} />
                <p className={muted + " tmd-mb-0 tmd-mt-1"}>{draft.mode === "interval"
                  ? "В этот день запланирован первый шаг."
                  : "Первый шаг выпадет на ближайший выбранный день, начиная с этой даты."}</p>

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

                <div className="tmd-mt-4 tmd-rounded-md tmd-bg-secondary tmd-p-3">
                  <h4 className="tmd-m-0 tmd-text-sm tmd-font-semibold">Ближайшие тренировки</h4>
                  {next.length ? <ul className="tmd-mb-0 tmd-mt-1 tmd-list-none tmd-space-y-1 tmd-p-0 tmd-text-sm">
                    {next.map(event => <li key={event.date} className="tmd-flex tmd-flex-wrap tmd-gap-x-2">
                      <time dateTime={event.date} className="tmd-min-w-20 tmd-text-muted-foreground">{formatDate(event.date)}</time>
                      <span>{trainingLabel(event.step)}</span>
                    </li>)}
                  </ul> : <p className={muted + " tmd-mb-0 tmd-mt-1"}>Укажи дату начала и параметры, чтобы увидеть план.</p>}
                </div>
                {error && <p role="alert" className="tmd-text-sm tmd-text-destructive">{error}</p>}
                <div className="tmd-mt-3 tmd-flex tmd-flex-wrap tmd-justify-end tmd-gap-2">
                  <Button type="button" variant="ghost" onClick={() => changeOpen(false)}>Отмена</Button>
                  <Button type="submit">{saving ? "Сохраняю…" : "Сохранить"}</Button>
                </div>
              </fieldset>
            </form>
          </CardContent>
        </Card>
      </CollapsibleContent>
      {!open && schedule && <p className={muted + " tmd-mb-2 tmd-mt-0"}>
        {(() => {
          const first = upcomingTraining(schedule, localDateKey(), 1)[0];
          return first ? "По плану: " + formatDate(first.date) + " · " + trainingLabel(first.step) : null;
        })()}
      </p>}
    </Collapsible>
  );
}
