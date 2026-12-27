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

import { useFetchAllTrainingHistory } from "@/entities/training-history/use-training-history-fetch-all";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/shared/ui/kit/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/ui/kit/select";
import { ActivityCharts } from "@/shared/ui/user-profile/activity-charts";
import { ActivityHeatmap } from "@/shared/ui/user-profile/activity-heatmap";
import { formatShortDate } from "@/shared/ui/user-profile/lib/stats";
import { MuscleGroups } from "@/shared/ui/user-profile/muscle-groups";
import { PersonalRecords } from "@/shared/ui/user-profile/personal-records";
import { TopPrograms } from "@/shared/ui/user-profile/top-programs";

import {
  computeYearStats,
  listCalendarYearsFromHistory,
  type YearExerciseProgress,
  type YearExerciseTotals,
  type YearKeyMetrics,
  type YearMetricDelta,
  type YearNewRecord,
  type YearStats,
} from "../model/year-stats";

const DEFAULT_YEAR = 2026;

const KEY_METRIC_ROWS: Array<{
  key: keyof YearKeyMetrics;
  label: string;
  suffix?: string;
}> = [
  { key: "trainingsCount", label: "Тренировки" },
  { key: "uniqueDays", label: "Дни с тренировкой" },
  { key: "perWeek", label: "В неделю" },
  { key: "perMonth", label: "В месяц" },
  { key: "uniquePrograms", label: "Программы" },
  { key: "uniqueExercises", label: "Упражнения" },
  { key: "totalExercises", label: "Всего упражнений" },
  { key: "totalSets", label: "Подходы" },
  { key: "doneSets", label: "Выполненные подходы" },
  { key: "donePercent", label: "Выполнение", suffix: "%" },
  { key: "avgExercises", label: "Упражнений за тренировку" },
  { key: "avgSets", label: "Подходов за тренировку" },
  { key: "totalTonnage", label: "Тоннаж", suffix: " кг" },
  { key: "totalReps", label: "Повторения" },
  { key: "avgTonnage", label: "Тоннаж за тренировку", suffix: " кг" },
];

function formatNumber(value: number): string {
  return value.toLocaleString("ru-RU");
}

function formatMetric(value: number, suffix = ""): string {
  return `${formatNumber(value)}${suffix}`;
}

function formatDelta(value: number, suffix = ""): string {
  const sign = value > 0 ? "+" : "";
  return `${sign}${formatNumber(value)}${suffix}`;
}

function formatLocalDateKey(key: string | null): string {
  if (!key) return "—";
  const [year, month, day] = key.split("-").map(Number);
  if (!year || !month || !day) return key;
  return new Date(year, month - 1, day).toLocaleDateString("ru-RU", {
    day: "numeric",
    month: "long",
  });
}

function yearsForSelect(historyYears: number[]): number[] {
  const years = new Set(historyYears);
  years.add(DEFAULT_YEAR);
  return [...years].sort((a, b) => b - a);
}

function MetricCard({
  label,
  value,
  hint,
}: {
  label: string;
  value: string;
  hint?: string;
}) {
  return (
    <Card className="w-full gap-2 py-3">
      <CardHeader className="px-4 pb-1">
        <CardDescription className="text-xs">{label}</CardDescription>
        <CardTitle className="text-xl break-words">{value}</CardTitle>
      </CardHeader>
      {hint ? (
        <CardContent className="px-4 text-xs text-muted-foreground">
          {hint}
        </CardContent>
      ) : null}
    </Card>
  );
}

function ExerciseTotalsList({
  title,
  items,
  valueOf,
}: {
  title: string;
  items: YearExerciseTotals[];
  valueOf: (item: YearExerciseTotals) => string;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent>
        {items.length === 0 ? (
          <p className="text-sm text-muted-foreground">Нет данных</p>
        ) : (
          <div className="space-y-2">
            {items.map((item, index) => (
              <div
                key={item.name}
                className="flex items-start justify-between gap-3 text-sm"
              >
                <span className="min-w-0 break-words">
                  <span className="text-muted-foreground mr-2">
                    {index + 1}.
                  </span>
                  {item.name}
                </span>
                <span className="shrink-0 font-medium">{valueOf(item)}</span>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function NewRecordsList({ records }: { records: YearNewRecord[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Новые рекорды года</CardTitle>
        <CardDescription>
          Лучший вес × повторения и расчётный 1ПМ относительно всех предыдущих
          лет
        </CardDescription>
      </CardHeader>
      <CardContent>
        {records.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Новых рекордов за этот год нет
          </p>
        ) : (
          <div className="space-y-3">
            {records.map((record) => (
              <div
                key={record.exerciseName}
                className="flex flex-col gap-1 border-b border-border pb-3 last:border-0 last:pb-0 sm:flex-row sm:items-start sm:justify-between"
              >
                <div className="min-w-0">
                  <div className="font-medium break-words">
                    {record.exerciseName}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {formatShortDate(record.date)}
                    {record.previous
                      ? ` · раньше ${record.previous.weight} кг × ${record.previous.reps}`
                      : " · первый рекорд"}
                  </div>
                </div>
                <div className="text-sm sm:text-right">
                  <div>
                    {record.weight} кг
                    {record.reps > 0 ? ` × ${record.reps}` : ""}
                  </div>
                  {record.estimatedOneRepMax > 0 ? (
                    <div className="text-xs text-muted-foreground">
                      1ПМ ≈ {record.estimatedOneRepMax} кг
                    </div>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function ProgressList({ items }: { items: YearExerciseProgress[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Прогресс упражнений</CardTitle>
        <CardDescription>
          Первая и последняя точка года: вес, расчётный 1ПМ и тоннаж
        </CardDescription>
      </CardHeader>
      <CardContent>
        {items.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Для прогресса нужно хотя бы две тренировки с упражнением
          </p>
        ) : (
          <div className="space-y-3">
            {items.map((item) => (
              <div
                key={item.exerciseName}
                className="border-b border-border pb-3 last:border-0 last:pb-0"
              >
                <div className="font-medium break-words">
                  {item.exerciseName}
                </div>
                <div className="mt-1 grid gap-1 text-xs text-muted-foreground sm:grid-cols-2">
                  <span>
                    Старт: {item.first.weight} кг × {item.first.reps}, 1ПМ ≈{" "}
                    {item.first.estimatedOneRepMax} кг, тоннаж{" "}
                    {formatNumber(item.first.tonnage)} кг
                  </span>
                  <span>
                    Финиш: {item.last.weight} кг × {item.last.reps}, 1ПМ ≈{" "}
                    {item.last.estimatedOneRepMax} кг, тоннаж{" "}
                    {formatNumber(item.last.tonnage)} кг
                  </span>
                </div>
                <div className="mt-1 text-sm">
                  Вес {formatDelta(item.deltaWeight, " кг")} · 1ПМ{" "}
                  {formatDelta(item.deltaOneRepMax, " кг")} · тоннаж{" "}
                  {formatDelta(item.deltaTonnage, " кг")}
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function ComparisonSection({
  year,
  metrics,
  previousYear,
  previousMetrics,
  delta,
}: {
  year: number;
  metrics: YearKeyMetrics;
  previousYear: number;
  previousMetrics: YearKeyMetrics;
  delta: YearMetricDelta;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Сравнение с {previousYear} годом</CardTitle>
        <CardDescription>
          Ключевые цифры {year} года и разница с предыдущим
        </CardDescription>
      </CardHeader>
      <CardContent className="overflow-x-auto">
        <table className="w-full min-w-[28rem] text-sm">
          <thead>
            <tr className="border-b border-border text-left text-muted-foreground">
              <th className="py-2 pr-3 font-medium">Показатель</th>
              <th className="py-2 pr-3 font-medium">{year}</th>
              <th className="py-2 pr-3 font-medium">{previousYear}</th>
              <th className="py-2 font-medium">Разница</th>
            </tr>
          </thead>
          <tbody>
            {KEY_METRIC_ROWS.map((row) => (
              <tr
                key={row.key}
                className="border-b border-border last:border-0"
              >
                <td className="py-2 pr-3">{row.label}</td>
                <td className="py-2 pr-3">
                  {formatMetric(metrics[row.key], row.suffix)}
                </td>
                <td className="py-2 pr-3">
                  {formatMetric(previousMetrics[row.key], row.suffix)}
                </td>
                <td className="py-2">
                  {formatDelta(delta[row.key], row.suffix)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </CardContent>
    </Card>
  );
}

function YearReviewBody({ stats }: { stats: YearStats }) {
  const { metrics } = stats;

  return (
    <div className="space-y-4 md:space-y-6">
      <div className="grid grid-cols-[repeat(auto-fit,minmax(160px,1fr))] gap-2 md:gap-3">
        <MetricCard
          label="Тренировки"
          value={formatNumber(metrics.trainingsCount)}
        />
        <MetricCard
          label="Дни с тренировкой"
          value={formatNumber(metrics.uniqueDays)}
        />
        <MetricCard
          label="В неделю"
          value={formatNumber(metrics.perWeek)}
          hint={`За ${stats.spanDays} дн. года`}
        />
        <MetricCard label="В месяц" value={formatNumber(metrics.perMonth)} />
        <MetricCard
          label="Уникальных программ"
          value={formatNumber(metrics.uniquePrograms)}
        />
        <MetricCard
          label="Уникальных упражнений"
          value={formatNumber(metrics.uniqueExercises)}
        />
        <MetricCard
          label="Всего упражнений"
          value={formatNumber(metrics.totalExercises)}
        />
        <MetricCard label="Подходы" value={formatNumber(metrics.totalSets)} />
        <MetricCard
          label="Выполненные подходы"
          value={formatNumber(metrics.doneSets)}
        />
        <MetricCard
          label="Выполнение"
          value={formatMetric(metrics.donePercent, "%")}
        />
        <MetricCard
          label="Упражнений за тренировку"
          value={formatNumber(metrics.avgExercises)}
        />
        <MetricCard
          label="Подходов за тренировку"
          value={formatNumber(metrics.avgSets)}
        />
        <MetricCard
          label="Тоннаж"
          value={formatMetric(metrics.totalTonnage, " кг")}
        />
        <MetricCard
          label="Повторения"
          value={formatNumber(metrics.totalReps)}
        />
        <MetricCard
          label="Тоннаж за тренировку"
          value={formatMetric(metrics.avgTonnage, " кг")}
        />
      </div>

      <div className="grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-2 md:gap-3">
        <MetricCard
          label="Самая длинная серия"
          value={`${stats.longestStreak.days} дн.`}
          hint={
            stats.longestStreak.from
              ? `${formatLocalDateKey(stats.longestStreak.from)} — ${formatLocalDateKey(stats.longestStreak.to)}`
              : undefined
          }
        />
        <MetricCard
          label="Самый длинный перерыв"
          value={`${stats.longestGap.days} дн.`}
          hint={
            stats.longestGap.from
              ? `После ${formatLocalDateKey(stats.longestGap.from)} до ${formatLocalDateKey(stats.longestGap.to)}`
              : undefined
          }
        />
        <MetricCard
          label="Первая тренировка"
          value={stats.firstTraining?.name ?? "—"}
          hint={
            stats.firstTraining
              ? formatShortDate(stats.firstTraining.dateStart)
              : undefined
          }
        />
        <MetricCard
          label="Последняя тренировка"
          value={stats.lastTraining?.name ?? "—"}
          hint={
            stats.lastTraining
              ? formatShortDate(stats.lastTraining.dateStart)
              : undefined
          }
        />
        <MetricCard
          label="Самый активный месяц"
          value={stats.mostActiveMonth?.label ?? "—"}
          hint={
            stats.mostActiveMonth
              ? `${stats.mostActiveMonth.count} трен.`
              : undefined
          }
        />
        <MetricCard
          label="Самая активная неделя"
          value={stats.mostActiveWeek?.label ?? "—"}
          hint={
            stats.mostActiveWeek
              ? `${stats.mostActiveWeek.count} трен.`
              : undefined
          }
        />
        <MetricCard
          label="Самый активный день недели"
          value={stats.mostActiveDayOfWeek?.day ?? "—"}
          hint={
            stats.mostActiveDayOfWeek
              ? `${stats.mostActiveDayOfWeek.count} трен.`
              : undefined
          }
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Тренировки по месяцам</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="h-64 min-w-0">
            {stats.trainingsByMonth.some((month) => month.count > 0) ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stats.trainingsByMonth}>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="var(--border)"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="label"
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
                    fill="var(--chart-2, #4299e1)"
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

      <ActivityCharts
        weeklyActivity={stats.trainingsByWeek.map((week) => ({
          week: week.label,
          count: week.count,
        }))}
        dayOfWeek={stats.dayOfWeek}
      />

      <ActivityHeatmap columns={stats.activityHeatmap} />

      <div className="grid gap-4 lg:grid-cols-2">
        <TopPrograms programs={stats.topPrograms} />
        <div className="space-y-3">
          <MuscleGroups muscles={stats.muscleGroups} />
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <MetricCard
              label="Самая нагруженная группа"
              value={stats.mostLoadedMuscle?.name ?? "—"}
              hint={
                stats.mostLoadedMuscle
                  ? `${stats.mostLoadedMuscle.count}`
                  : undefined
              }
            />
            <MetricCard
              label="Наименее нагруженная группа"
              value={stats.leastLoadedMuscle?.name ?? "—"}
              hint={
                stats.leastLoadedMuscle
                  ? `${stats.leastLoadedMuscle.count}`
                  : undefined
              }
            />
          </div>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <ExerciseTotalsList
          title="Топ упражнений по выполнениям"
          items={stats.topExercisesByCompletions}
          valueOf={(item) => `${item.completions}×`}
        />
        <ExerciseTotalsList
          title="Топ упражнений по подходам"
          items={stats.topExercisesBySets}
          valueOf={(item) => `${item.sets}`}
        />
        <ExerciseTotalsList
          title="Топ упражнений по тоннажу"
          items={stats.topExercisesByTonnage}
          valueOf={(item) => `${formatNumber(item.tonnage)} кг`}
        />
      </div>

      <PersonalRecords records={stats.personalRecords} />
      <NewRecordsList records={stats.newRecords} />

      <div className="grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-2 md:gap-3">
        <MetricCard
          label="Самый тяжёлый подход"
          value={
            stats.heaviestSet
              ? `${stats.heaviestSet.weight} кг × ${stats.heaviestSet.reps}`
              : "—"
          }
          hint={
            stats.heaviestSet
              ? `${stats.heaviestSet.exerciseName} · ${formatShortDate(stats.heaviestSet.dateStart)}`
              : undefined
          }
        />
        <MetricCard
          label="Тренировка с максимальным тоннажом"
          value={
            stats.trainingWithMaxTonnage
              ? `${formatNumber(stats.trainingWithMaxTonnage.tonnage)} кг`
              : "—"
          }
          hint={
            stats.trainingWithMaxTonnage
              ? `${stats.trainingWithMaxTonnage.trainingName} · ${formatShortDate(stats.trainingWithMaxTonnage.dateStart)}`
              : undefined
          }
        />
        <MetricCard
          label="Упражнение с максимальным тоннажом"
          value={
            stats.exerciseWithMaxTonnage
              ? `${formatNumber(stats.exerciseWithMaxTonnage.tonnage)} кг`
              : "—"
          }
          hint={
            stats.exerciseWithMaxTonnage
              ? `${stats.exerciseWithMaxTonnage.name} · ${stats.exerciseWithMaxTonnage.trainingName}`
              : undefined
          }
        />
      </div>

      <ProgressList items={stats.exerciseProgress} />

      {stats.previousYear ? (
        <ComparisonSection
          year={stats.year}
          metrics={stats.metrics}
          previousYear={stats.previousYear.year}
          previousMetrics={stats.previousYear.metrics}
          delta={stats.previousYear.delta}
        />
      ) : null}
    </div>
  );
}

export function YearReview() {
  const { history, isPending } = useFetchAllTrainingHistory();
  const [year, setYear] = useState(DEFAULT_YEAR);

  const years = useMemo(
    () => yearsForSelect(listCalendarYearsFromHistory(history)),
    [history],
  );

  const stats = useMemo(() => computeYearStats(history, year), [history, year]);

  return (
    <div className="w-full h-full p-4 md:p-6">
      <div className="mb-4 flex flex-col gap-3 md:mb-6 lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-1">
          <h1 className="text-xl font-bold text-foreground md:text-2xl">
            Итоги года
          </h1>
          <p className="text-sm text-muted-foreground">
            Сводка тренировок за календарный год.
          </p>
        </div>

        <Select
          value={String(year)}
          onValueChange={(value) => setYear(Number(value))}
        >
          <SelectTrigger size="sm" className="w-full sm:w-[160px]">
            <SelectValue placeholder="Год" />
          </SelectTrigger>
          <SelectContent>
            {years.map((option) => (
              <SelectItem key={option} value={String(option)}>
                {option}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {isPending ? (
        <div className="py-10 text-center text-muted-foreground">
          Загрузка...
        </div>
      ) : stats.hasData ? (
        <YearReviewBody stats={stats} />
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>Нет тренировок за {year} год</CardTitle>
            <CardDescription>
              За выбранный календарный год в истории нет ни одной тренировки.
            </CardDescription>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground">
            Выберите другой год, если тренировки были раньше или позже.
          </CardContent>
        </Card>
      )}
    </div>
  );
}
