import { useState, useEffect, FC } from "react";

import {
  TrashIcon,
  CopyIcon,
  ArrowUpIcon,
  ArrowDownIcon,
  PlusIcon,
  HistoryIcon,
} from "lucide-react";

import { useExercisesFetchList } from "@/entities/exercises/use-exercises-fetch-list";
import { useUpdateActiveTraining } from "@/entities/training-active/use-active-training-change";
import {
  historyExerciseKey,
  useLatestTrainingHistoryByName,
} from "@/entities/training-history/use-latest-training-history-by-name";
import {
  getRepeatsLike,
  getWeightLike,
  unitsFromCatalogStrings,
} from "@/shared/lib/active-training-units";
import { cn } from "@/shared/lib/css";
import { normalizeRestTime } from "@/shared/lib/rest-time";
import { toast } from "@/shared/lib/toast";
import { useListKeys } from "@/shared/lib/useListKeys";
import { getMuscleGroupColor } from "@/shared/lib/utils";
import { ApiSchemas } from "@/shared/schema";
import { Badge } from "@/shared/ui/kit/badge";
import { Button } from "@/shared/ui/kit/button";
import { Card, CardContent } from "@/shared/ui/kit/card";
import { ExerciseSelectModal } from "@/shared/ui/kit/exercise-select-modal";
import { Label } from "@/shared/ui/kit/label";
import { Loader } from "@/shared/ui/kit/loader";
import { Textarea } from "@/shared/ui/kit/Textarea";
import {
  formatShortDate,
  isBetterRecord,
  type PersonalRecord,
} from "@/shared/ui/user-profile";

import Approach from "./approach";
import styles from "./training-start.module.scss";

type TrainingChangesProps = {
  data: ApiSchemas["ActiveTraining"];
  onSave: (data: ApiSchemas["ActiveTraining"]) => void | Promise<void>;
  previousBestByExercise?: Record<string, PersonalRecord>;
  /** На /start: подставить веса и повторения из прошлой тренировки. */
  showFillFromPrevious?: boolean;
  /** Локальный итог без серверного id: без правок и без запроса к API. */
  readOnly?: boolean;
};

type ActiveExercise = ApiSchemas["ActiveTraining"]["exercises"][number];

function setsWorthCopying(sets: ApiSchemas["Set"][]): ApiSchemas["Set"][] {
  const withValues = (list: ApiSchemas["Set"][]) =>
    list.filter((set) => set.units.some((unit) => unit.value !== 0));
  const done = withValues(sets.filter((set) => set.done));
  if (done.length > 0) return done;
  return withValues(sets);
}

function copySetValues(
  currentUnits: ApiSchemas["Unit"][] | undefined,
  previous: ApiSchemas["Set"],
): ApiSchemas["Set"] {
  const template = currentUnits?.length ? currentUnits : previous.units;
  return {
    done: false,
    units: template.map((unit, index) => {
      const matched = previous.units.find(
        (candidate) =>
          historyExerciseKey(candidate.name) === historyExerciseKey(unit.name),
      );
      return {
        name: unit.name,
        value: matched?.value ?? previous.units[index]?.value ?? 0,
      };
    }),
  };
}

function withPreviousValues(
  exercise: ActiveExercise,
  previousSets: ApiSchemas["Set"][],
  previousRest: number | undefined,
): ActiveExercise | null {
  const source = setsWorthCopying(previousSets);
  if (source.length === 0) return null;

  const currentUnits = exercise.sets[0]?.units;
  return {
    ...exercise,
    restTime:
      previousRest !== undefined
        ? normalizeRestTime(previousRest)
        : exercise.restTime,
    sets: source.map((set) => copySetValues(currentUnits, set)),
  };
}

function formatBestSet(record: Pick<PersonalRecord, "weight" | "reps">) {
  return record.reps > 0
    ? `${record.weight} кг × ${record.reps}`
    : `${record.weight} кг`;
}

function PreviousBestHint({
  previousBest,
  currentBest,
}: {
  previousBest: PersonalRecord;
  currentBest?: Pick<PersonalRecord, "weight" | "reps">;
}) {
  const isNewRecord =
    currentBest !== undefined && isBetterRecord(currentBest, previousBest);

  return (
    <p className="text-muted-foreground mb-2 text-xs">
      Лучший: {formatBestSet(previousBest)}
      {" · "}
      {formatShortDate(previousBest.date)}
      {isNewRecord ? " · новый рекорд" : ""}
    </p>
  );
}

function getExerciseBest(
  exercise: ApiSchemas["ActiveTraining"]["exercises"][number],
): Pick<PersonalRecord, "weight" | "reps"> | undefined {
  let best: Pick<PersonalRecord, "weight" | "reps"> | undefined;

  for (const set of exercise.sets) {
    const weight = getWeightLike(set);
    const reps = getRepeatsLike(set);
    if (weight <= 0) continue;
    if (!best || isBetterRecord({ weight, reps }, best)) {
      best = { weight, reps };
    }
  }

  return best;
}

function renderPreviousBestHint(
  exercise: ApiSchemas["ActiveTraining"]["exercises"][number],
  previousBestByExercise?: Record<string, PersonalRecord>,
) {
  const previousBest = previousBestByExercise?.[exercise.name];
  if (!previousBest) return null;

  return (
    <PreviousBestHint
      previousBest={previousBest}
      currentBest={getExerciseBest(exercise)}
    />
  );
}

export const TrainingChanges: FC<TrainingChangesProps> = ({
  data,
  onSave,
  previousBestByExercise,
  showFillFromPrevious = false,
  readOnly = false,
}) => {
  const [activeTraining, setActiveTraining] = useState<
    ApiSchemas["ActiveTraining"] | null
  >(data);

  const { isPending: isUpdating } = useUpdateActiveTraining();
  const { exercises, isPending: isExercisesLoading } = useExercisesFetchList(
    {},
  );

  const [isExerciseModalOpen, setIsExerciseModalOpen] = useState(false);
  const exerciseKeys = useListKeys(activeTraining?.exercises.length ?? 0);
  const { latestHistory, previousSetsByExerciseName, isPending: isPreviousPending } =
    useLatestTrainingHistoryByName({
      trainingName: showFillFromPrevious ? data.name : undefined,
    });

  useEffect(() => {
    setActiveTraining((prev) => {
      if (!prev) return prev;
      const nextExercises = prev.exercises.map((ex) => ({
        ...ex,
        useCustomSets: true,
      }));
      return { ...prev, exercises: nextExercises };
    });
  }, []);

  const removeExercise = (exerciseIndex: number) => {
    if (!activeTraining || activeTraining.exercises.length <= 1) return;

    exerciseKeys.remove(exerciseIndex);
    setActiveTraining((prev) => {
      if (!prev) return prev;

      return {
        ...prev,
        exercises: prev.exercises.filter((_, i) => i !== exerciseIndex),
      };
    });
  };

  const moveExercise = (index: number, direction: "up" | "down") => {
    if (!activeTraining) return;

    const newIndex = direction === "up" ? index - 1 : index + 1;
    if (newIndex >= 0 && newIndex < activeTraining.exercises.length) {
      exerciseKeys.move(index, newIndex);
      setActiveTraining((prev) => {
        if (!prev) return prev;

        const newExercises = [...prev.exercises];
        [newExercises[index], newExercises[newIndex]] = [
          newExercises[newIndex],
          newExercises[index],
        ];

        return {
          ...prev,
          exercises: newExercises,
        };
      });
    }
  };

  const duplicateExercise = (index: number) => {
    if (!activeTraining) return;

    exerciseKeys.insert(index + 1);
    setActiveTraining((prev) => {
      if (!prev) return prev;

      const exerciseToDuplicate = prev.exercises[index];
      const newExercise = {
        ...exerciseToDuplicate,
        sets: exerciseToDuplicate.sets.map((set) => ({
          ...set,
        })),
      };

      return {
        ...prev,
        exercises: [
          ...prev.exercises.slice(0, index + 1),
          newExercise,
          ...prev.exercises.slice(index + 1),
        ],
      };
    });
  };

  // Функция для получения общего количества подходов
  const getTotalSets = () => {
    if (!activeTraining) return 0;
    return activeTraining.exercises.reduce(
      (total, ex) => total + ex.sets.length,
      0,
    );
  };

  const handleAddExercise = (exerciseId: string) => {
    if (!activeTraining) return;

    const selectedExercise = exercises.find((ex) => ex.id === exerciseId);
    if (!selectedExercise) return;

    const newExercise: ApiSchemas["ActiveTraining"]["exercises"][0] = {
      id: selectedExercise.id,
      name: selectedExercise.name,
      muscleGroups: selectedExercise.muscleGroups || [],
      description: selectedExercise.description || "",
      useCustomSets: true,
      sets: [
        {
          units: unitsFromCatalogStrings(selectedExercise.units),
          done: false,
        },
      ],
      restTime: normalizeRestTime(selectedExercise.restTime),
    };

    setActiveTraining((prev) => {
      if (!prev) return prev;

      return {
        ...prev,
        exercises: [...prev.exercises, newExercise],
      };
    });

    setIsExerciseModalOpen(false);
  };

  const fillFromPrevious = () => {
    if (!activeTraining) return;

    const restByExercise = new Map<string, number>();
    for (const exercise of latestHistory?.exercises ?? []) {
      const key = historyExerciseKey(exercise.name);
      if (!restByExercise.has(key)) restByExercise.set(key, exercise.restTime);
    }

    let filled = 0;
    const exercises = activeTraining.exercises.map((exercise) => {
      const key = historyExerciseKey(exercise.name);
      const previousSets = previousSetsByExerciseName[key];
      if (!previousSets) return exercise;
      const next = withPreviousValues(
        exercise,
        previousSets,
        restByExercise.get(key),
      );
      if (!next) return exercise;
      filled += 1;
      return next;
    });

    if (filled === 0) {
      toast.info("В прошлой тренировке нет значений для этих упражнений");
      return;
    }

    setActiveTraining({ ...activeTraining, exercises });
    toast.success("Значения прошлой тренировки подставлены");
  };

  const handleSave = async () => {
    if (activeTraining) {
      onSave(activeTraining);
    }
  };

  useEffect(() => {
    if (data && !activeTraining) {
      setActiveTraining({
        ...data,
        exercises: data.exercises.map((ex) => ({
          ...ex,
          useCustomSets: true,
        })),
      });
    }
  }, [data, activeTraining]);

  if (!activeTraining) {
    return (
      <div className={styles.loading}>
        <Loader size="large" />
      </div>
    );
  }

  if (!data) {
    return <div className={styles.notFound}>Тренировка не найдена</div>;
  }

  return (
    <div className={styles.container}>
      {/* Шапка */}
      <div className={styles.header}>
        <div className={styles.headerTop}>
          <h1 className={styles.title}>{"Тренировка: " + activeTraining.name}</h1>
          {showFillFromPrevious && (
            <Button
              type="button"
              variant="outline"
              onClick={fillFromPrevious}
              disabled={isPreviousPending}
              className={styles.previousButton}
            >
              <HistoryIcon className="h-4 w-4" />
              {isPreviousPending
                ? "Ищем прошлую тренировку..."
                : "Подставить с прошлой тренировки"}
            </Button>
          )}
        </div>
        <div className={styles.stats}>
          <div className={styles.statItem}>
            <span className={styles.statValue}>
              {activeTraining.exercises.length}
            </span>
            <span className={styles.statLabel}>упражнений</span>
          </div>
          <div className={styles.statItem}>
            <span className={styles.statValue}>{getTotalSets()}</span>
            <span className={styles.statLabel}>подходов</span>
          </div>
        </div>
      </div>

      {/* Упражнения */}
      <fieldset
        disabled={readOnly}
        inert={readOnly || undefined}
        className={cn(styles.exercisesList, "m-0 min-w-0 border-0 p-0")}
      >
        {activeTraining.exercises.map((exercise, exerciseIndex) => (
          <Card
            key={exerciseKeys.keys[exerciseIndex]}
            className={styles.exerciseCard}
          >
            <CardContent className={styles.exerciseContent}>
              {/* Заголовок упражнения */}
              <div className={styles.exerciseHeader}>
                <div className={styles.exerciseTitle}>
                  <div className={styles.exerciseNumber}>
                    {exerciseIndex + 1}
                  </div>
                  <div className={styles.exerciseTitleText}>
                    <h3 className={styles.exerciseName}>{exercise.name}</h3>
                    {renderPreviousBestHint(exercise, previousBestByExercise)}
                    <div className={styles.exerciseTags}>
                      {exercise.muscleGroups?.map((group, i) => (
                        <Badge
                          key={i}
                          variant="outline"
                          className={` ${styles.tag} ${getMuscleGroupColor(group)}`}
                        >
                          {group}
                        </Badge>
                      ))}
                      {exercise.sets[0]?.units?.map((unit, i) => (
                        <Badge
                          key={`unit-${exercise.id}-${i}-${unit.name}`}
                          variant="outline"
                          className={cn(
                            styles.tag,
                            "border-orange-200/90 bg-orange-50 font-medium text-orange-950",
                            "dark:border-orange-800/90 dark:bg-orange-950/45 dark:text-orange-100",
                          )}
                        >
                          {unit.name}
                        </Badge>
                      ))}
                    </div>
                  </div>
                </div>

                <div className={styles.exerciseActions}>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => moveExercise(exerciseIndex, "up")}
                    disabled={exerciseIndex === 0}
                    className={styles.actionButton}
                  >
                    <ArrowUpIcon className={styles.actionIcon} />
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => moveExercise(exerciseIndex, "down")}
                    disabled={
                      exerciseIndex === activeTraining.exercises.length - 1
                    }
                    className={styles.actionButton}
                  >
                    <ArrowDownIcon className={styles.actionIcon} />
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => duplicateExercise(exerciseIndex)}
                    className={styles.actionButton}
                  >
                    <CopyIcon className={styles.actionIcon} />
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => removeExercise(exerciseIndex)}
                    disabled={activeTraining.exercises.length <= 1}
                    className={cn(
                      styles.actionButton,
                      "text-red-500 hover:text-red-600 hover:bg-red-50",
                    )}
                  >
                    <TrashIcon className={styles.actionIcon} />
                  </Button>
                </div>
              </div>

              <Approach
                exercise={exercise}
                activeTraining={activeTraining}
                setActiveTraining={setActiveTraining}
                exerciseIndex={exerciseIndex}
              />
              <div className={styles.exerciseNotes}>
                <Label className={styles.notesLabel}>
                  Заметки к упражнению
                </Label>
                <Textarea
                  value={
                    exercise.description !== undefined
                      ? exercise.description
                      : ""
                  }
                  onChange={(e) => {
                    if (!activeTraining) return;
                    setActiveTraining((prev) => {
                      if (!prev) return prev;
                      const newExercises = [...prev.exercises];
                      newExercises[exerciseIndex] = {
                        ...newExercises[exerciseIndex],
                        description: e.target.value,
                      };
                      return {
                        ...prev,
                        exercises: newExercises,
                      };
                    });
                  }}
                  placeholder="Заметки по технике, ощущения..."
                  className={styles.notesTextarea}
                />
              </div>
            </CardContent>
          </Card>
        ))}
        {!readOnly && (
          <Button
            onClick={() => setIsExerciseModalOpen(true)}
            className={styles.addExerciseButton}
            variant="outline"
          >
            <PlusIcon className={styles.addExerciseIcon} />
            Добавить упражнение
          </Button>
        )}
      </fieldset>

      {!readOnly && (
        <div className={styles.footer}>
          <Button
            onClick={handleSave}
            size="lg"
            className={styles.saveButton}
            disabled={isUpdating}
          >
            {isUpdating ? "Сохранение..." : "Сохранить параметры"}
          </Button>
        </div>
      )}

      <ExerciseSelectModal
        exercises={exercises}
        onSelect={handleAddExercise}
        isOpen={isExerciseModalOpen}
        close={() => setIsExerciseModalOpen(false)}
        isLoading={isExercisesLoading}
      />
    </div>
  );
};
