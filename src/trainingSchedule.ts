export const MUSCLES = [
  ["back", "Спина"], ["chest", "Грудь"], ["legs", "Ноги"],
  ["shoulders", "Плечи"], ["arms", "Руки"], ["core", "Кор"], ["full", "Всё тело"],
] as const;
export type Muscle = typeof MUSCLES[number][0];
export type Intensity = "heavy" | "light";
export type ScheduleMode = "interval" | "weekdays";
export interface TrainingStep { muscle: Muscle; intensity: Intensity; }
export interface TrainingSchedule {
  mode: ScheduleMode;
  startDate: string;
  intervalDays: number;
  weekdays: number[];
  steps: TrainingStep[];
}

export function defaultTrainingSchedule(): TrainingSchedule {
  return {
    mode: "interval", intervalDays: 3, weekdays: [1, 3, 5], startDate: "",
    steps: [
      { muscle: "back", intensity: "heavy" },
      { muscle: "chest", intensity: "heavy" },
      { muscle: "legs", intensity: "heavy" },
      { muscle: "back", intensity: "light" },
      { muscle: "chest", intensity: "light" },
      { muscle: "legs", intensity: "light" },
    ],
  };
}

const DAY = 86_400_000;

function dayNumber(date: string): number | undefined {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return undefined;
  const time = Date.parse(date + "T00:00:00Z");
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === date ? time / DAY : undefined;
}

function dayKey(day: number) {
  return new Date(day * DAY).toISOString().slice(0, 10);
}

function weekday(day: number) {
  return ((day + 4) % 7 + 7) % 7;
}

export function localDateKey(now = new Date()): string {
  return [String(now.getFullYear()).padStart(4, "0"), String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0")].join("-");
}

export function validTrainingSchedule(value: unknown): value is TrainingSchedule {
  if (!value || typeof value !== "object") return false;
  const plan = value as Partial<TrainingSchedule>;
  if (typeof plan.startDate !== "string" || dayNumber(plan.startDate) === undefined) return false;
  if (plan.mode !== "interval" && plan.mode !== "weekdays") return false;
  if (plan.mode === "interval" &&
      (!Number.isInteger(plan.intervalDays) || plan.intervalDays! < 1 || plan.intervalDays! > 365)) return false;
  if (!Array.isArray(plan.weekdays) || plan.weekdays.some(day => !Number.isInteger(day) || day < 0 || day > 6)) return false;
  if (plan.mode === "weekdays" && !plan.weekdays.length) return false;
  if (!Array.isArray(plan.steps) || plan.steps.length < 1 || plan.steps.length > 24) return false;
  return plan.steps.every(step => step && MUSCLES.some(([key]) => key === step.muscle) &&
    (step.intensity === "heavy" || step.intensity === "light"));
}

export function trainingLabel(step: TrainingStep) {
  const name = MUSCLES.find(([key]) => key === step.muscle)?.[1];
  return name + (step.intensity === "heavy" ? " · тяжёлая" : " · лёгкая");
}

export function upcomingTraining(plan: TrainingSchedule, from = localDateKey(), limit = 3) {
  if (!validTrainingSchedule(plan) || !Number.isInteger(limit)) return [];
  const start = dayNumber(plan.startDate)!;
  const fromDay = dayNumber(from);
  if (fromDay === undefined) return [];
  const count = Math.max(0, Math.min(60, limit));
  const firstPossible = Math.max(start, fromDay);
  const lastDay = dayNumber("9999-12-31")!;
  const event = (day: number, position: number) => ({
    date: dayKey(day), step: plan.steps[position % plan.steps.length],
  });

  if (plan.mode === "interval") {
    const index = Math.ceil((firstPossible - start) / plan.intervalDays);
    const available = Math.max(0, Math.floor((lastDay - start) / plan.intervalDays) - index + 1);
    return Array.from({ length: Math.min(count, available) }, (_, n) =>
      event(start + (index + n) * plan.intervalDays, index + n));
  }

  const allowed = new Set(plan.weekdays);
  const fullWeeks = Math.floor((firstPossible - start) / 7);
  let index = fullWeeks * allowed.size;
  for (let day = start + fullWeeks * 7; day < firstPossible; day++) {
    if (allowed.has(weekday(day))) index++;
  }
  const events: Array<ReturnType<typeof event>> = [];
  for (let day = firstPossible; day <= lastDay && events.length < count; day++) {
    if (allowed.has(weekday(day))) events.push(event(day, index++));
  }
  return events;
}

interface WorkoutTitle {
  name: string;
  group: string;
  intensity: Intensity | "";
}

// Retain free-form names from older workouts. Only interpret known trailing
// components of the same " · " label used by the schedule.
export function parseWorkoutTitle(title: string | null, groups: string[]): WorkoutTitle {
  const parts = (title ?? "").split(" · ");
  const last = parts[parts.length - 1].toLowerCase().replace(/ё/g, "е");
  const intensity = last === "легкая" ? "light" : last === "тяжелая" ? "heavy" : "";
  if (intensity) parts.pop();
  const group = groups.includes(parts[parts.length - 1]) ? parts.pop()! : "";
  return { name: parts.join(" · "), group, intensity };
}

export function formatWorkoutTitle({ name, group, intensity }: WorkoutTitle) {
  const load = intensity === "light" ? "лёгкая" : intensity === "heavy" ? "тяжёлая" : "";
  const prefix = [name.trim(), group].filter(Boolean).join(" · ");
  if (!prefix) return load ? load[0].toUpperCase() + load.slice(1) : null;
  return load ? prefix + " · " + load : prefix;
}

// A scheduled "Грудь" also matches an imported "Грудь, трицепс".
// Ignore a custom prefix, copy number and the original filename's status emoji.
export function plannedWorkoutSource(
  workouts: { id: number; date: string; title: string | null }[], step: TrainingStep, date: string,
) {
  const normalize = (text: string) => text.toLowerCase().replace(/ё/g, "е").trim();
  const expected = normalize(trainingLabel(step));
  return workouts.filter(row => {
    if (!row.title || row.date > date) return false;
    const parts = normalize(row.title).split(/\s*·\s*/);
    const intensity = parts.pop();
    const group = parts.pop()?.split(",")[0].replace(/^([🤢🏠✈️]\s*)+/u, "").replace(/\s+№\d+$/, "").trim();
    return group + " · " + intensity === expected;
  }).sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id)[0];
}
