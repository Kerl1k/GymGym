import { formatShortDate } from "@/shared/ui/user-profile";

import { YEAR_REVIEW_YEAR, type YearReviewStats } from "./year-review-stats";

export type YearReviewSlide = {
  id: string;
  eyebrow: string;
  value?: string;
  title: string;
  caption?: string;
  finale?: boolean;
};

function formatNumber(value: number): string {
  return value.toLocaleString("ru-RU");
}

function pluralRu(count: number, one: string, few: string, many: string): string {
  const abs = Math.abs(count) % 100;
  const digit = abs % 10;
  if (abs > 10 && abs < 20) return many;
  if (digit === 1) return one;
  if (digit >= 2 && digit <= 4) return few;
  return many;
}

function formatSet(weight: number, reps: number): string {
  return reps > 0 ? `${weight} кг × ${reps}` : `${weight} кг`;
}

export function buildYearReviewSlides(stats: YearReviewStats): YearReviewSlide[] {
  const slides: YearReviewSlide[] = [
    {
      id: "intro",
      eyebrow: "Gym Note",
      title: `Итоги ${YEAR_REVIEW_YEAR}`,
      caption: "Короткий рассказ о годе в зале",
    },
    {
      id: "trainings",
      eyebrow: "Ты тренировался",
      value: formatNumber(stats.trainingsCount),
      title: pluralRu(
        stats.trainingsCount,
        "тренировку",
        "тренировки",
        "тренировок",
      ),
      caption: `${formatNumber(stats.uniqueDays)} ${pluralRu(
        stats.uniqueDays,
        "день",
        "дня",
        "дней",
      )} в зале · ${formatNumber(stats.perWeek)} в неделю`,
    },
  ];

  if (stats.mostActiveDay) {
    slides.push({
      id: "day",
      eyebrow: "Твой день",
      value: stats.mostActiveDay.name,
      title: "чаще всего в зале",
      caption: `${stats.mostActiveDay.count} ${pluralRu(
        stats.mostActiveDay.count,
        "тренировка",
        "тренировки",
        "тренировок",
      )}`,
    });
  }

  if (stats.mostActiveMonth) {
    slides.push({
      id: "month",
      eyebrow: "Пик формы",
      value: stats.mostActiveMonth.name,
      title: "самый активный месяц",
      caption: `${stats.mostActiveMonth.count} ${pluralRu(
        stats.mostActiveMonth.count,
        "тренировка",
        "тренировки",
        "тренировок",
      )}`,
    });
  }

  const record = stats.heaviestSet ?? stats.personalRecords[0];
  if (record) {
    slides.push({
      id: "record",
      eyebrow: "Главный рекорд",
      value: formatSet(record.weight, record.reps),
      title: record.exerciseName,
      caption:
        "date" in record && record.date
          ? formatShortDate(record.date)
          : undefined,
    });
  }

  if (stats.totalTonnage > 0) {
    slides.push({
      id: "tonnage",
      eyebrow: "Поднято за год",
      value: `${formatNumber(stats.totalTonnage)} кг`,
      title: "суммарный тоннаж",
      caption: `В среднем ${formatNumber(stats.avgTonnage)} кг за тренировку`,
    });
  }

  if (stats.mostTrainedMuscle) {
    slides.push({
      id: "muscle",
      eyebrow: "Любимая группа",
      value: stats.mostTrainedMuscle.name,
      title: "ты качал чаще всего",
      caption: `${formatNumber(stats.mostTrainedMuscle.count)} ${pluralRu(
        stats.mostTrainedMuscle.count,
        "раз",
        "раза",
        "раз",
      )}`,
    });
  }

  const breakthrough = stats.progress.find(
    (item) => item.deltaOneRepMax > 0 || item.deltaWeight > 0,
  );
  if (breakthrough) {
    slides.push({
      id: "progress",
      eyebrow: "Прорыв года",
      value: `${breakthrough.deltaWeight > 0 ? "+" : ""}${breakthrough.deltaWeight} кг`,
      title: breakthrough.exerciseName,
      caption: `1ПМ ${breakthrough.firstOneRepMax} → ${breakthrough.lastOneRepMax} кг`,
    });
  }

  if (stats.previousYear) {
    const delta =
      stats.trainingsCount - stats.previousYear.trainingsCount;
    slides.push({
      id: "compare",
      eyebrow: `Против ${stats.previousYear.year}`,
      value: `${delta > 0 ? "+" : ""}${formatNumber(delta)}`,
      title: pluralRu(
        Math.abs(delta),
        "тренировка",
        "тренировки",
        "тренировок",
      ),
      caption: `${formatNumber(stats.previousYear.trainingsCount)} было в прошлом году`,
    });
  }

  slides.push({
    id: "finale",
    eyebrow: "Это ещё не всё",
    title: "Полная сводка",
    caption: "Все цифры, графики и рекорды за год",
    finale: true,
  });

  return slides;
}
