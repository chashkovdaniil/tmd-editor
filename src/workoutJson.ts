import type { TmdFile } from "./TmdParser";

type Cell = string | number | null;

interface WorkoutSet {
  position: number;
  weight: Cell;
  reps: Cell;
  extra?: Cell[];
}

export interface WorkoutRow {
  position: number;
  name_id: number;
  workout_note?: string;
  note?: string;
  columns?: string[];
  sets: WorkoutSet[];
}

const defaultColumns = ["Вес", "Повторы"];

function check(valid: unknown, field: string): asserts valid {
  if (!valid) throw new Error(`Некорректный JSON тренировки: ${field}`);
}

function positiveInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}

// Keep partially typed numbers, leading zeroes, commas and text verbatim.
function encodeCell(value: string): Cell {
  if (value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) && String(number) === value ? number : value;
}

function decodeCell(value: unknown): string {
  check(value === null || typeof value === "string" || Number.isFinite(value), "значение ячейки");
  return value === null ? "" : String(value);
}

export function encodeWorkout(tmd: TmdFile, idForName: (name: string) => number): WorkoutRow[] {
  return tmd.exercises.map(({ name, note, table }, index) => {
    const id = idForName(name);
    check(positiveInteger(id), "name_id");
    const [columns = [], ...rows] = table;
    const standard = columns.length === 2 && columns.every((col, i) => col === defaultColumns[i]);
    return {
      position: index + 1,
      name_id: id,
      ...(index === 0 && tmd.preamble && { workout_note: tmd.preamble }),
      ...(note !== undefined && { note }),
      ...(!standard && { columns }),
      sets: rows.map((row, i) => {
        check(row.length === columns.length, "число столбцов");
        return {
          position: i + 1,
          weight: encodeCell(row[0] ?? ""),
          reps: encodeCell(row[1] ?? ""),
          ...(row.length > 2 && { extra: row.slice(2).map(encodeCell) }),
        };
      }),
    };
  });
}

// Never silently drop unknown fields or guess the order of conflicting rows.
function ordered(input: unknown, fields: string[]): Record<string, unknown>[] {
  check(Array.isArray(input), "ожидался список");
  const rows = input.map((item: unknown) => {
    check(item && typeof item === "object" && !Array.isArray(item), "ожидался объект");
    const row = item as Record<string, unknown>;
    check(Object.keys(row).every(key => fields.includes(key)), "неизвестное поле");
    check(positiveInteger(row.position), "position");
    return row;
  });
  rows.sort((a, b) => Number(a.position) - Number(b.position));
  check(rows.every((row, i) => row.position === i + 1), "порядок position");
  return rows;
}

export function decodeWorkout(
  input: unknown,
  nameForId: (id: number) => string,
  title?: string,
  preamble?: string
): TmdFile {
  const rows = ordered(input, ["position", "name_id", "workout_note", "note", "columns", "sets"]);
  // The workout remains a flat array. A shared note belongs to the workout,
  // so reattach it to position 1 on save even when the first exercise changes.
  for (const row of rows) {
    if (row.workout_note === undefined) continue;
    check(typeof row.workout_note === "string" && row.position === 1, "workout_note");
    preamble = row.workout_note;
  }
  const exercises = rows.map(({ name_id, note, columns = defaultColumns, sets }) => {
    check(positiveInteger(name_id), "name_id");
    const name = nameForId(name_id);
    check(typeof name === "string" && name.trim() && !/[\r\n]/.test(name), "имя упражнения");
    check(note === undefined || typeof note === "string", "note");
    check(Array.isArray(columns) && columns.every(col => typeof col === "string"), "columns");
    const table: string[][] = columns.length ? [columns.slice()] : [];
    for (const set of ordered(sets, ["position", "weight", "reps", "extra"])) {
      const { weight, reps, extra = [] } = set;
      check(Array.isArray(extra) && extra.length === Math.max(0, columns.length - 2), "extra");
      check(columns.length > 0 && (columns.length > 1 || reps === null), "число столбцов");
      table.push([weight, reps, ...extra].slice(0, columns.length).map(decodeCell));
    }
    return { name, note, table };
  });
  return { title, preamble, exercises };
}
