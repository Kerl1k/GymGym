import {
  getRepeatsLike,
  getSetOneRepMax,
  getWeightLike,
  sumSetsTonnage,
} from "@/shared/lib/active-training-units";
import {
  computeBestByExercise,
  computeDayOfWeekDistribution,
  computeOverviewStats,
  computeTopPrograms,
  isBetterRecord,
  type PersonalRecord,
  type TrainingHistoryItem,
} from "@/shared/ui/user-profile";

export const YEAR_REVIEW_YEAR = 2026;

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
];

export type NamedCount = {
  name: string;
  count: number;
};

export type ExerciseVolume = {
  name: string;
  sessions: number;
  sets: number;
  tonnage: number;
};

export type HeaviestSet = {
  exerciseName: string;
  weight: number;
  reps: number;
  date: string;
};

export type PeakTonnage = {
  name: string;
  tonnage: number;
  date: string;
  trainingName: string;
};

export type ExerciseProgress = {
  exerciseName: string;
  firstWeight: number;
  lastWeight: number;
  firstOneRepMax: number;
  lastOneRepMax: number;
  deltaWeight: number;
  deltaOneRepMax: number;
  firstDate: string;
  lastDate: string;
};

export type YearComparison = {
  year: number;
  trainingsCount: number;
  uniqueDays: number;
  totalSets: number;
  totalTonnage: number;
  uniqueExercises: number;
  donePercent: number;
};

export type YearReviewStats = {
  year: number;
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
  longestStreak: number;
  longestGapDays: number;
  firstTraining: TrainingHistoryItem | null;
  lastTraining: TrainingHistoryItem | null;
  mostActiveMonth: NamedCount | null;
  mostActiveWeek: NamedCount | null;
  mostActiveDay: NamedCount | null;
  monthlyActivity: Array<{ month: string; count: number }>;
  dayOfWeek: Array<{ day: string; count: number }>;
  topPrograms: NamedCount[];
  topExercisesBySessions: ExerciseVolume[];
  topExercisesBySets: ExerciseVolume[];
  topExercisesByTonnage: ExerciseVolume[];
  muscles: NamedCount[];
  mostTrainedMuscle: NamedCount | null;
  leastTrainedMuscle: NamedCount | null;
  personalRecords: PersonalRecord[];
  newRecords: PersonalRecord[];
  heaviestSet: HeaviestSet | null;
  peakTraining: PeakTonnage | null;
  peakExercise: PeakTonnage | null;
  progress: ExerciseProgress[];
  previousYear: YearComparison | null;
};

function toDate(value: string): Date | null {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function startOfDay(date: Date): number {
  return new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
  ).getTime();
}

function toLocalDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function weekStartKey(date: Date): string {
  const d = new Date(date);
  const day = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - day);
  d.setHours(0, 0, 0, 0);
  return toLocalDateKey(d);
}

function formatWeekRange(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  const start = new Date(y!, m! - 1, d!);
  const end = new Date(start);
  end.setDate(start.getDate() + 6);
  const fmt = (value: Date) =>
    value.toLocaleDateString("ru-RU", { day: "2-digit", month: "2-digit" });
  return `${fmt(start)}–${fmt(end)}`;
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function doneSetsOf(exercise: TrainingHistoryItem["exercises"][number]) {
  return exercise.sets.filter((set) => set.done);
}

export function getTrainingYear(dateStart: string): number | null {
  const date = toDate(dateStart);
  return date ? date.getFullYear() : null;
}

export function filterHistoryByCalendarYear(
  history: TrainingHistoryItem[],
  year: number,
): TrainingHistoryItem[] {
  return history.filter((item) => getTrainingYear(item.dateStart) === year);
}

export function getYearSpanDays(year: number, now = new Date()): number {
  const start = new Date(year, 0, 1).getTime();
  const end =
    year === now.getFullYear()
      ? startOfDay(now)
      : new Date(year, 11, 31).getTime();
  return Math.max(1, Math.round((end - start) / DAY_MS) + 1);
}

export function getYearHeatmapRange(
  year: number,
  now = new Date(),
): { weeks: number; endDate: Date } {
  const endDate =
    year === now.getFullYear() ? now : new Date(year, 11, 31, 12, 0, 0, 0);
  const yearStart = new Date(year, 0, 1);
  const startMonday = new Date(yearStart);
  startMonday.setDate(yearStart.getDate() - ((yearStart.getDay() + 6) % 7));
  startMonday.setHours(0, 0, 0, 0);
  const endMonday = new Date(endDate);
  endMonday.setDate(endDate.getDate() - ((endDate.getDay() + 6) % 7));
  endMonday.setHours(0, 0, 0, 0);
  const weeks =
    Math.round((endMonday.getTime() - startMonday.getTime()) / (7 * DAY_MS)) + 1;
  return { weeks: Math.max(1, weeks), endDate };
}

function uniqueDayTimestamps(history: TrainingHistoryItem[]): number[] {
  const days = new Set<number>();
  for (const item of history) {
    const date = toDate(item.dateStart);
    if (!date) continue;
    days.add(startOfDay(date));
  }
  return [...days].sort((a, b) => a - b);
}

function computeLongestStreak(days: number[]): number {
  if (days.length === 0) return 0;
  let best = 1;
  let current = 1;
  for (let i = 1; i < days.length; i += 1) {
    if (days[i]! - days[i - 1]! === DAY_MS) {
      current += 1;
      best = Math.max(best, current);
    } else {
      current = 1;
    }
  }
  return best;
}

function computeLongestGapDays(days: number[]): number {
  if (days.length < 2) return 0;
  let best = 0;
  for (let i = 1; i < days.length; i += 1) {
    const gap = Math.round((days[i]! - days[i - 1]!) / DAY_MS) - 1;
    best = Math.max(best, gap);
  }
  return best;
}

function computeMonthlyActivity(history: TrainingHistoryItem[]) {
  const counts = Array.from({ length: 12 }, () => 0);
  for (const item of history) {
    const date = toDate(item.dateStart);
    if (!date) continue;
    counts[date.getMonth()]! += 1;
  }
  return MONTH_LABELS.map((month, index) => ({
    month,
    count: counts[index]!,
  }));
}

function pickMostActive(
  items: Array<{ name: string; count: number }>,
): NamedCount | null {
  const ranked = [...items]
    .filter((item) => item.count > 0)
    .sort((a, b) => b.count - a.count);
  return ranked[0] ?? null;
}

function computeMostActiveWeek(history: TrainingHistoryItem[]): NamedCount | null {
  const map = new Map<string, number>();
  for (const item of history) {
    const date = toDate(item.dateStart);
    if (!date) continue;
    const key = weekStartKey(date);
    map.set(key, (map.get(key) ?? 0) + 1);
  }
  const ranked = [...map.entries()].sort((a, b) => b[1] - a[1]);
  const top = ranked[0];
  if (!top) return null;
  return { name: formatWeekRange(top[0]), count: top[1] };
}

function computeMuscleCounts(history: TrainingHistoryItem[]): NamedCount[] {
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
    .sort((a, b) => b.count - a.count);
}

function computeExerciseVolumes(history: TrainingHistoryItem[]): ExerciseVolume[] {
  const map = new Map<string, ExerciseVolume>();
  for (const training of history) {
    const seen = new Set<string>();
    for (const exercise of training.exercises) {
      const name = exercise.name.trim() || "Без названия";
      const current = map.get(name) ?? {
        name,
        sessions: 0,
        sets: 0,
        tonnage: 0,
      };
      if (!seen.has(name)) {
        current.sessions += 1;
        seen.add(name);
      }
      const done = doneSetsOf(exercise);
      current.sets += done.length;
      current.tonnage += sumSetsTonnage(done);
      map.set(name, current);
    }
  }
  return [...map.values()].map((item) => ({
    ...item,
    tonnage: Math.round(item.tonnage),
  }));
}

function topBy(
  items: ExerciseVolume[],
  key: keyof Pick<ExerciseVolume, "sessions" | "sets" | "tonnage">,
  limit = 8,
): ExerciseVolume[] {
  return [...items].sort((a, b) => b[key] - a[key]).slice(0, limit);
}

function computeHeaviestSet(history: TrainingHistoryItem[]): HeaviestSet | null {
  let best: HeaviestSet | null = null;
  for (const training of history) {
    for (const exercise of training.exercises) {
      for (const set of exercise.sets) {
        if (!set.done && set.units.every((unit) => unit.value === 0)) continue;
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
            date: training.dateStart,
          };
        }
      }
    }
  }
  return best;
}

function computePeakTonnage(history: TrainingHistoryItem[]): {
  peakTraining: PeakTonnage | null;
  peakExercise: PeakTonnage | null;
} {
  let peakTraining: PeakTonnage | null = null;
  let peakExercise: PeakTonnage | null = null;

  for (const training of history) {
    let trainingTonnage = 0;
    for (const exercise of training.exercises) {
      const tonnage = Math.round(sumSetsTonnage(doneSetsOf(exercise)));
      trainingTonnage += tonnage;
      if (!peakExercise || tonnage > peakExercise.tonnage) {
        peakExercise = {
          name: exercise.name,
          tonnage,
          date: training.dateStart,
          trainingName: training.name,
        };
      }
    }
    if (!peakTraining || trainingTonnage > peakTraining.tonnage) {
      peakTraining = {
        name: training.name || "Без названия",
        tonnage: trainingTonnage,
        date: training.dateStart,
        trainingName: training.name || "Без названия",
      };
    }
  }

  return { peakTraining, peakExercise };
}

function sessionBest(exercise: TrainingHistoryItem["exercises"][number]) {
  let weight = 0;
  let oneRepMax = 0;
  for (const set of exercise.sets) {
    if (!set.done && set.units.every((unit) => unit.value === 0)) continue;
    weight = Math.max(weight, getWeightLike(set));
    oneRepMax = Math.max(oneRepMax, getSetOneRepMax(set));
  }
  return { weight, oneRepMax };
}

function computeProgress(history: TrainingHistoryItem[]): ExerciseProgress[] {
  const chronological = [...history].sort(
    (a, b) =>
      new Date(a.dateStart).getTime() - new Date(b.dateStart).getTime(),
  );
  const first = new Map<
    string,
    { weight: number; oneRepMax: number; date: string }
  >();
  const last = new Map<
    string,
    { weight: number; oneRepMax: number; date: string }
  >();

  for (const training of chronological) {
    for (const exercise of training.exercises) {
      const best = sessionBest(exercise);
      if (best.weight <= 0 && best.oneRepMax <= 0) continue;
      const snapshot = {
        weight: best.weight,
        oneRepMax: best.oneRepMax,
        date: training.dateStart,
      };
      if (!first.has(exercise.name)) first.set(exercise.name, snapshot);
      last.set(exercise.name, snapshot);
    }
  }

  const rows: ExerciseProgress[] = [];
  for (const [exerciseName, start] of first) {
    const end = last.get(exerciseName);
    if (!end || start.date === end.date) continue;
    rows.push({
      exerciseName,
      firstWeight: start.weight,
      lastWeight: end.weight,
      firstOneRepMax: start.oneRepMax,
      lastOneRepMax: end.oneRepMax,
      deltaWeight: round1(end.weight - start.weight),
      deltaOneRepMax: round1(end.oneRepMax - start.oneRepMax),
      firstDate: start.date,
      lastDate: end.date,
    });
  }

  return rows
    .sort(
      (a, b) =>
        b.deltaOneRepMax - a.deltaOneRepMax || b.deltaWeight - a.deltaWeight,
    )
    .slice(0, 8);
}

function computeNewRecords(
  yearHistory: TrainingHistoryItem[],
  previousHistory: TrainingHistoryItem[],
): PersonalRecord[] {
  const previousBest = computeBestByExercise(previousHistory);
  const yearBest = computeBestByExercise(yearHistory);
  const records: PersonalRecord[] = [];

  for (const record of yearBest.values()) {
    const baseline = previousBest.get(record.exerciseName);
    if (!baseline || isBetterRecord(record, baseline)) {
      records.push(record);
    }
  }

  return records.sort((a, b) => b.weight - a.weight);
}

function summarizeYear(
  history: TrainingHistoryItem[],
  year: number,
): YearComparison {
  const overview = computeOverviewStats(history, {
    spanDays: getYearSpanDays(year),
  });
  const exercises = new Set<string>();
  for (const training of history) {
    for (const exercise of training.exercises) {
      exercises.add(exercise.name);
    }
  }
  return {
    year,
    trainingsCount: overview.trainingsCount,
    uniqueDays: overview.uniqueDays,
    totalSets: history.reduce(
      (sum, training) =>
        sum +
        training.exercises.reduce(
          (exerciseSum, exercise) => exerciseSum + exercise.sets.length,
          0,
        ),
      0,
    ),
    totalTonnage: overview.totalTonnage,
    uniqueExercises: exercises.size,
    donePercent: overview.donePercent,
  };
}

export function computeYearReviewStats(
  history: TrainingHistoryItem[],
  year: number,
  now = new Date(),
): YearReviewStats {
  const yearHistory = filterHistoryByCalendarYear(history, year);
  const previousHistory = history.filter((item) => {
    const itemYear = getTrainingYear(item.dateStart);
    return itemYear != null && itemYear < year;
  });
  const previousYearHistory = filterHistoryByCalendarYear(history, year - 1);
  const spanDays = getYearSpanDays(year, now);
  const overview = computeOverviewStats(yearHistory, { spanDays });
  const days = uniqueDayTimestamps(yearHistory);
  const monthlyActivity = computeMonthlyActivity(yearHistory);
  const dayOfWeek = computeDayOfWeekDistribution(yearHistory);
  const muscles = computeMuscleCounts(yearHistory);
  const volumes = computeExerciseVolumes(yearHistory);
  const programs = new Set(
    yearHistory.map((item) => item.name?.trim() || "Без названия"),
  );
  const exercises = new Set<string>();
  let totalReps = 0;

  for (const training of yearHistory) {
    for (const exercise of training.exercises) {
      exercises.add(exercise.name);
      for (const set of doneSetsOf(exercise)) {
        totalReps += getRepeatsLike(set);
      }
    }
  }

  const chronological = [...yearHistory].sort(
    (a, b) =>
      new Date(a.dateStart).getTime() - new Date(b.dateStart).getTime(),
  );
  const { peakTraining, peakExercise } = computePeakTonnage(yearHistory);
  const monthsElapsed =
    year === now.getFullYear() ? now.getMonth() + 1 : 12;

  return {
    year,
    trainingsCount: overview.trainingsCount,
    uniqueDays: overview.uniqueDays,
    perWeek: overview.perWeek,
    perMonth:
      overview.trainingsCount > 0
        ? round1(overview.trainingsCount / monthsElapsed)
        : 0,
    uniquePrograms: programs.size,
    uniqueExercises: exercises.size,
    totalExercises: yearHistory.reduce(
      (sum, training) => sum + training.exercises.length,
      0,
    ),
    totalSets: yearHistory.reduce(
      (sum, training) =>
        sum +
        training.exercises.reduce(
          (exerciseSum, exercise) => exerciseSum + exercise.sets.length,
          0,
        ),
      0,
    ),
    doneSets: yearHistory.reduce(
      (sum, training) =>
        sum +
        training.exercises.reduce(
          (exerciseSum, exercise) =>
            exerciseSum + exercise.sets.filter((set) => set.done).length,
          0,
        ),
      0,
    ),
    donePercent: overview.donePercent,
    avgExercises: overview.avgExercises,
    avgSets: overview.avgSets,
    totalTonnage: overview.totalTonnage,
    totalReps: Math.round(totalReps),
    avgTonnage:
      overview.trainingsCount > 0
        ? Math.round(overview.totalTonnage / overview.trainingsCount)
        : 0,
    longestStreak: computeLongestStreak(days),
    longestGapDays: computeLongestGapDays(days),
    firstTraining: chronological[0] ?? null,
    lastTraining: chronological[chronological.length - 1] ?? null,
    mostActiveMonth: pickMostActive(
      monthlyActivity.map((item) => ({ name: item.month, count: item.count })),
    ),
    mostActiveWeek: computeMostActiveWeek(yearHistory),
    mostActiveDay: pickMostActive(
      dayOfWeek.map((item) => ({ name: item.day, count: item.count })),
    ),
    monthlyActivity,
    dayOfWeek,
    topPrograms: computeTopPrograms(yearHistory, 8),
    topExercisesBySessions: topBy(volumes, "sessions"),
    topExercisesBySets: topBy(volumes, "sets"),
    topExercisesByTonnage: topBy(volumes, "tonnage"),
    muscles,
    mostTrainedMuscle: muscles[0] ?? null,
    leastTrainedMuscle: muscles.length > 0 ? muscles[muscles.length - 1]! : null,
    personalRecords: [...computeBestByExercise(yearHistory).values()].sort(
      (a, b) => b.weight - a.weight,
    ),
    newRecords: computeNewRecords(yearHistory, previousHistory),
    heaviestSet: computeHeaviestSet(yearHistory),
    peakTraining,
    peakExercise,
    progress: computeProgress(yearHistory),
    previousYear:
      previousYearHistory.length > 0
        ? summarizeYear(previousYearHistory, year - 1)
        : null,
  };
}
