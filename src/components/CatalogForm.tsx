import * as React from "react";
import type { Exercise, Group } from "../sqliteCatalog";
import { Button } from "./shadcn/button";
import { Card, CardTitle } from "./shadcn/card";
import { Input } from "./shadcn/input";
import { Label } from "./shadcn/label";
import { Alert, AlertDescription } from "./shadcn/alert";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./shadcn/select";

export function CatalogForm({ item, groups, save, cancel }: {
  item: Group | Exercise;
  groups: Group[];
  save: (next: Group | Exercise) => Promise<void>;
  cancel: () => void;
}) {
  const exercise = "groupId" in item ? item : undefined;
  const [name, setName] = React.useState(item.name);
  const [weight, setWeight] = React.useState(exercise?.oneRepMax?.toString().replace(".", ",") ?? "");
  const [group, setGroup] = React.useState(String(exercise?.groupId ?? "none"));
  const [portal, setPortal] = React.useState<HTMLDivElement | null>(null);
  const [error, setError] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const id = React.useId();
  const max = weight.trim() ? Number(weight.trim().replace(",", ".")) : null;
  const invalid = max !== null && (!/^\d+([.,]\d+)?$/.test(weight.trim()) || !Number.isFinite(max) || max <= 0);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (busy || invalid || !name.trim()) return;
    setBusy(true);
    setError("");
    const base = { id: item.id, name: name.trim() };
    try {
      await save(exercise ? { ...base, groupId: group === "none" ? null : Number(group), oneRepMax: max } : base);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
      setBusy(false);
    }
  }

  return (
    <Card className="tmd-p-4 tmd-shadow-none">
      <CardTitle className="tmd-mb-5">
        {exercise ? item.id ? "Изменить упражнение" : "Новое упражнение"
          : item.id ? "Переименовать группу" : "Новая группа"}
      </CardTitle>
      <form className="tmd-grid tmd-gap-4" onSubmit={submit}
        onKeyDown={event => { if (!busy && event.key === "Escape" && !event.defaultPrevented) cancel(); }}>
        <div className="tmd-grid tmd-gap-2">
          <Label htmlFor={id}>Название</Label>
          <Input id={id} autoFocus disabled={busy} value={name} onChange={e => setName(e.currentTarget.value)} />
        </div>
        {exercise && <>
          <div className="tmd-grid tmd-gap-2 tmd-min-w-0">
            <Label htmlFor={id + "-group"}>Группа мышц</Label>
            <Select value={group} onValueChange={setGroup} disabled={busy}>
              <SelectTrigger id={id + "-group"} className="tmd-min-w-0"><SelectValue /></SelectTrigger>
              <SelectContent portalContainer={portal} sideOffset={4} collisionPadding={8}>
                <SelectItem value="none">Без группы</SelectItem>
                {groups.map(g => <SelectItem value={String(g.id)} key={g.id}>{g.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="tmd-grid tmd-gap-2">
            <Label htmlFor={id + "-max"}>1RM, кг</Label>
            <Input id={id + "-max"} disabled={busy} inputMode="decimal" placeholder="Не задан"
              value={weight} aria-invalid={invalid} onChange={e => setWeight(e.currentTarget.value)} />
            {invalid && <span className="tmd-text-xs tmd-text-destructive">Укажи вес больше нуля или оставь поле пустым.</span>}
          </div>
        </>}
        {error && <Alert variant="destructive" role="alert"><AlertDescription>{error}</AlertDescription></Alert>}
        <div className="tmd-flex tmd-justify-end tmd-gap-2 tmd-mt-1">
          <Button type="button" variant="outline" disabled={busy} onClick={cancel}>Отмена</Button>
          <Button type="submit" disabled={busy || !name.trim() || invalid}>{busy ? "Сохраняю…" : "Сохранить"}</Button>
        </div>
      </form>
      <div ref={setPortal} />
    </Card>
  );
}
