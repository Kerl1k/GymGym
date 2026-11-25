import { ApiSchemas } from "@/shared/schema";

export function formatUnitValue(value: number): string {
  if (!Number.isFinite(value)) return "0";
  const rounded = Math.round(value * 100) / 100;
  if (Object.is(rounded, -0)) return "0";
  return String(rounded);
}

/** "60 кг × 8" when the set has logged numbers, otherwise an empty string. */
export function formatSetSummary(set: ApiSchemas["Set"] | undefined): string {
  if (!set || set.units.length === 0) return "";
  if (!set.units.some((unit) => unit.value !== 0)) return "";

  const [first, second, ...rest] = set.units;
  if (!first) return "";

  if (!second) {
    return `${formatUnitValue(first.value)} ${first.name}`.trim();
  }

  const head =
    `${formatUnitValue(first.value)} ${first.name} × ${formatUnitValue(second.value)}`.trim();
  if (rest.length === 0) return head;

  const extra = rest
    .map((unit) => `${formatUnitValue(unit.value)} ${unit.name}`.trim())
    .join(" · ");
  return `${head} · ${extra}`;
}

export function describeUpcomingSet(
  exercises: ApiSchemas["ActiveTraining"]["exercises"],
): string {
  const exerciseIndex = exercises.findIndex((exercise) =>
    exercise.sets.some((set) => !set.done),
  );
  if (exerciseIndex < 0) return "";

  const exercise = exercises[exerciseIndex];
  const setIndex = exercise.sets.findIndex((set) => !set.done);
  const summary = formatSetSummary(exercise.sets[setIndex]);
  const base = `${exercise.name}, подход ${setIndex + 1}`;
  return summary ? `${base} · ${summary}` : base;
}
