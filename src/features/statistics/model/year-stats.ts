import {
  estimateOneRepMax,
  getRepeatsLike,
  getWeightLike,
  sumSetsTonnage,
} from "@/shared/lib/active-training-units";
import {
  computeActivityHeatmap,
  computeBestByExercise,
  computeDayOfWeekDistribution,
  computeOverviewStats,
  computeTopPrograms,
  isBetterRecord,
  type HeatmapDay,
  type PersonalRecord,
  type TrainingHistoryItem,
} from "@/shared/ui/user-profile/lib/stats";

const DAY_MS = 24 * 60 * 60 * 1000;
const MONTH_LABELS = [
  "Янв",
  "Фев",
  "Мар",
  "Апр",
  "Май",
  "Июн",
  "Июл",
  "Авг",
  "Сен",
  "Окт",
  "Ноя",
  "Дек",
] as const;
const DAY_LABELS_ORDERED = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"] as const;
const TOP_LIST_LIMIT = 10;

export type YearMonthBucket = {
  month: number;
  label: string;
  count: number;
};

export type YearWeekBucket = {
  weekStart: string;
  label: string;
  count: number;
};

export type YearDayOfWeekBucket = {
  day: string;
  count: number;
};

export type YearNamedCount = {
  name: string;
  count: number;
};

export type YearExerciseTotals = {
  name: string;
  completions: number;
  sets: number;
  doneSets: number;
  tonnage: number;
};

export type YearTrainingRef = {
  id: string;
  name: string;
  dateStart: string;
};

export type YearStreak = {
  days: number;
  from: string | null;
  to: string | null;
};

export type YearGap = {
  days: number;
  from: string | null;
  to: string | null;
};

export type YearHeaviestSet = {
  exerciseName: string;
  weight: number;
  reps: number;
  dateStart: string;
  trainingId: string;
  trainingName: string;
};

export type YearTonnagePeak = {
  name: string;
  tonnage: number;
  dateStart: string;
  trainingId: string;
  trainingName: string;
};

export type YearProgressPoint = {
  dateStart: string;
  dateTs: number;
  weight: number;
  reps: number;
  estimatedOneRepMax: number;
  tonnage: number;
};

export type YearExerciseProgress = {
  exerciseName: string;
  first: YearProgressPoint;
  last: YearProgressPoint;
  deltaWeight: number;
  deltaOneRepMax: number;
  deltaTonnage: number;
};

export type YearNewRecord = PersonalRecord & {
  previous: PersonalRecord | null;
  isWeightRepsRecord: boolean;
  isOneRepMaxRecord: boolean;
};

export type YearKeyMetrics = {
  trainingsCount: number;
  uniqueDays: number;
  perWeek: number;
  perMonth: number;
  uniquePrograms: number;
  uniqueExercises: number;
  totalExercises: number;
  totalSets: number;
  doneSets: number;
  donePercent: number;
  avgExercises: number;
  avgSets: number;
  totalTonnage: number;
  totalReps: number;
  avgTonnage: number;
};

export type YearMetricDelta = {
  [K in keyof YearKeyMetrics]: number;
};

export type YearComparison = {
  year: number;
  metrics: YearKeyMetrics;
  delta: YearMetricDelta;
};

export type YearStats = {
  year: number;
  hasData: boolean;
  spanDays: number;
  metrics: YearKeyMetrics;
  longestStreak: YearStreak;
  longestGap: YearGap;
  firstTraining: YearTrainingRef | null;
  lastTraining: YearTrainingRef | null;
  mostActiveMonth: YearMonthBucket | null;
  mostActiveWeek: YearWeekBucket | null;
  mostActiveDayOfWeek: YearDayOfWeekBucket | null;
  trainingsByMonth: YearMonthBucket[];
  trainingsByWeek: YearWeekBucket[];
  dayOfWeek: YearDayOfWeekBucket[];
  activityCalendar: HeatmapDay[];
  activityHeatmap: HeatmapDay[][];
  topPrograms: YearNamedCount[];
  topExercisesByCompletions: YearExerciseTotals[];
  topExercisesBySets: YearExerciseTotals[];
  topExercisesByTonnage: YearExerciseTotals[];
  muscleGroups: YearNamedCount[];
  mostLoadedMuscle: YearNamedCount | null;
  leastLoadedMuscle: YearNamedCount | null;
  personalRecords: PersonalRecord[];
  newRecords: YearNewRecord[];
  heaviestSet: YearHeaviestSet | null;
  trainingWithMaxTonnage: YearTonnagePeak | null;
  exerciseWithMaxTonnage: YearTonnagePeak | null;
  exerciseProgress: YearExerciseProgress[];
  previousYear: YearComparison | null;
};

function toDate(value: string): Date | null {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function toLocalDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function startOfDayTs(date: Date): number {
  return startOfDay(date).getTime();
}

function addDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

function mondayOf(date: Date): Date {
  const monday = startOfDay(date);
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  return monday;
}

function formatWeekLabel(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  const date = new Date(y!, m! - 1, d!);
  return date.toLocaleDateString("ru-RU", { day: "2-digit", month: "2-digit" });
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function daysInYear(year: number): number {
  return isLeapYear(year) ? 366 : 365;
}

function trainingName(training: TrainingHistoryItem): string {
  return training.name?.trim() || "Без названия";
}

function toTrainingRef(training: TrainingHistoryItem): YearTrainingRef {
  return {
    id: training.id,
    name: trainingName(training),
    dateStart: training.dateStart,
  };
}

function doneSetsOf(
  exercise: TrainingHistoryItem["exercises"][number],
): TrainingHistoryItem["exercises"][number]["sets"] {
  return exercise.sets.filter((set) => set.done);
}

/** Local calendar year of `dateStart`, or `null` when the value is not a date. */
export function getLocalCalendarYear(dateStart: string): number | null {
  const date = toDate(dateStart);
  return date ? date.getFullYear() : null;
}

export function filterHistoryByCalendarYear(
  history: TrainingHistoryItem[],
  year: number,
): TrainingHistoryItem[] {
  return history.filter(
    (item) => getLocalCalendarYear(item.dateStart) === year,
  );
}

export function listCalendarYearsFromHistory(
  history: TrainingHistoryItem[],
): number[] {
  const years = new Set<number>();
  for (const item of history) {
    const year = getLocalCalendarYear(item.dateStart);
    if (year != null) years.add(year);
  }
  return [...years].sort((a, b) => b - a);
}

function historyBeforeYear(
  history: TrainingHistoryItem[],
  year: number,
): TrainingHistoryItem[] {
  return history.filter((item) => {
    const itemYear = getLocalCalendarYear(item.dateStart);
    return itemYear != null && itemYear < year;
  });
}

function getYearSpanDays(year: number, now: Date): number {
  const today = startOfDay(now);
  if (year > today.getFullYear()) return 1;
  if (year < today.getFullYear()) return daysInYear(year);

  const start = new Date(year, 0, 1);
  return Math.max(
    1,
    Math.round((today.getTime() - start.getTime()) / DAY_MS) + 1,
  );
}

function getYearSpanMonths(year: number, now: Date): number {
  const today = startOfDay(now);
  if (year > today.getFullYear()) return 1;
  if (year < today.getFullYear()) return 12;
  return today.getMonth() + 1;
}

function datedTrainings(
  history: TrainingHistoryItem[],
): Array<{ training: TrainingHistoryItem; date: Date }> {
  return history
    .map((training) => {
      const date = toDate(training.dateStart);
      return date ? { training, date } : null;
    })
    .filter(
      (item): item is { training: TrainingHistoryItem; date: Date } =>
        item !== null,
    )
    .sort((a, b) => a.date.getTime() - b.date.getTime());
}

function uniqueDayKeys(history: TrainingHistoryItem[]): string[] {
  const keys = new Set<string>();
  for (const training of history) {
    const date = toDate(training.dateStart);
    if (!date) continue;
    keys.add(toLocalDateKey(date));
  }
  return [...keys].sort();
}

function parseLocalDateKey(key: string): Date {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y!, m! - 1, d!);
}

function computeLongestStreak(dayKeys: string[]): YearStreak {
  if (dayKeys.length === 0) {
    return { days: 0, from: null, to: null };
  }

  let bestDays = 1;
  let bestFrom = dayKeys[0]!;
  let bestTo = dayKeys[0]!;
  let runDays = 1;
  let runFrom = dayKeys[0]!;

  for (let i = 1; i < dayKeys.length; i += 1) {
    const prev = parseLocalDateKey(dayKeys[i - 1]!);
    const current = parseLocalDateKey(dayKeys[i]!);
    const diffDays = Math.round(
      (startOfDayTs(current) - startOfDayTs(prev)) / DAY_MS,
    );

    if (diffDays === 1) {
      runDays += 1;
    } else {
      runDays = 1;
      runFrom = dayKeys[i]!;
    }

    if (runDays > bestDays) {
      bestDays = runDays;
      bestFrom = runFrom;
      bestTo = dayKeys[i]!;
    }
  }

  return { days: bestDays, from: bestFrom, to: bestTo };
}

function computeLongestGap(dayKeys: string[]): YearGap {
  if (dayKeys.length < 2) {
    return { days: 0, from: null, to: null };
  }

  let bestDays = 0;
  let bestFrom: string | null = null;
  let bestTo: string | null = null;

  for (let i = 1; i < dayKeys.length; i += 1) {
    const prev = parseLocalDateKey(dayKeys[i - 1]!);
    const current = parseLocalDateKey(dayKeys[i]!);
    const restDays =
      Math.round((startOfDayTs(current) - startOfDayTs(prev)) / DAY_MS) - 1;
    if (restDays > bestDays) {
      bestDays = restDays;
      bestFrom = dayKeys[i - 1]!;
      bestTo = dayKeys[i]!;
    }
  }

  return { days: bestDays, from: bestFrom, to: bestTo };
}

function computeTrainingsByMonth(
  history: TrainingHistoryItem[],
): YearMonthBucket[] {
  const counts = Array.from({ length: 12 }, () => 0);
  for (const training of history) {
    const date = toDate(training.dateStart);
    if (!date) continue;
    counts[date.getMonth()]! += 1;
  }
  return counts.map((count, index) => ({
    month: index + 1,
    label: MONTH_LABELS[index]!,
    count,
  }));
}

function computeTrainingsByWeek(
  history: TrainingHistoryItem[],
  year: number,
): YearWeekBucket[] {
  const counts = new Map<string, number>();
  const yearStartMonday = mondayOf(new Date(year, 0, 1));
  const yearEndMonday = mondayOf(new Date(year, 11, 31));

  for (
    let cursor = new Date(yearStartMonday);
    cursor.getTime() <= yearEndMonday.getTime();
    cursor = addDays(cursor, 7)
  ) {
    counts.set(toLocalDateKey(cursor), 0);
  }

  for (const training of history) {
    const date = toDate(training.dateStart);
    if (!date) continue;
    const key = toLocalDateKey(mondayOf(date));
    if (!counts.has(key)) counts.set(key, 0);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }

  return [...counts.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([weekStart, count]) => ({
      weekStart,
      label: formatWeekLabel(weekStart),
      count,
    }));
}

function pickMostActive<T extends { count: number }>(items: T[]): T | null {
  let best: T | null = null;
  for (const item of items) {
    if (item.count <= 0) continue;
    if (!best || item.count > best.count) best = item;
  }
  return best;
}

function computeYearActivityCalendar(
  history: TrainingHistoryItem[],
  year: number,
  now: Date,
): HeatmapDay[] {
  const counts = new Map<string, number>();
  for (const training of history) {
    const date = toDate(training.dateStart);
    if (!date) continue;
    const key = toLocalDateKey(date);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }

  const todayTs = startOfDayTs(now);
  const days: HeatmapDay[] = [];
  const cursor = new Date(year, 0, 1);
  while (cursor.getFullYear() === year) {
    const date = new Date(cursor);
    const key = toLocalDateKey(date);
    days.push({
      key,
      date,
      count: counts.get(key) ?? 0,
      isFuture: startOfDayTs(date) > todayTs,
    });
    cursor.setDate(cursor.getDate() + 1);
  }
  return days;
}

function heatmapWeeksForYear(year: number): number {
  const firstMonday = mondayOf(new Date(year, 0, 1));
  const lastMonday = mondayOf(new Date(year, 11, 31));
  return (
    Math.round((lastMonday.getTime() - firstMonday.getTime()) / (7 * DAY_MS)) +
    1
  );
}

function computeMuscleGroups(history: TrainingHistoryItem[]): YearNamedCount[] {
  const map = new Map<string, number>();
  for (const training of history) {
    for (const exercise of training.exercises) {
      for (const muscle of exercise.muscleGroups) {
        const name = muscle.trim();
        if (!name) continue;
        map.set(name, (map.get(name) ?? 0) + 1);
      }
    }
  }

  return [...map.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "ru"));
}

function pickLeastLoaded(groups: YearNamedCount[]): YearNamedCount | null {
  if (groups.length === 0) return null;
  return groups.reduce((least, item) => {
    if (item.count < least.count) return item;
    if (
      item.count === least.count &&
      item.name.localeCompare(least.name, "ru") < 0
    ) {
      return item;
    }
    return least;
  });
}

function computeExerciseTotals(
  history: TrainingHistoryItem[],
): YearExerciseTotals[] {
  const map = new Map<string, YearExerciseTotals>();

  for (const training of history) {
    for (const exercise of training.exercises) {
      const name = exercise.name.trim() || "Без названия";
      const current = map.get(name) ?? {
        name,
        completions: 0,
        sets: 0,
        doneSets: 0,
        tonnage: 0,
      };
      const done = doneSetsOf(exercise);
      current.completions += 1;
      current.sets += exercise.sets.length;
      current.doneSets += done.length;
      current.tonnage += sumSetsTonnage(done);
      map.set(name, current);
    }
  }

  return [...map.values()].map((item) => ({
    ...item,
    tonnage: Math.round(item.tonnage),
  }));
}

function sortExerciseTotals(
  items: YearExerciseTotals[],
  key: "completions" | "sets" | "tonnage",
): YearExerciseTotals[] {
  return [...items]
    .sort(
      (a, b) =>
        b[key] - a[key] ||
        b.completions - a.completions ||
        a.name.localeCompare(b.name, "ru"),
    )
    .slice(0, TOP_LIST_LIMIT);
}

function computeHeaviestSet(
  history: TrainingHistoryItem[],
): YearHeaviestSet | null {
  let best: YearHeaviestSet | null = null;

  for (const training of history) {
    if (!toDate(training.dateStart)) continue;
    for (const exercise of training.exercises) {
      for (const set of exercise.sets) {
        if (!set.done) continue;
        const weight = getWeightLike(set);
        const reps = getRepeatsLike(set);
        if (weight <= 0) continue;
        if (
          !best ||
          weight > best.weight ||
          (weight === best.weight && reps > best.reps)
        ) {
          best = {
            exerciseName: exercise.name,
            weight,
            reps,
            dateStart: training.dateStart,
            trainingId: training.id,
            trainingName: trainingName(training),
          };
        }
      }
    }
  }

  return best;
}

function computeTonnagePeaks(history: TrainingHistoryItem[]): {
  trainingWithMaxTonnage: YearTonnagePeak | null;
  exerciseWithMaxTonnage: YearTonnagePeak | null;
} {
  let trainingPeak: YearTonnagePeak | null = null;
  let exercisePeak: YearTonnagePeak | null = null;

  for (const training of history) {
    if (!toDate(training.dateStart)) continue;
    let trainingTonnage = 0;

    for (const exercise of training.exercises) {
      const rawTonnage = sumSetsTonnage(doneSetsOf(exercise));
      const tonnage = Math.round(rawTonnage);
      trainingTonnage += rawTonnage;
      if (!exercisePeak || tonnage > exercisePeak.tonnage) {
        exercisePeak = {
          name: exercise.name,
          tonnage,
          dateStart: training.dateStart,
          trainingId: training.id,
          trainingName: trainingName(training),
        };
      }
    }

    trainingTonnage = Math.round(trainingTonnage);
    if (!trainingPeak || trainingTonnage > trainingPeak.tonnage) {
      trainingPeak = {
        name: trainingName(training),
        tonnage: trainingTonnage,
        dateStart: training.dateStart,
        trainingId: training.id,
        trainingName: trainingName(training),
      };
    }
  }

  if (exercisePeak && exercisePeak.tonnage <= 0) exercisePeak = null;
  if (trainingPeak && trainingPeak.tonnage <= 0) trainingPeak = null;

  return {
    trainingWithMaxTonnage: trainingPeak,
    exerciseWithMaxTonnage: exercisePeak,
  };
}

function sessionPoint(
  training: TrainingHistoryItem,
  exercise: TrainingHistoryItem["exercises"][number],
  date: Date,
): YearProgressPoint {
  let bestWeight = 0;
  let bestReps = 0;
  let bestOneRepMax = 0;

  for (const set of exercise.sets) {
    if (!set.done && set.units.every((unit) => unit.value === 0)) continue;
    const weight = getWeightLike(set);
    const reps = getRepeatsLike(set);
    const oneRepMax = estimateOneRepMax(weight, reps);
    if (weight > bestWeight || (weight === bestWeight && reps > bestReps)) {
      bestWeight = weight;
      bestReps = reps;
    }
    if (oneRepMax > bestOneRepMax) bestOneRepMax = oneRepMax;
  }

  return {
    dateStart: training.dateStart,
    dateTs: date.getTime(),
    weight: bestWeight,
    reps: bestReps,
    estimatedOneRepMax: bestOneRepMax,
    tonnage: Math.round(sumSetsTonnage(doneSetsOf(exercise))),
  };
}

function computeExerciseProgress(
  history: TrainingHistoryItem[],
): YearExerciseProgress[] {
  const sessions = new Map<string, YearProgressPoint[]>();

  for (const { training, date } of datedTrainings(history)) {
    for (const exercise of training.exercises) {
      const name = exercise.name.trim() || "Без названия";
      const points = sessions.get(name) ?? [];
      points.push(sessionPoint(training, exercise, date));
      sessions.set(name, points);
    }
  }

  const progress: YearExerciseProgress[] = [];
  for (const [exerciseName, points] of sessions) {
    if (points.length < 2) continue;
    const first = points[0]!;
    const last = points[points.length - 1]!;
    progress.push({
      exerciseName,
      first,
      last,
      deltaWeight: round1(last.weight - first.weight),
      deltaOneRepMax: round1(
        last.estimatedOneRepMax - first.estimatedOneRepMax,
      ),
      deltaTonnage: last.tonnage - first.tonnage,
    });
  }

  return progress.sort(
    (a, b) =>
      b.deltaOneRepMax - a.deltaOneRepMax ||
      b.deltaWeight - a.deltaWeight ||
      a.exerciseName.localeCompare(b.exerciseName, "ru"),
  );
}

function computeNewRecords(
  yearHistory: TrainingHistoryItem[],
  priorHistory: TrainingHistoryItem[],
): YearNewRecord[] {
  const yearBest = computeBestByExercise(yearHistory);
  const priorBest = computeBestByExercise(priorHistory);
  const records: YearNewRecord[] = [];

  for (const record of yearBest.values()) {
    const previous = priorBest.get(record.exerciseName) ?? null;
    const isWeightRepsRecord = !previous || isBetterRecord(record, previous);
    const isOneRepMaxRecord =
      !previous || record.estimatedOneRepMax > previous.estimatedOneRepMax;
    if (!isWeightRepsRecord && !isOneRepMaxRecord) continue;
    records.push({
      ...record,
      previous,
      isWeightRepsRecord,
      isOneRepMaxRecord,
    });
  }

  return records.sort(
    (a, b) =>
      b.weight - a.weight || a.exerciseName.localeCompare(b.exerciseName, "ru"),
  );
}

function computeKeyMetrics(
  history: TrainingHistoryItem[],
  year: number,
  now: Date,
): YearKeyMetrics {
  const spanDays = getYearSpanDays(year, now);
  const spanMonths = getYearSpanMonths(year, now);
  const overview = computeOverviewStats(history, { spanDays });

  let totalReps = 0;
  const programs = new Set<string>();
  const exercises = new Set<string>();

  for (const training of history) {
    programs.add(trainingName(training));
    for (const exercise of training.exercises) {
      exercises.add(exercise.name.trim() || "Без названия");
      for (const set of exercise.sets) {
        if (!set.done) continue;
        totalReps += getRepeatsLike(set);
      }
    }
  }

  const trainingsCount = overview.trainingsCount;
  const totalTonnage = overview.totalTonnage;

  return {
    trainingsCount,
    uniqueDays: overview.uniqueDays,
    perWeek: trainingsCount > 0 ? round2(trainingsCount / (spanDays / 7)) : 0,
    perMonth: trainingsCount > 0 ? round2(trainingsCount / spanMonths) : 0,
    uniquePrograms: programs.size,
    uniqueExercises: exercises.size,
    totalExercises: history.reduce(
      (sum, training) => sum + training.exercises.length,
      0,
    ),
    totalSets: history.reduce(
      (sum, training) =>
        sum +
        training.exercises.reduce(
          (exerciseSum, exercise) => exerciseSum + exercise.sets.length,
          0,
        ),
      0,
    ),
    doneSets: history.reduce(
      (sum, training) =>
        sum +
        training.exercises.reduce(
          (exerciseSum, exercise) => exerciseSum + doneSetsOf(exercise).length,
          0,
        ),
      0,
    ),
    donePercent: overview.donePercent,
    avgExercises: overview.avgExercises,
    avgSets: overview.avgSets,
    totalTonnage,
    totalReps,
    avgTonnage:
      trainingsCount > 0 ? Math.round(totalTonnage / trainingsCount) : 0,
  };
}

function diffMetrics(
  current: YearKeyMetrics,
  previous: YearKeyMetrics,
): YearMetricDelta {
  return {
    trainingsCount: current.trainingsCount - previous.trainingsCount,
    uniqueDays: current.uniqueDays - previous.uniqueDays,
    perWeek: round2(current.perWeek - previous.perWeek),
    perMonth: round2(current.perMonth - previous.perMonth),
    uniquePrograms: current.uniquePrograms - previous.uniquePrograms,
    uniqueExercises: current.uniqueExercises - previous.uniqueExercises,
    totalExercises: current.totalExercises - previous.totalExercises,
    totalSets: current.totalSets - previous.totalSets,
    doneSets: current.doneSets - previous.doneSets,
    donePercent: current.donePercent - previous.donePercent,
    avgExercises: round1(current.avgExercises - previous.avgExercises),
    avgSets: round1(current.avgSets - previous.avgSets),
    totalTonnage: current.totalTonnage - previous.totalTonnage,
    totalReps: current.totalReps - previous.totalReps,
    avgTonnage: current.avgTonnage - previous.avgTonnage,
  };
}

function emptyKeyMetrics(): YearKeyMetrics {
  return {
    trainingsCount: 0,
    uniqueDays: 0,
    perWeek: 0,
    perMonth: 0,
    uniquePrograms: 0,
    uniqueExercises: 0,
    totalExercises: 0,
    totalSets: 0,
    doneSets: 0,
    donePercent: 0,
    avgExercises: 0,
    avgSets: 0,
    totalTonnage: 0,
    totalReps: 0,
    avgTonnage: 0,
  };
}

/**
 * Calendar-year totals from training-history records.
 * `history` may contain several years; the selected `year` is applied by the
 * local date of `dateStart`. Previous-year comparison is included when that
 * year has at least one training.
 */
export function computeYearStats(
  history: TrainingHistoryItem[],
  year: number,
  now: Date = new Date(),
): YearStats {
  const yearHistory = filterHistoryByCalendarYear(history, year);
  const previousHistory = filterHistoryByCalendarYear(history, year - 1);
  const priorHistory = historyBeforeYear(history, year);
  const dated = datedTrainings(yearHistory);
  const dayKeys = uniqueDayKeys(yearHistory);
  const metrics =
    yearHistory.length > 0
      ? computeKeyMetrics(yearHistory, year, now)
      : emptyKeyMetrics();
  const months = computeTrainingsByMonth(yearHistory);
  const weeks = computeTrainingsByWeek(yearHistory, year);
  const dayOfWeek = computeDayOfWeekDistribution(yearHistory).map((item) => ({
    day: item.day,
    count: item.count,
  }));
  const activityCalendar = computeYearActivityCalendar(yearHistory, year, now);
  const muscleGroups = computeMuscleGroups(yearHistory);
  const exerciseTotals = computeExerciseTotals(yearHistory);
  const personalRecords = [...computeBestByExercise(yearHistory).values()].sort(
    (a, b) =>
      b.weight - a.weight || a.exerciseName.localeCompare(b.exerciseName, "ru"),
  );
  const peaks = computeTonnagePeaks(yearHistory);
  const previousMetrics =
    previousHistory.length > 0
      ? computeKeyMetrics(previousHistory, year - 1, now)
      : null;

  return {
    year,
    hasData: yearHistory.length > 0,
    spanDays: getYearSpanDays(year, now),
    metrics,
    longestStreak: computeLongestStreak(dayKeys),
    longestGap: computeLongestGap(dayKeys),
    firstTraining: dated[0] ? toTrainingRef(dated[0].training) : null,
    lastTraining: dated.length
      ? toTrainingRef(dated[dated.length - 1]!.training)
      : null,
    mostActiveMonth: pickMostActive(months),
    mostActiveWeek: pickMostActive(weeks),
    mostActiveDayOfWeek: pickMostActive(dayOfWeek),
    trainingsByMonth: months,
    trainingsByWeek: weeks,
    dayOfWeek:
      dayOfWeek.length > 0
        ? dayOfWeek
        : DAY_LABELS_ORDERED.map((day) => ({ day, count: 0 })),
    activityCalendar,
    activityHeatmap: computeActivityHeatmap(
      yearHistory,
      heatmapWeeksForYear(year),
      new Date(year, 11, 31),
    ).map((column) =>
      column.map((day) => ({
        ...day,
        isFuture: startOfDayTs(day.date) > startOfDayTs(now),
      })),
    ),
    topPrograms: computeTopPrograms(
      yearHistory,
      Math.max(yearHistory.length, 1),
    ),
    topExercisesByCompletions: sortExerciseTotals(
      exerciseTotals,
      "completions",
    ),
    topExercisesBySets: sortExerciseTotals(exerciseTotals, "sets"),
    topExercisesByTonnage: sortExerciseTotals(exerciseTotals, "tonnage"),
    muscleGroups,
    mostLoadedMuscle: muscleGroups[0] ?? null,
    leastLoadedMuscle: pickLeastLoaded(muscleGroups),
    personalRecords,
    newRecords: computeNewRecords(yearHistory, priorHistory),
    heaviestSet: computeHeaviestSet(yearHistory),
    trainingWithMaxTonnage: peaks.trainingWithMaxTonnage,
    exerciseWithMaxTonnage: peaks.exerciseWithMaxTonnage,
    exerciseProgress: computeExerciseProgress(yearHistory),
    previousYear: previousMetrics
      ? {
          year: year - 1,
          metrics: previousMetrics,
          delta: diffMetrics(metrics, previousMetrics),
        }
      : null,
  };
}

export type { HeatmapDay, PersonalRecord, TrainingHistoryItem };
