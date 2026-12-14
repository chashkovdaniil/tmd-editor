import * as React from "react";
import { ArrowRight, BarChart3, CalendarClock, TrendingUp } from "lucide-react";
import { Card } from "./shadcn/card";
import { Badge } from "./shadcn/badge";
import { ToggleGroup, ToggleGroupItem } from "./shadcn/toggle-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./shadcn/select";
import { parseWorkoutTitle, type Intensity } from "../trainingSchedule";
import { parseSetField, type ExerciseDraft, type WorkoutSetDraft } from "../workoutSetDraft";
import type { Exercise, HistoryEntry, PreviousSets, WorkoutListRow } from "../sqliteCatalog";
import { workoutTonnage } from "../workoutTonnage";
import { usesMobileToolbar } from "../mobileToolbar";

type Logged = { weightKg: number | null; reps: number };
const format = (n: number) => n.toLocaleString("ru-RU");
const setLabel = (s?: Logged) => !s ? "Нет данных" : s.weightKg === null ? `${format(s.reps)} повт.` : `${format(s.weightKg)} кг × ${format(s.reps)}`;
const best = (sets: Logged[]) => [...sets].sort((a,b) => (b.weightKg ?? -1) - (a.weightKg ?? -1) || b.reps - a.reps)[0];
const modes = [{key:"today",name:"Сводка",icon:BarChart3},{key:"compare",name:"Сравнение",icon:CalendarClock},{key:"trend",name:"Динамика",icon:TrendingUp}] as const;
type Mode = typeof modes[number]["key"];
const dayLabel = (date: string) => date.slice(8,10) + "." + date.slice(5,7);
const report = (rows: WorkoutSetDraft, exercise: ExerciseDraft): Logged[] => (rows[exercise.id] ?? []).flatMap(set => {
  try {
    const reps = parseSetField(set.reps, "reps");
    if (reps === null || reps <= 0) return [];
    return [{reps, weightKg: parseSetField(set.weight,"weight")}];
  } catch { return []; }
});

function TrendChart({ points }: { points: {date:string;reps:number}[] }) {
  const max = Math.max(4,Math.ceil(Math.max(...points.map(p=>p.reps))/4)*4);
  const x = (i: number) => 38 + i * (260 / Math.max(1,points.length - 1));
  const y = (value: number) => 117 - value/max*91;
  const title = React.useId();
  return <svg viewBox="0 0 320 145" role="img" aria-labelledby={title} className="tmd-block tmd-w-full tmd-overflow-visible">
    <title id={title}>{points.map(p => `${dayLabel(p.date)}: ${p.reps} повт.`).join("; ")}</title>
    {[0,max/2,max].map(t => <g key={t} fill="var(--tmd-muted-foreground)" fontSize="10">
      <line x1="25" x2="312" y1={y(t)} y2={y(t)} stroke="var(--tmd-border)" />
      <text x="16" y={y(t)+3} textAnchor="end">{t}</text>
    </g>)}
    <polyline fill="none" stroke="var(--text-accent, var(--tmd-primary))" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" points={points.map((p,i)=>`${x(i)},${y(p.reps)}`).join(" ")} />
    {points.map((p,i) => <g key={i} fontSize="10" textAnchor="middle">
      <circle cx={x(i)} cy={y(p.reps)} r={i===points.length-1 ? 5 : 3.5} fill="var(--text-accent, var(--tmd-primary))"/>
      <text x={x(i)} y={y(p.reps)-10} fill="var(--tmd-foreground)">{p.reps}</text>
      <text x={x(i)} y={136} fill="var(--tmd-muted-foreground)">{dayLabel(p.date)}</text>
    </g>)}
  </svg>;
}

export function WorkoutSummaryPreview({id,date,rows,exercises,catalog,previous,intensity,archive,loadHistory}:{
  id:number;date:string;rows:WorkoutSetDraft;exercises:ExerciseDraft[];catalog:Exercise[];previous?:PreviousSets;
  intensity:Intensity|"";archive:WorkoutListRow[];loadHistory:(id:number)=>Promise<HistoryEntry[]>;
}) {
  const [mode,setMode]=React.useState<Mode>("today");
  const surface=React.useRef<HTMLDivElement>(null);
  const [selection,setSelection]=React.useState<string>();
  const [history,setHistory]=React.useState<{key:number;entries:HistoryEntry[];failed?:boolean}>();
  const group = new Map<string,{name:string;catalogId?:number;sets:Logged[]}>();
  for (const exercise of exercises) {
    const current=group.get(exercise.name) ?? {name:exercise.name,catalogId:catalog.find(c=>c.name===exercise.name)?.id,sets:[]};
    current.sets.push(...report(rows,exercise));
    group.set(exercise.name,current);
  }
  const done=[...group.values()].filter(g=>g.sets.length>0);
  const active=done.find(g=>g.name===selection) ?? done[0];
  const activeId=active?.catalogId;
  React.useEffect(()=>{
    if(mode!=="trend"||activeId===undefined)return;
    let live=true;
    loadHistory(activeId).then(entries=>{if(live)setHistory({key:activeId,entries});},()=>{if(live)setHistory({key:activeId,entries:[],failed:true});});
    return ()=>{live=false;};
  },[mode,activeId,loadHistory]);
  const all=done.flatMap(g=>g.sets);
  const volume=done.map(g=>({...g,tonnage:workoutTonnage(g.sets)}));
  const maxTonnage=Math.max(0,...volume.map(g=>g.tonnage ?? 0));
  const totalTonnage=workoutTonnage(all);
  const priorLabel=intensity==="heavy"?"Прошлая тяжёлая":intensity==="light"?"Прошлая лёгкая":"Прошлая тренировка";
  const bestNow=active && best(active.sets);
  const load=bestNow?.weightKg;
  const currentHistory=history?.key===activeId ? history : undefined;
  const sameIntensity = new Set(archive.filter(w=>parseWorkoutTitle(w.title,[]).intensity===intensity).map(w=>w.id));
  const priorPoints=(currentHistory?.entries ?? []).filter(entry=>entry.id!==id && entry.date<date && sameIntensity.has(entry.id)).flatMap(entry=>{
    if(load===undefined||load===null)return [];
    const reps=Math.max(0,...entry.sets.filter(s=>s.weightKg===load).map(s=>s.reps ?? 0));
    return reps>0?[{date:entry.date,reps}]:[];
  }).slice(0,5).reverse();
  const points=bestNow ? [...priorPoints,{date,reps:bestNow.reps}] : [];
  return <Card ref={surface} data-workout-summary className="tmd-mt-4 tmd-rounded-xl tmd-p-4">
    <h3 className="tmd-m-0 tmd-text-lg tmd-font-semibold">Итоги тренировки</h3>
    <ToggleGroup type="single" value={mode} onValueChange={value=>{if(value)setMode(value as Mode);}} aria-label="Варианты итогов" className="tmd-my-3 tmd-grid tmd-grid-cols-3 tmd-gap-1 tmd-rounded-lg tmd-bg-secondary tmd-p-1">
      {modes.map(({key,name,icon:Icon})=><ToggleGroupItem key={key} size="sm" value={key} className="tmd-w-full tmd-gap-1 tmd-border-0 tmd-bg-transparent tmd-px-1 tmd-text-xs tmd-text-muted-foreground data-[state=on]:tmd-bg-background data-[state=on]:tmd-text-foreground"><Icon size={13} aria-hidden />{name}</ToggleGroupItem>)}
    </ToggleGroup>
    {done.length===0 ? <p className="tmd-my-3 tmd-text-sm tmd-text-muted-foreground">Итоги появятся после первого записанного подхода.</p> : mode==="today" ?
      <div>
        <div className="tmd-grid tmd-grid-cols-3 tmd-gap-2">
          {[[done.length,"Упражнения"],[all.length,"Подходы"],[all.reduce((total,s)=>total+s.reps,0),"Повторы"]].map(([value,label])=>
            <div key={label} className="tmd-rounded-lg tmd-bg-secondary tmd-p-2.5"><b className="tmd-block tmd-tabular-nums tmd-text-xl">{format(Number(value))}</b><span className="tmd-text-xs tmd-text-muted-foreground">{label}</span></div>)}
        </div>
        <div className="tmd-mb-2 tmd-mt-4 tmd-flex tmd-items-baseline tmd-justify-between tmd-gap-2">
          <h4 className="tmd-m-0 tmd-text-sm tmd-font-semibold">Тоннаж по упражнениям</h4>
          {totalTonnage !== null && <span className="tmd-whitespace-nowrap tmd-text-xs tmd-text-muted-foreground" data-total-tonnage>Всего: {format(totalTonnage)} кг</span>}
        </div>
        <div className="tmd-grid tmd-gap-3">{volume.map(g=><div key={g.name} data-exercise-tonnage>
          <div className="tmd-mb-1 tmd-flex tmd-justify-between tmd-gap-2 tmd-text-sm">
            <span className="tmd-min-w-0 tmd-break-words">{g.name}<span className="tmd-block tmd-text-xs tmd-text-muted-foreground">Подходы: {format(g.sets.length)}</span></span>
            {g.tonnage === null
              ? <span className="tmd-shrink-0 tmd-text-xs tmd-text-muted-foreground">Вес не указан</span>
              : <b className="tmd-shrink-0 tmd-whitespace-nowrap tmd-tabular-nums">{format(g.tonnage)} кг</b>}
          </div>
          {g.tonnage !== null && <div aria-hidden="true" className="tmd-h-1.5 tmd-overflow-hidden tmd-rounded-full tmd-bg-secondary"><div className="tmd-h-full tmd-rounded-full tmd-bg-primary" style={{width:`${(maxTonnage ? g.tonnage/maxTonnage : 0)*100}%`}}/></div>}
        </div>)}</div>
        <p className="tmd-mb-0 tmd-mt-3 tmd-text-xs tmd-text-muted-foreground">Вес × повторы, сумма по подходам с указанным весом.</p>
      </div> : mode==="compare" ?
      <div>
        <div className="tmd-text-sm tmd-text-muted-foreground">{priorLabel} → сегодня</div>
        <p className="tmd-mb-0 tmd-mt-1 tmd-text-xs tmd-text-muted-foreground">Самый тяжёлый подход в каждом упражнении</p>
        <div className="tmd-mt-3 tmd-grid tmd-gap-2">{done.map(g=>{
          const now=best(g.sets);
          const old=best(g.catalogId===undefined?[]:previous?.[g.catalogId]??[]);
          const delta=old && now && old.weightKg!==null && old.weightKg===now.weightKg ? now.reps-old.reps : 0;
          return <div key={g.name} className="tmd-rounded-lg tmd-bg-secondary tmd-p-2.5">
            <div className="tmd-mb-1.5 tmd-text-sm tmd-font-semibold">{g.name}</div>
            <div className="tmd-flex tmd-flex-wrap tmd-items-center tmd-gap-2 tmd-text-xs tmd-tabular-nums">
              <span className="tmd-text-muted-foreground">{setLabel(old)}</span><ArrowRight size={13} aria-hidden /><b>{setLabel(now)}</b>
              {delta!==0 && <Badge variant="outline" className="tmd-ml-auto tmd-whitespace-nowrap">{delta>0?"+":""}{delta} повт.</Badge>}
            </div>
          </div>;
        })}</div>
      </div> :
      <div>
        <Select value={active?.name} onValueChange={setSelection}>
          <SelectTrigger className="tmd-text-foreground" aria-label="Упражнение для графика"><SelectValue /></SelectTrigger>
          <SelectContent portalContainer={surface.current} side={usesMobileToolbar() ? "top" : "bottom"} sideOffset={4} collisionPadding={8}>{done.map(g=><SelectItem key={g.name} value={g.name}>{g.name}</SelectItem>)}</SelectContent>
        </Select>
        <div className="tmd-mt-3 tmd-rounded-lg tmd-bg-secondary tmd-p-2">
          <div className="tmd-px-1 tmd-text-sm tmd-font-semibold">Повторы {load===null||load===undefined?"":`с ${format(load)} кг`}</div>
          <div className="tmd-px-1 tmd-text-xs tmd-text-muted-foreground">{intensity==="heavy"?"Тяжёлые тренировки":intensity==="light"?"Лёгкие тренировки":"Тренировки без типа"}</div>
          {points.length>=2 ? <TrendChart points={points} /> : <p className="tmd-mb-1 tmd-px-1 tmd-text-xs tmd-text-muted-foreground">
            {currentHistory?.failed?"Не удалось загрузить историю.":activeId!==undefined&&!currentHistory?"Загружаю историю…":"Для графика нужно хотя бы два занятия с этим весом."}</p>}
        </div>
      </div>}
  </Card>;
}
