import * as React from "react";
import type { Group, Exercise, HistoryEntry } from "../sqliteCatalog";
import { ExerciseHistory } from "./ExerciseHistory";
import { CatalogForm } from "./CatalogForm";
import { DetailsEmpty, DetailsIcon } from "./WorkoutDetails";
import { Button } from "./shadcn/button";
import { Input } from "./shadcn/input";
import { Badge } from "./shadcn/badge";
import { Card } from "./shadcn/card";

const sections = { exercises: "Упражнения", groups: "Группы" };
export type CatalogSection = keyof typeof sections;

export function CatalogMenu({ onOpen }: {
  onOpen: (section: CatalogSection, trigger: HTMLButtonElement) => void;
}) {
  const [open, setOpen] = React.useState(false);
  const trigger = React.useRef<HTMLButtonElement>(null);
  const root = React.useRef<HTMLDivElement>(null);
  const id = React.useId();

  React.useEffect(() => {
    const node = root.current;
    if (!node || !open) return;
    function outside(event: Event) {
      if (node && !event.composedPath().includes(node)) setOpen(false);
    }
    const doc = node.ownerDocument;
    doc.addEventListener("pointerdown", outside);
    doc.addEventListener("focusin", outside);
    return () => {
      doc.removeEventListener("pointerdown", outside);
      doc.removeEventListener("focusin", outside);
    };
  }, [open]);

  return (
    <div ref={root} className="tmd-relative" onKeyDown={event => {
      if (open && event.key === "Escape") {
        event.stopPropagation();
        setOpen(false);
        trigger.current?.focus();
      }
    }}>
      <Button ref={trigger} type="button" size="icon" variant="outline"
        title="Справочники" aria-label="Справочники" aria-expanded={open}
        aria-controls={open ? id : undefined} onClick={() => setOpen(!open)}>
        <DetailsIcon name="library" />
      </Button>
      {open && (
        <div id={id} role="group" aria-label="Справочники"
          className="tmd-absolute tmd-right-0 tmd-top-full tmd-z-10 tmd-mt-1 tmd-w-44 tmd-rounded-md tmd-border tmd-border-solid tmd-border-border tmd-bg-popover tmd-p-1 tmd-shadow">
          {(["exercises", "groups"] as const).map(section => (
            <Button key={section} type="button" variant="ghost"
              className="tmd-h-10 tmd-w-full tmd-justify-start tmd-px-3"
              onClick={() => {
                setOpen(false);
                if (trigger.current) onOpen(section, trigger.current);
              }}>
              <DetailsIcon name={section === "exercises" ? "dumbbell" : "layers"} />
              {sections[section]}
            </Button>
          ))}
        </div>
      )}
    </div>
  );
}

const key = (text: string) => text.trim().toLowerCase().replace(/ё/g, "е");

export interface CatalogProps {
  catalog: { groups: Group[]; exercises: Exercise[] };
  loadHistory: (id: number) => Promise<HistoryEntry[]>;
  onSaveCatalogItem: (baseline: Group | Exercise, next: Group | Exercise) => Promise<void>;
}

function Rows({ items, subtitle, open }: {
  items: Group[];
  subtitle: (item: Group) => string;
  open: (id: number) => void;
}) {
  return (
    <Card className="tmd-p-1 tmd-shadow-none">
      {items.map(item => (
        <Button key={item.id} variant="ghost" type="button" onClick={() => open(item.id)}
          className="tmd-h-auto tmd-min-h-12 tmd-w-full tmd-justify-start tmd-whitespace-normal tmd-px-3 tmd-py-3 tmd-text-left">
          <span className="tmd-flex-1 tmd-min-w-0">{item.name}</span>
          <span className="tmd-text-xs tmd-text-muted-foreground tmd-font-normal tmd-max-w-[40%]">{subtitle(item)}</span>
          <DetailsIcon name="chevron-right" className="tmd-text-muted-foreground" />
        </Button>
      ))}
    </Card>
  );
}

const byName = (a: Group, b: Group) => a.name.localeCompare(b.name, "ru");
const kg = (weight: number) => weight.toLocaleString("ru-RU") + " кг";

export function WorkoutCatalog({ section, catalog, loadHistory, onSaveCatalogItem, onBack }: CatalogProps & {
  section: CatalogSection;
  onBack: () => void;
}) {
  const [query, setQuery] = React.useState("");
  const [groupId, setGroupId] = React.useState<number>();
  const [exerciseId, setExerciseId] = React.useState<number>();
  const [editing, setEditing] = React.useState<Group | Exercise>();
  const heading = React.useRef<HTMLHeadingElement>(null);
  const groups = React.useMemo(() => [...catalog.groups].sort(byName), [catalog]);
  const exercises = React.useMemo(() => [...catalog.exercises].sort(byName), [catalog]);
  const group = groups.find(g => g.id === groupId);
  const exercise = exercises.find(ex => ex.id === exerciseId);
  const detail = exercise ?? group;
  const title = detail?.name ?? sections[section];
  const groupName = (id: number | null) => groups.find(g => g.id === id)?.name ?? "Без группы";
  const members = exercises.filter(ex => ex.groupId === groupId);
  const byGroup = section === "groups";
  const matches = (value: string) => key(value).includes(key(query));
  const results = byGroup ? groups.filter(g => matches(g.name))
    : exercises.filter(ex => matches(ex.name) || matches(groupName(ex.groupId)));

  React.useEffect(() => {
    if (editing) return;
    const node = heading.current;
    node?.focus({ preventScroll: true });
    const area = node?.closest(".view-content") ?? node?.ownerDocument.scrollingElement;
    if (area) area.scrollTop = 0;
  }, [groupId, exerciseId, editing]);

  function back() {
    if (exerciseId) setExerciseId(undefined);
    else if (groupId) setGroupId(undefined);
    else onBack();
  }

  const createExercise = () => setEditing({ id: 0, name: "", groupId: groupId ?? null, oneRepMax: null });
  const action = exercise ? "Изменить упражнение" : group ? "Переименовать группу"
    : byGroup ? "Добавить группу" : "Добавить упражнение";

  if (editing) return (
    <CatalogForm item={editing} groups={groups} cancel={() => setEditing(undefined)} save={async next => {
      await onSaveCatalogItem(editing, next);
      if (!editing.id) setQuery("");
      setEditing(undefined);
    }} />
  );

  return (
    <section className="tmd-mx-auto tmd-max-w-2xl">
      <header className="tmd-page-topbar tmd-mb-3 tmd-flex tmd-items-center tmd-gap-2 tmd-bg-background">
        <Button type="button" size="icon" variant="ghost" aria-label="Назад" onClick={back}>
          <DetailsIcon name="arrow-left" />
        </Button>
        <h2 ref={heading} tabIndex={-1} className="tmd-m-0 tmd-flex-1 tmd-min-w-0 tmd-text-xl tmd-font-semibold tmd-leading-tight">
          {title}
        </h2>
        <Button type="button" size="icon" variant="outline" aria-label={action} title={action}
          onClick={() => detail ? setEditing(detail) : byGroup ? setEditing({ id: 0, name: "" }) : createExercise()}>
          <DetailsIcon name={detail ? "pencil" : "plus"} />
        </Button>
      </header>
      {(exerciseId && !exercise) || (groupId && !group && !exercise)
        ? <DetailsEmpty>Запись больше не найдена</DetailsEmpty>
        : exercise ? <>
          <div className="tmd-mb-4 tmd-flex tmd-items-center tmd-justify-between tmd-gap-3">
            <Badge variant="secondary" className="tmd-py-1">{groupName(exercise.groupId)}</Badge>
            <div className="tmd-flex tmd-shrink-0 tmd-gap-2 tmd-items-baseline">
              <span className="tmd-text-sm tmd-text-muted-foreground">1RM</span>
              <strong>{exercise.oneRepMax === null ? "—" : kg(exercise.oneRepMax)}</strong>
            </div>
          </div>
          <ExerciseHistory key={exercise.id} exerciseId={exercise.id} loadHistory={loadHistory} revision={catalog} />
        </> : group ? <>
          <div className="tmd-mb-3 tmd-flex tmd-items-center tmd-gap-2">
            <h3 className="tmd-m-0 tmd-text-base tmd-font-semibold">Упражнения</h3>
            <Badge variant="secondary">{members.length}</Badge>
          </div>
          {members.length > 0 && <Rows items={members} open={setExerciseId} subtitle={item => {
            const max = exercises.find(ex => ex.id === item.id)?.oneRepMax;
            return max == null ? "" : "1RM " + kg(max);
          }} />}
          <Button type="button" variant="outline" className="tmd-w-full tmd-mt-3 tmd-h-10" onClick={createExercise}>
            <DetailsIcon name="plus" /> Добавить упражнение
          </Button>
        </> : <>
          <Input type="search" value={query} onChange={event => setQuery(event.target.value)}
            aria-label="Поиск" placeholder={byGroup ? "Название группы" : "Упражнение или группа"} className="tmd-mb-3" />
          {results.length ? <Rows items={results} open={byGroup ? setGroupId : setExerciseId}
            subtitle={item => byGroup ? String(exercises.filter(ex => ex.groupId === item.id).length)
              : groupName(exercises.find(ex => ex.id === item.id)?.groupId ?? null)} />
            : <DetailsEmpty>{query ? "Ничего не найдено" : byGroup ? "Групп пока нет" : "Упражнений пока нет"}</DetailsEmpty>}
        </>}
    </section>
  );
}
