import * as React from "react";
import type { CatalogExercise } from "../exerciseCatalog";

interface Props {
  value: string;
  onChange: (name: string) => void;
  loadExercises?: () => Promise<CatalogExercise[]>;
  onCancel: () => void;
  onConfirm: () => void;
}

const normalize = (text: string) => text.toLowerCase().replace(/ё/g, "е").trim();

export function ExerciseNameField({ value, onChange, loadExercises, onCancel, onConfirm }: Props) {
  const [items, setItems] = React.useState<CatalogExercise[]>([]);
  const [failed, setFailed] = React.useState(false);
  const [filtering, setFiltering] = React.useState(false);
  const [active, setActive] = React.useState(-1);
  const listId = React.useId();
  const list = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (!loadExercises) return;
    let cancelled = false;
    loadExercises().then(
      rows => { if (!cancelled) setItems(rows); },
      () => { if (!cancelled) setFailed(true); }
    );
    return () => { cancelled = true; };
  }, [loadExercises]);

  // Show the full catalog before typing, even when replacing a misspelled name.
  const words = filtering ? normalize(value).split(/\s+/) : [];
  const matches = items.filter(item => {
    const text = normalize(item.name + " " + (item.category ?? ""));
    return words.every(word => text.includes(word));
  });

  function change(name: string) {
    onChange(name);
    setFiltering(true);
    setActive(-1);
    if (list.current) list.current.scrollTop = 0;
  }

  function handleKey(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing) return;
    const { key } = event;
    if (key === "Escape") onCancel();
    else if (key === "Enter") {
      if (matches[active]) change(matches[active].name);
      else if (value.trim()) onConfirm();
    } else if (matches.length && (key === "ArrowDown" || key === "ArrowUp")) {
      const next = key === "ArrowDown" ? (active + 1) % matches.length
        : active <= 0 ? matches.length - 1 : active - 1;
      setActive(next);
      list.current?.children[next]?.scrollIntoView({ block: "nearest" });
    } else return;
    event.preventDefault();
    event.stopPropagation();
  }

  return (
    <div style={{ marginBottom: 16 }}>
      <input
        type="text" autoFocus autoComplete="off" role="combobox"
        aria-label="Название упражнения" aria-autocomplete="list"
        aria-expanded={matches.length > 0}
        aria-controls={matches.length ? listId : undefined}
        aria-activedescendant={matches[active] ? listId + active : undefined}
        placeholder={items.length ? "Название или группа мышц" : "Название упражнения"}
        value={value}
        onFocus={event => event.currentTarget.select()}
        onChange={event => change(event.target.value)}
        onKeyDown={handleKey}
        style={{
          width: "100%", height: 40, padding: "0 12px", boxSizing: "border-box",
          background: "var(--background-primary)", color: "var(--text-normal)",
          border: "1px solid var(--interactive-accent)", borderRadius: 9, fontSize: 16,
        }}
      />
      {matches.length > 0 && (
        <div ref={list} id={listId} role="listbox" aria-label="Упражнения" style={{
          marginTop: 8, maxHeight: "min(205px, 34vh)", overflowY: "auto",
          overscrollBehavior: "contain", borderRadius: 8,
        }}>
          {matches.map(({ name, category }, i) => (
            <div key={i} id={listId + i} role="option" aria-selected={value === name}
              onMouseMove={() => setActive(i)}
              onMouseLeave={() => setActive(-1)}
              onMouseDown={event => event.preventDefault()}
              onClick={() => change(name)}
              style={{
                display: "flex", alignItems: "center", justifyContent: "space-between",
                padding: "10px 12px", gap: 12, cursor: "pointer", borderRadius: 8,
                fontSize: 15, lineHeight: 1.4, overflowWrap: "anywhere",
                background: active === i ? "var(--background-modifier-hover)"
                  : value === name ? "var(--background-secondary)" : undefined,
                color: value === name ? "var(--text-accent)" : "var(--text-normal)",
              }}>
              <span>{name}</span>
              {category && <span style={{ fontSize: 13, color: "var(--text-muted)", flexShrink: 0 }}>{category}</span>}
            </div>
          ))}
        </div>
      )}
      {(failed || (items.length > 0 && !matches.length)) && (
        <div role="status" style={{ fontSize: 13, marginTop: 10, color: "var(--text-muted)" }}>
          {failed ? "Не удалось прочитать список. Введите название вручную." : "Совпадений нет. Можно сохранить своё название."}
        </div>
      )}
    </div>
  );
}
