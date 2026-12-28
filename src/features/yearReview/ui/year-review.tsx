import { useMemo, useState } from "react";

import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { useTrainingHistoryAll } from "@/entities/training-history/use-training-history-all";
import { Button } from "@/shared/ui/kit/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/shared/ui/kit/card";
import {
  computeActivityHeatmap,
  formatShortDate,
  type HeatmapDay,
  type PersonalRecord,
} from "@/shared/ui/user-profile";

import {
  YEAR_REVIEW_YEAR,
  computeYearReviewStats,
  getYearHeatmapRange,
  type ExerciseVolume,
  type NamedCount,
  type YearComparison,
  type YearReviewStats,
} from "../model/year-review-stats";
import {
  YEAR_REVIEW_STORIES_KEY,
  readLocalFlag,
  writeLocalFlag,
} from "../model/year-review-storage";

import { YearReviewStories } from "./year-review-stories";

function formatNumber(value: number): string {
  return value.toLocaleString("ru-RU");
}

function formatDelta(current: number, previous: number, suffix = ""): string {
  const delta = Math.round((current - previous) * 10) / 10;
  const sign = delta > 0 ? "+" : "";
  return `${sign}${formatNumber(delta)}${suffix}`;
}

function formatSet(record: Pick<PersonalRecord, "weight" | "reps">): string {
  return record.reps > 0
    ? `${record.weight} кг × ${record.reps}`
    : `${record.weight} кг`;
}

function heatmapLevel(count: number): number {
  if (count <= 0) return 0;
  if (count === 1) return 1;
  if (count === 2) return 2;
  return 3;
}

const HEATMAP_LEVEL_CLASS = [
  "bg-muted",
  "bg-primary/30",
  "bg-primary/60",
  "bg-primary",
] as const;

type StatCardProps = {
  label: string;
  value: string;
  hint?: string;
};

function StatCard({ label, value, hint }: StatCardProps) {
  return (
    <Card className="w-full gap-2 py-3">
      <CardHeader className="px-4 pb-1">
        <CardDescription className="text-xs">{label}</CardDescription>
        <CardTitle className="text-xl tabular-nums">{value}</CardTitle>
      </CardHeader>
      {hint ? (
        <CardContent className="px-4 text-xs text-muted-foreground">
          {hint}
        </CardContent>
      ) : null}
    </Card>
  );
}

function RankedList({
  items,
  empty,
  renderValue,
}: {
  items: Array<{ name: string }>;
  empty: string;
  renderValue: (item: { name: string }, index: number) => string;
}) {
  if (items.length === 0) {
    return <p className="text-sm text-muted-foreground">{empty}</p>;
  }

  return (
    <div className="flex flex-col gap-2">
      {items.map((item, index) => (
        <div
          key={`${item.name}-${index}`}
          className="flex items-center justify-between gap-3 rounded-lg border border-border px-3 py-2"
        >
          <div className="flex min-w-0 items-center gap-2">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold text-muted-foreground">
              {index + 1}
            </span>
            <span className="truncate font-medium">{item.name}</span>
          </div>
          <span className="shrink-0 text-sm font-semibold tabular-nums">
            {renderValue(item, index)}
          </span>
        </div>
      ))}
    </div>
  );
}

function YearHeatmap({ columns }: { columns: HeatmapDay[][] }) {
  const activeDays = columns.flat().filter((day) => day.count > 0).length;

  return (
    <Card>
      <CardHeader className="gap-1">
        <CardTitle>Календарь активности</CardTitle>
        <CardDescription>{activeDays} дн. с тренировкой</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="overflow-x-auto pb-2">
          <div className="flex gap-1">
            {columns.map((column) => (
              <div key={column[0]!.key} className="flex flex-col gap-1">
                {column.map((day) => (
                  <div
                    key={day.key}
                    title={
                      day.isFuture
                        ? undefined
                        : `${day.date.toLocaleDateString("ru-RU")}: ${day.count}`
                    }
                    className={`h-3 w-3 rounded-[2px] ${
                      day.isFuture
                        ? "bg-muted/40"
                        : HEATMAP_LEVEL_CLASS[heatmapLevel(day.count)]
                    }`}
                  />
                ))}
              </div>
            ))}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function ComparisonBlock({
  current,
  previous,
}: {
  current: YearReviewStats;
  previous: YearComparison;
}) {
  const rows = [
    {
      label: "Тренировки",
      current: current.trainingsCount,
      previous: previous.trainingsCount,
    },
    {
      label: "Дни",
      current: current.uniqueDays,
      previous: previous.uniqueDays,
    },
    {
      label: "Подходы",
      current: current.totalSets,
      previous: previous.totalSets,
    },
    {
      label: "Тоннаж, кг",
      current: current.totalTonnage,
      previous: previous.totalTonnage,
    },
    {
      label: "Упражнения",
      current: current.uniqueExercises,
      previous: previous.uniqueExercises,
    },
    {
      label: "Выполнение, %",
      current: current.donePercent,
      previous: previous.donePercent,
    },
  ];

  return (
    <Card>
      <CardHeader className="gap-1">
        <CardTitle>Сравнение с {previous.year}</CardTitle>
        <CardDescription>
          Ключевые цифры выбранного года относительно предыдущего.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(160px,1fr))] gap-2">
          {rows.map((row) => (
            <div
              key={row.label}
              className="rounded-lg border border-border px-3 py-2"
            >
              <div className="text-xs text-muted-foreground">{row.label}</div>
              <div className="text-lg font-semibold tabular-nums">
                {formatNumber(row.current)}
              </div>
              <div className="text-xs text-muted-foreground">
                {previous.year}: {formatNumber(row.previous)} ·{" "}
                {formatDelta(row.current, row.previous)}
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

function ChartCard({
  title,
  data,
  xKey,
}: {
  title: string;
  data: Array<Record<string, string | number>>;
  xKey: string;
}) {
  const hasData = data.some((item) => Number(item.count) > 0);

  return (
    <Card>
      <CardHeader className="gap-1">
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="h-64 min-w-0">
          {hasData ? (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data}>
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="var(--border)"
                  vertical={false}
                />
                <XAxis
                  dataKey={xKey}
                  tick={{ fontSize: 12 }}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  width={28}
                  tick={{ fontSize: 11 }}
                  tickLine={false}
                  axisLine={false}
                />
                <Tooltip
                  cursor={{ fill: "var(--muted)" }}
                  formatter={(value) => [`${value}`, "Тренировок"]}
                  contentStyle={{
                    background: "var(--popover)",
                    border: "1px solid var(--border)",
                    borderRadius: 8,
                  }}
                />
                <Bar
                  dataKey="count"
                  fill="var(--chart-2)"
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <div className="flex h-full items-center justify-center text-muted-foreground">
              Нет данных
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

export function YearReview() {
  const { history, isPending } = useTrainingHistoryAll();
  const [storiesOpen, setStoriesOpen] = useState(
    () => !readLocalFlag(YEAR_REVIEW_STORIES_KEY),
  );

  const stats = useMemo(
    () => computeYearReviewStats(history, YEAR_REVIEW_YEAR),
    [history],
  );

  const heatmap = useMemo(() => {
    const range = getYearHeatmapRange(YEAR_REVIEW_YEAR);
    const yearHistory = history.filter((item) => {
      const date = new Date(item.dateStart);
      return (
        !Number.isNaN(date.getTime()) &&
        date.getFullYear() === YEAR_REVIEW_YEAR
      );
    });
    return computeActivityHeatmap(yearHistory, range.weeks, range.endDate);
  }, [history]);

  const finishStories = () => {
    writeLocalFlag(YEAR_REVIEW_STORIES_KEY);
    setStoriesOpen(false);
  };

  const showStories =
    !isPending && stats.trainingsCount > 0 && storiesOpen;

  return (
    <div className="space-y-4 md:space-y-6">
      {showStories ? (
        <YearReviewStories stats={stats} onFinish={finishStories} />
      ) : null}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1">
          <h1 className="text-xl font-bold text-foreground md:text-2xl">
            Итоги {YEAR_REVIEW_YEAR}
          </h1>
          <p className="text-sm text-muted-foreground">
            Сводка тренировок за календарный год.
          </p>
        </div>
        {!isPending && stats.trainingsCount > 0 ? (
          <Button
            variant="outline"
            size="sm"
            onClick={() => setStoriesOpen(true)}
          >
            Сторис
          </Button>
        ) : null}
      </div>

      {isPending ? (
        <div className="py-10 text-center text-muted-foreground">Загрузка...</div>
      ) : stats.trainingsCount === 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>За {YEAR_REVIEW_YEAR} год тренировок нет</CardTitle>
            <CardDescription>
              Когда появятся записи в истории, здесь будет сводка за год.
            </CardDescription>
          </CardHeader>
        </Card>
      ) : (
        <>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(180px,1fr))] gap-2 md:gap-3">
            <StatCard
              label="Тренировки"
              value={formatNumber(stats.trainingsCount)}
            />
            <StatCard
              label="Дней с тренировкой"
              value={formatNumber(stats.uniqueDays)}
            />
            <StatCard
              label="В неделю"
              value={formatNumber(stats.perWeek)}
            />
            <StatCard
              label="В месяц"
              value={formatNumber(stats.perMonth)}
            />
            <StatCard
              label="Программы"
              value={formatNumber(stats.uniquePrograms)}
            />
            <StatCard
              label="Упражнения"
              value={formatNumber(stats.uniqueExercises)}
              hint={`Всего выполнений: ${formatNumber(stats.totalExercises)}`}
            />
            <StatCard
              label="Подходы"
              value={formatNumber(stats.totalSets)}
              hint={`Выполнено: ${formatNumber(stats.doneSets)} · ${stats.donePercent}%`}
            />
            <StatCard
              label="Среднее за тренировку"
              value={`${formatNumber(stats.avgExercises)} упр.`}
              hint={`${formatNumber(stats.avgSets)} подходов`}
            />
            <StatCard
              label="Тоннаж"
              value={`${formatNumber(stats.totalTonnage)} кг`}
              hint={`В среднем ${formatNumber(stats.avgTonnage)} кг`}
            />
            <StatCard
              label="Повторения"
              value={formatNumber(stats.totalReps)}
            />
            <StatCard
              label="Серия дней подряд"
              value={formatNumber(stats.longestStreak)}
            />
            <StatCard
              label="Самый длинный перерыв"
              value={`${formatNumber(stats.longestGapDays)} дн.`}
            />
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            <StatCard
              label="Первая тренировка"
              value={stats.firstTraining?.name || "—"}
              hint={
                stats.firstTraining
                  ? formatShortDate(stats.firstTraining.dateStart)
                  : undefined
              }
            />
            <StatCard
              label="Последняя тренировка"
              value={stats.lastTraining?.name || "—"}
              hint={
                stats.lastTraining
                  ? formatShortDate(stats.lastTraining.dateStart)
                  : undefined
              }
            />
            <StatCard
              label="Самый активный месяц"
              value={stats.mostActiveMonth?.name ?? "—"}
              hint={
                stats.mostActiveMonth
                  ? `${stats.mostActiveMonth.count} трен.`
                  : undefined
              }
            />
            <StatCard
              label="Самая активная неделя"
              value={stats.mostActiveWeek?.name ?? "—"}
              hint={
                stats.mostActiveWeek
                  ? `${stats.mostActiveWeek.count} трен.`
                  : undefined
              }
            />
            <StatCard
              label="Самый активный день недели"
              value={stats.mostActiveDay?.name ?? "—"}
              hint={
                stats.mostActiveDay
                  ? `${stats.mostActiveDay.count} трен.`
                  : undefined
              }
            />
            <StatCard
              label="Самый тяжёлый подход"
              value={
                stats.heaviestSet ? formatSet(stats.heaviestSet) : "—"
              }
              hint={
                stats.heaviestSet
                  ? `${stats.heaviestSet.exerciseName} · ${formatShortDate(stats.heaviestSet.date)}`
                  : undefined
              }
            />
            <StatCard
              label="Пиковый тоннаж тренировки"
              value={
                stats.peakTraining
                  ? `${formatNumber(stats.peakTraining.tonnage)} кг`
                  : "—"
              }
              hint={
                stats.peakTraining
                  ? `${stats.peakTraining.name} · ${formatShortDate(stats.peakTraining.date)}`
                  : undefined
              }
            />
            <StatCard
              label="Пиковый тоннаж упражнения"
              value={
                stats.peakExercise
                  ? `${formatNumber(stats.peakExercise.tonnage)} кг`
                  : "—"
              }
              hint={
                stats.peakExercise
                  ? `${stats.peakExercise.name} · ${formatShortDate(stats.peakExercise.date)}`
                  : undefined
              }
            />
            <StatCard
              label="Мышцы"
              value={stats.mostTrainedMuscle?.name ?? "—"}
              hint={
                stats.leastTrainedMuscle &&
                stats.leastTrainedMuscle.name !== stats.mostTrainedMuscle?.name
                  ? `Реже всего: ${stats.leastTrainedMuscle.name}`
                  : stats.mostTrainedMuscle
                    ? `${stats.mostTrainedMuscle.count} раз`
                    : undefined
              }
            />
          </div>

          {stats.previousYear ? (
            <ComparisonBlock current={stats} previous={stats.previousYear} />
          ) : null}

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <ChartCard
              title="Тренировки по месяцам"
              data={stats.monthlyActivity}
              xKey="month"
            />
            <ChartCard
              title="Дни недели"
              data={stats.dayOfWeek}
              xKey="day"
            />
          </div>

          <YearHeatmap columns={heatmap} />

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Топ программ</CardTitle>
              </CardHeader>
              <CardContent>
                <RankedList
                  items={stats.topPrograms}
                  empty="Программ пока нет"
                  renderValue={(item) =>
                    `${(item as NamedCount).count}×`
                  }
                />
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Группы мышц</CardTitle>
              </CardHeader>
              <CardContent>
                <RankedList
                  items={stats.muscles}
                  empty="Нет данных по мышцам"
                  renderValue={(item) =>
                    formatNumber((item as NamedCount).count)
                  }
                />
              </CardContent>
            </Card>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <Card>
              <CardHeader>
                <CardTitle>Топ упражнений по тренировкам</CardTitle>
                <CardDescription>В скольких тренировках встречалось</CardDescription>
              </CardHeader>
              <CardContent>
                <RankedList
                  items={stats.topExercisesBySessions}
                  empty="Нет упражнений"
                  renderValue={(item) =>
                    `${(item as ExerciseVolume).sessions}×`
                  }
                />
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>Топ упражнений по подходам</CardTitle>
              </CardHeader>
              <CardContent>
                <RankedList
                  items={stats.topExercisesBySets}
                  empty="Нет упражнений"
                  renderValue={(item) =>
                    formatNumber((item as ExerciseVolume).sets)
                  }
                />
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>Топ упражнений по тоннажу</CardTitle>
              </CardHeader>
              <CardContent>
                <RankedList
                  items={stats.topExercisesByTonnage}
                  empty="Нет упражнений"
                  renderValue={(item) =>
                    `${formatNumber((item as ExerciseVolume).tonnage)} кг`
                  }
                />
              </CardContent>
            </Card>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Личные рекорды года</CardTitle>
                <CardDescription>
                  Лучший вес и расчётный 1ПМ за выбранный год
                </CardDescription>
              </CardHeader>
              <CardContent>
                {stats.personalRecords.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    Рекорды появятся после тренировок с весом
                  </p>
                ) : (
                  <div className="flex flex-col gap-2">
                    {stats.personalRecords.map((record) => (
                      <div
                        key={record.exerciseName}
                        className="flex items-center justify-between gap-3 rounded-lg border border-border px-3 py-2"
                      >
                        <div className="min-w-0">
                          <div className="truncate font-medium">
                            {record.exerciseName}
                          </div>
                          <div className="text-xs text-muted-foreground">
                            {formatShortDate(record.date)}
                            {record.estimatedOneRepMax > 0
                              ? ` · 1ПМ ≈ ${record.estimatedOneRepMax} кг`
                              : ""}
                          </div>
                        </div>
                        <div className="shrink-0 font-semibold tabular-nums">
                          {formatSet(record)}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Новые рекорды года</CardTitle>
                <CardDescription>
                  Лучше, чем за все предыдущие годы
                </CardDescription>
              </CardHeader>
              <CardContent>
                {stats.newRecords.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    Новых рекордов относительно прошлых лет нет
                  </p>
                ) : (
                  <div className="flex flex-col gap-2">
                    {stats.newRecords.map((record) => (
                      <div
                        key={record.exerciseName}
                        className="flex items-center justify-between gap-3 rounded-lg border border-border px-3 py-2"
                      >
                        <div className="min-w-0">
                          <div className="truncate font-medium">
                            {record.exerciseName}
                          </div>
                          <div className="text-xs text-muted-foreground">
                            {formatShortDate(record.date)}
                          </div>
                        </div>
                        <div className="shrink-0 font-semibold tabular-nums">
                          {formatSet(record)}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Прогресс упражнений</CardTitle>
              <CardDescription>
                Первая и последняя точка года: вес и расчётный 1ПМ
              </CardDescription>
            </CardHeader>
            <CardContent>
              {stats.progress.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  Для прогресса нужно хотя бы два занятия с весом
                </p>
              ) : (
                <div className="flex flex-col gap-2">
                  {stats.progress.map((row) => (
                    <div
                      key={row.exerciseName}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border px-3 py-2"
                    >
                      <div className="min-w-0">
                        <div className="truncate font-medium">
                          {row.exerciseName}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {formatShortDate(row.firstDate)} →{" "}
                          {formatShortDate(row.lastDate)}
                        </div>
                      </div>
                      <div className="text-right text-sm tabular-nums">
                        <div>
                          {row.firstWeight} → {row.lastWeight} кг
                          {row.deltaWeight !== 0
                            ? ` (${row.deltaWeight > 0 ? "+" : ""}${row.deltaWeight})`
                            : ""}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          1ПМ {row.firstOneRepMax} → {row.lastOneRepMax} кг
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
