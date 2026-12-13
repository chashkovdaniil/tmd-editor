import { Button } from "./shadcn/button";
import * as React from "react";
import type { HistoryEntry } from "../sqliteCatalog";
import { Card, CardTitle } from "./shadcn/card";
import { Badge } from "./shadcn/badge";
import { ToggleGroup, ToggleGroupItem } from "./shadcn/toggle-group";
import { DetailsEmpty } from "./WorkoutDetails";

const dateLabel = (iso: string) => iso.split("-").reverse().join(".");
const number = (value: number) => value.toLocaleString("ru-RU", { maximumFractionDigits: 3 });

function Progress({ history }: { history: HistoryEntry[] }) {
  const [metric, setMetric] = React.useState<"weightKg" | "reps">("weightKg");
  const [selected, setSelected] = React.useState<number>();
  const gradient = React.useId().replace(/:/g, "");
  const points = history.flatMap(entry => {
    const values = entry.sets.map(set => set[metric]).filter((n): n is number => n !== null);
    return values.length ? [{ id: entry.id, date: entry.date, value: Math.max(...values) }] : [];
  }).slice(0, 12).reverse();
  const focus = points.find(p => p.id === selected) ?? points[points.length - 1];
  const unit = metric === "weightKg" ? " кг" : "";
  const values = points.map(p => p.value);
  const low = Math.min(...values);
  const high = Math.max(...values);
  const yPosition = (value: number) => high === low ? 50 : 88 - (value - low) * 76 / (high - low);
  const mid = metric === "reps" ? Math.round((low + high) / 2) : (low + high) / 2;
  const ticks = Array.from(new Set([high, mid, low]));
  const positions = points.map((point, i) => ({
    ...point, x: points.length === 1 ? 50 : i * 100 / (points.length - 1),
    y: yPosition(point.value),
  }));
  const path = positions.map(({ x, y }, i) => (i ? "L" : "M") + x + " " + y).join(" ");
  return (
    <Card className="tmd-p-4 tmd-shadow-none">
      <div className="tmd-flex tmd-flex-wrap tmd-items-center tmd-justify-between tmd-gap-2">
        <CardTitle>Прогресс</CardTitle>
        <ToggleGroup type="single" size="sm" aria-label="Показатель" value={metric}
          onValueChange={value => {
            if (value === "weightKg" || value === "reps") { setMetric(value); setSelected(undefined); }
          }}>
          <ToggleGroupItem value="weightKg" className="tmd-metric">Вес</ToggleGroupItem>
          <ToggleGroupItem value="reps" className="tmd-metric">Повторы</ToggleGroupItem>
        </ToggleGroup>
      </div>
      {!focus ? <DetailsEmpty>Нет значений для графика</DetailsEmpty> : <>
        <div className="tmd-mt-3 tmd-flex tmd-items-baseline tmd-justify-between tmd-gap-2" aria-live="polite">
          <strong className="tmd-text-2xl tmd-tabular-nums">{number(focus.value)}{unit}</strong>
          <time className="tmd-text-xs tmd-text-muted-foreground" dateTime={focus.date}>{dateLabel(focus.date)}</time>
        </div>
        <div className="tmd-text-xs tmd-text-muted-foreground">Максимум за подход</div>
        <div className="tmd-mt-3 tmd-grid tmd-grid-cols-[auto_minmax(0,1fr)] tmd-gap-x-3 tmd-gap-y-2 tmd-text-xs tmd-text-muted-foreground">
          <div className="tmd-grid tmd-h-28 tmd-tabular-nums tmd-whitespace-nowrap tmd-text-right">
            {ticks.map(value => (
              <span key={value} style={{ gridArea: "1/1", position: "relative", alignSelf: "start",
                top: yPosition(value) + "%", transform: "translateY(-50%)" }}>
                {number(value)}{unit}
              </span>
            ))}
          </div>
          <div className="tmd-relative tmd-mx-2 tmd-h-28">
            <svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
              <defs><linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
                <stop stopColor="var(--interactive-accent)" stopOpacity=".22" />
                <stop offset="1" stopColor="var(--interactive-accent)" stopOpacity=".01" />
              </linearGradient></defs>
              {ticks.map(value => <line key={value} x1={0} x2={100} y1={yPosition(value)} y2={yPosition(value)}
                stroke="var(--background-modifier-border)" strokeDasharray="3 4" vectorEffect="non-scaling-stroke" />)}
              {positions.length > 1 && <>
                <path d={path + " L100 100 L0 100 Z"} fill={`url(#${gradient})`} />
                <path d={path} fill="none" stroke="var(--interactive-accent)" strokeWidth="2.5"
                  strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
              </>}
            </svg>
            {positions.map(point => (
              <Button key={point.id} type="button" variant="ghost" className="tmd-chart-point"
                style={{ left: point.x + "%", top: point.y + "%" }}
                aria-pressed={point.id === focus.id}
                aria-label={dateLabel(point.date) + ", " + number(point.value) + unit}
                onClick={() => setSelected(point.id)} onFocus={() => setSelected(point.id)} />
            ))}
          </div>
          {points.length > 1 && <div className="tmd-col-start-2 tmd-flex tmd-justify-between">
            <span>{dateLabel(points[0].date)}</span><span>{dateLabel(points[points.length - 1].date)}</span>
          </div>}
        </div>
      </>}
    </Card>
  );
}

export function ExerciseHistory({ exerciseId, loadHistory, revision }: {
  exerciseId: number;
  loadHistory: (id: number) => Promise<HistoryEntry[]>;
  revision: object;
}) {
  const [rows, setRows] = React.useState<HistoryEntry[] | null>();
  React.useEffect(() => {
    let active = true;
    loadHistory(exerciseId).then(result => { if (active) setRows(result); })
      .catch(() => { if (active) setRows(null); });
    return () => { active = false; };
  }, [exerciseId, loadHistory, revision]);

  if (!rows) return <DetailsEmpty>{rows === null ? "Не удалось загрузить историю" : "Загрузка…"}</DetailsEmpty>;
  if (!rows.length) return <DetailsEmpty>История появится после двух подходов с повторами в одной тренировке.</DetailsEmpty>;
  return <>
    <Progress history={rows} />
    <h3 className="tmd-mb-1 tmd-mt-5 tmd-text-base tmd-font-semibold">История</h3>
    {rows.map(entry => (
      <div key={entry.id} className="tmd-flex tmd-items-baseline tmd-justify-between tmd-gap-3 tmd-py-3 tmd-border-0 tmd-border-b tmd-border-solid tmd-border-border">
        <time dateTime={entry.date} className="tmd-shrink-0 tmd-text-sm tmd-tabular-nums">{dateLabel(entry.date)}</time>
        <div className="tmd-flex tmd-flex-wrap tmd-justify-end tmd-gap-1">
          {entry.sets.map(({ weightKg, reps }, i) => (
            <Badge variant="secondary" key={i} className="tmd-whitespace-nowrap tmd-px-2 tmd-font-medium">
              {weightKg === null ? reps + " повт." : number(weightKg) + " кг" + (reps === null ? "" : " × " + reps)}
            </Badge>
          ))}
        </div>
      </div>
    ))}
  </>;
}
