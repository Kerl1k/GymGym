import { useState, useEffect, FC, useCallback, useRef, useMemo } from "react";

import { useNavigate } from "react-router-dom";

import { useExercisesFetchList } from "@/entities/exercises/use-exercises-fetch-list";
import { useUpdateActiveTraining } from "@/entities/training-active/use-active-training-change";
import { useEndActiveTraining } from "@/entities/training-active/use-active-training-end";
import {
  historyExerciseKey,
  useLatestTrainingHistoryByName,
} from "@/entities/training-history/use-latest-training-history-by-name";
import {
  cloneUnitsTemplate,
  isUntouchedSet,
  unitsFromCatalogStrings,
} from "@/shared/lib/active-training-units";
import { runInBackground } from "@/shared/lib/background";
import { normalizeRestTime } from "@/shared/lib/rest-time";
import { toast } from "@/shared/lib/toast";
import { useOpen } from "@/shared/lib/useOpen";
import { useWakeLock } from "@/shared/lib/useWakeLock";
import { ROUTES } from "@/shared/model/routes";
import { ApiSchemas } from "@/shared/schema";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/kit/card";
import { ExerciseSelectModal } from "@/shared/ui/kit/exercise-select-modal";

import { CurrentExercise } from "../components/current-exercise";
import { SetTracker } from "../components/set-tracker";
import { describeUpcomingSet } from "../model/set-summary";
import { getIndex } from "../model/utils";

import styles from "./ActiveTrainingContent.module.scss";
import {
  ActiveTrainingActions,
  ActiveTrainingHeader,
} from "./ActiveTrainingHeader";
import {
  ContinuationPrompt,
  ContinuationPromptState,
} from "./ContinuationPrompt";
import { ExercisesSidebar } from "./ExercisesSidebar";
import { RestTimer } from "./RestTimer";
import { SetTransition } from "./SetTransition";

const SYNC_DEBOUNCE_MS = 1200;

function commitOpenSet(
  training: ApiSchemas["ActiveTraining"],
  exerciseIndex: number,
): ApiSchemas["ActiveTraining"] {
  const exercise = training.exercises[exerciseIndex];
  if (!exercise) return training;

  const openIndex = exercise.sets.findIndex((set) => !set.done);
  if (openIndex === -1) return training;
  if (isUntouchedSet(exercise.sets[openIndex])) return training;

  return {
    ...training,
    exercises: training.exercises.map((item, index) =>
      index === exerciseIndex
        ? {
            ...item,
            sets: item.sets.map((set, setIndex) =>
              setIndex === openIndex ? { ...set, done: true } : set,
            ),
          }
        : item,
    ),
  };
}

function toActiveExercise(
  exercise: ApiSchemas["ExerciseType"],
  setsCount: number,
): ApiSchemas["ActiveTraining"]["exercises"][number] {
  return {
    id: exercise.id,
    name: exercise.name,
    description: exercise.description || "",
    restTime: normalizeRestTime(exercise.restTime),
    sets: Array.from({ length: setsCount }, () => ({
      units: unitsFromCatalogStrings(exercise.units),
      done: false,
    })),
    muscleGroups: exercise.muscleGroups || [],
    useCustomSets: true,
  };
}

type ActiveTrainingContentProps = {
  data: ApiSchemas["ActiveTraining"];
  onFinishStart: () => void;
  onFinishError: () => void;
};

export const ActiveTrainingContent: FC<ActiveTrainingContentProps> = ({
  data,
  onFinishStart,
  onFinishError,
}) => {
  const { end } = useEndActiveTraining();
  const { change } = useUpdateActiveTraining();
  useWakeLock();

  const navigate = useNavigate();
  const {
    close: closeExerciseModal,
    isOpen: isExerciseModalOpen,
    open: openExerciseModal,
  } = useOpen();
  const { exercises, isPending: isExercisesLoading } = useExercisesFetchList(
    {},
  );

  const [trainingData, setTrainingData] =
    useState<ApiSchemas["ActiveTraining"]>(data);
  const [isResting, setIsResting] = useState(false);
  const [restSeconds, setRestSeconds] = useState(0);
  const [restHint, setRestHint] = useState("");
  const [setGapLabel, setSetGapLabel] = useState<string | null>(null);
  const [continuation, setContinuation] =
    useState<ContinuationPromptState | null>(null);
  const [selectedExerciseIndex, setSelectedExerciseIndex] = useState<
    number | null
  >(null);
  const { previousSetsByExerciseName, setHistoryByExerciseName } =
    useLatestTrainingHistoryByName({
      trainingName: trainingData.name,
    });

  const latestTrainingRef = useRef<ApiSchemas["ActiveTraining"]>(data);
  const syncTimeoutRef = useRef<number | null>(null);
  const hasHydratedRef = useRef(false);
  const finishingRef = useRef(false);
  const promptedCompleteRef = useRef(false);
  const restoreWorkoutPromptRef = useRef(false);

  const indexCurrentExercise = getIndex(trainingData.exercises);
  const fallbackExerciseIndex = Math.max(trainingData.exercises.length - 1, 0);
  const activeExerciseIndex =
    selectedExerciseIndex ??
    (indexCurrentExercise === -1
      ? fallbackExerciseIndex
      : indexCurrentExercise);
  const activeExercise = trainingData.exercises[activeExerciseIndex];
  const isViewingPastExercise =
    selectedExerciseIndex !== null &&
    indexCurrentExercise !== -1 &&
    selectedExerciseIndex !== indexCurrentExercise;
  const activeExerciseIndexRef = useRef(activeExerciseIndex);
  activeExerciseIndexRef.current = activeExerciseIndex;
  const indexCurrentExerciseRef = useRef(indexCurrentExercise);
  indexCurrentExerciseRef.current = indexCurrentExercise;
  const previousSetsForActiveExercise = activeExercise
    ? (previousSetsByExerciseName[historyExerciseKey(activeExercise.name)] ??
      [])
    : [];
  const previousSetHistoryForActiveExercise = activeExercise
    ? (setHistoryByExerciseName[historyExerciseKey(activeExercise.name)] ?? [])
    : [];

  useEffect(() => {
    if (finishingRef.current) return;
    latestTrainingRef.current = trainingData;
  }, [trainingData]);

  const flushTrainingSync = useCallback(async () => {
    if (syncTimeoutRef.current !== null) {
      window.clearTimeout(syncTimeoutRef.current);
      syncTimeoutRef.current = null;
    }

    const snapshot = latestTrainingRef.current;
    await change(snapshot);
  }, [change]);

  const scheduleTrainingSync = useCallback(
    (snapshot: ApiSchemas["ActiveTraining"], immediate = false) => {
      latestTrainingRef.current = snapshot;

      if (syncTimeoutRef.current !== null) {
        window.clearTimeout(syncTimeoutRef.current);
      }

      if (immediate) {
        runInBackground(flushTrainingSync(), "Не удалось сохранить тренировку");
        return;
      }

      syncTimeoutRef.current = window.setTimeout(() => {
        syncTimeoutRef.current = null;
        runInBackground(flushTrainingSync(), "Не удалось сохранить тренировку");
      }, SYNC_DEBOUNCE_MS);
    },
    [flushTrainingSync],
  );

  useEffect(() => {
    const persistNow = () => {
      if (finishingRef.current) return;
      runInBackground(flushTrainingSync(), "Не удалось сохранить тренировку");
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") persistNow();
    };

    window.addEventListener("pagehide", persistNow);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("pagehide", persistNow);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [flushTrainingSync]);

  const addExercise = (exerciseId: string) => {
    const selectedExercise = exercises.find((ex) => ex.id === exerciseId);
    if (!selectedExercise) return;

    setTrainingWrapper((prev) => ({
      ...prev,
      exercises: [...prev.exercises, toActiveExercise(selectedExercise, 1)],
    }));
  };

  const [replaceExerciseIndex, setReplaceExerciseIndex] = useState<
    number | null
  >(null);

  const replacementCandidates = useMemo(() => {
    if (replaceExerciseIndex === null) return [];
    const usedNames = new Set(trainingData.exercises.map((ex) => ex.name));
    return exercises.filter((ex) => !usedNames.has(ex.name));
  }, [exercises, replaceExerciseIndex, trainingData.exercises]);

  const replaceExercise = (exerciseId: string) => {
    const index = replaceExerciseIndex;
    const selectedExercise = exercises.find((ex) => ex.id === exerciseId);
    setReplaceExerciseIndex(null);
    if (index === null || !selectedExercise) return;

    setTrainingWrapper((prev) => ({
      ...prev,
      exercises: prev.exercises.map((ex, i) =>
        i === index
          ? toActiveExercise(selectedExercise, Math.max(ex.sets.length, 1))
          : ex,
      ),
    }));
    toast.success(`Упражнение заменено на «${selectedExercise.name}»`);
  };

  const completeSet = async (
    completedSet: ApiSchemas["Set"],
  ): Promise<{ finished: boolean }> => {
    const base = latestTrainingRef.current;
    const exerciseIndex = activeExerciseIndexRef.current;
    const updatedExercises = base.exercises.map((ex, index) => {
      if (index === exerciseIndex) {
        const doneSetsCount = ex.sets.filter((set) => set.done).length;
        if (doneSetsCount >= ex.sets.length) {
          if (isUntouchedSet(completedSet)) return ex;
          return {
            ...ex,
            sets: [...ex.sets, { ...completedSet, done: true }],
          };
        }

        return {
          ...ex,
          sets: ex.sets.map((set, setIndex) =>
            setIndex === doneSetsCount ? { ...completedSet, done: true } : set,
          ),
        };
      }
      return ex;
    });

    const nextTraining = {
      ...base,
      exercises: updatedExercises,
    };

    // Keep the ref in sync before any setState/unmount — the last set
    // used to be lost because finishTraining ran before React flushed.
    latestTrainingRef.current = nextTraining;
    setTrainingWrapper(nextTraining);

    return { finished: getIndex(updatedExercises) === -1 };
  };

  const startRest = (restTime: number) => {
    if (restTime <= 0) return;
    setSetGapLabel(null);
    setRestSeconds(restTime);
    setRestHint(describeUpcomingSet(latestTrainingRef.current.exercises));
    setIsResting(true);
  };

  const showSetGap = () => {
    const upcoming =
      describeUpcomingSet(latestTrainingRef.current.exercises) ||
      "Следующий подход";
    setIsResting(false);
    setSetGapLabel(upcoming);
  };

  const handleSetCompletion = async (completedSet: ApiSchemas["Set"]) => {
    const exerciseIndex = activeExerciseIndexRef.current;
    const currentExercise = latestTrainingRef.current.exercises[exerciseIndex];
    const restTime = currentExercise?.restTime ?? 0;
    const doneCount =
      currentExercise?.sets.filter((set) => set.done).length ?? 0;
    const plannedCount = currentExercise?.sets.length ?? 0;
    const finishesPlannedSets =
      plannedCount > 0 && doneCount === plannedCount - 1;
    const skipRest =
      selectedExerciseIndex !== null &&
      selectedExerciseIndex !== indexCurrentExerciseRef.current &&
      !!currentExercise?.sets.every((set) => set.done);

    const { finished } = await completeSet(completedSet);
    if (skipRest) return;

    const exercises = latestTrainingRef.current.exercises;
    const nextExercise = exercises.find(
      (exercise, index) =>
        index !== exerciseIndex && exercise.sets.some((set) => !set.done),
    );

    if (finished || (finishesPlannedSets && !nextExercise)) {
      promptedCompleteRef.current = true;
      setSelectedExerciseIndex(exerciseIndex);
      setContinuation({
        kind: "workout",
        exerciseIndex,
        exerciseName: currentExercise?.name ?? "",
        restTime,
      });
      return;
    }

    if (finishesPlannedSets && nextExercise) {
      setSelectedExerciseIndex(exerciseIndex);
      setContinuation({
        kind: "exercise",
        exerciseIndex,
        exerciseName: currentExercise?.name ?? "",
        nextExerciseName: nextExercise.name,
        restTime,
      });
      return;
    }

    if (restTime <= 0) {
      showSetGap();
      return;
    }

    startRest(restTime);
  };

  const appendOpenSet = (exerciseIndex: number) => {
    const base = latestTrainingRef.current;
    const nextTraining: ApiSchemas["ActiveTraining"] = {
      ...base,
      exercises: base.exercises.map((item, index) => {
        if (index !== exerciseIndex) return item;
        const lastSet = item.sets[item.sets.length - 1];
        const units = lastSet
          ? cloneUnitsTemplate(lastSet)
          : [
              { name: "Вес", value: 0 },
              { name: "Повторения", value: 0 },
            ];
        return {
          ...item,
          sets: [...item.sets, { done: false, units }],
        };
      }),
    };
    setTrainingWrapper(nextTraining);
  };

  const chooseAnotherSet = () => {
    if (!continuation) return;
    const { exerciseIndex, restTime } = continuation;
    appendOpenSet(exerciseIndex);
    setSelectedExerciseIndex(exerciseIndex);
    setContinuation(null);
    if (restTime > 0) {
      startRest(restTime);
      return;
    }
    showSetGap();
  };

  const chooseNextExercise = () => {
    if (!continuation || continuation.kind !== "exercise") return;
    const { restTime } = continuation;
    setSelectedExerciseIndex(null);
    setContinuation(null);
    startRest(restTime);
  };

  const chooseAddExercise = () => {
    restoreWorkoutPromptRef.current = true;
    setContinuation(null);
    setSelectedExerciseIndex(null);
    openExerciseModal();
  };

  const finishTraining = async (snapshot?: ApiSchemas["ActiveTraining"]) => {
    if (finishingRef.current) return;
    finishingRef.current = true;
    const openExerciseIndex =
      indexCurrentExerciseRef.current >= 0
        ? indexCurrentExerciseRef.current
        : activeExerciseIndexRef.current;
    const finalData = commitOpenSet(
      snapshot ?? latestTrainingRef.current,
      openExerciseIndex,
    );
    latestTrainingRef.current = finalData;
    onFinishStart();
    setIsResting(false);
    setSetGapLabel(null);
    setContinuation(null);
    // end() sends finalData itself, so the debounced update is redundant.
    if (syncTimeoutRef.current !== null) {
      window.clearTimeout(syncTimeoutRef.current);
      syncTimeoutRef.current = null;
    }
    try {
      const historyId = await end(finalData);
      navigate(ROUTES.END.replace(":id", historyId));
    } catch (error) {
      finishingRef.current = false;
      console.error("Не удалось завершить тренировку", error);
      onFinishError();
      const exercisesNow = latestTrainingRef.current.exercises;
      if (getIndex(exercisesNow) === -1 && exercisesNow.length > 0) {
        const exerciseIndex = exercisesNow.length - 1;
        const exercise = exercisesNow[exerciseIndex];
        promptedCompleteRef.current = true;
        setContinuation({
          kind: "workout",
          exerciseIndex,
          exerciseName: exercise?.name ?? "",
          restTime: exercise?.restTime ?? 0,
        });
      }
    }
  };

  const dismissSetGap = useCallback(() => {
    setSetGapLabel(null);
  }, []);

  useEffect(() => {
    if (finishingRef.current) return;
    if (indexCurrentExercise !== -1) {
      promptedCompleteRef.current = false;
      return;
    }
    if (promptedCompleteRef.current) return;
    if (trainingData.exercises.length === 0) return;

    promptedCompleteRef.current = true;
    const exerciseIndex = trainingData.exercises.length - 1;
    const exercise = trainingData.exercises[exerciseIndex];
    setContinuation((current) => {
      if (current) return current;
      return {
        kind: "workout",
        exerciseIndex,
        exerciseName: exercise?.name ?? "",
        restTime: exercise?.restTime ?? 0,
      };
    });
  }, [indexCurrentExercise, trainingData.exercises]);

  useEffect(() => {
    if (isExerciseModalOpen) return;
    if (!restoreWorkoutPromptRef.current) return;
    restoreWorkoutPromptRef.current = false;
    if (finishingRef.current) return;

    const exercisesNow = latestTrainingRef.current.exercises;
    if (getIndex(exercisesNow) !== -1 || exercisesNow.length === 0) return;

    const exerciseIndex = exercisesNow.length - 1;
    const exercise = exercisesNow[exerciseIndex];
    promptedCompleteRef.current = true;
    setContinuation({
      kind: "workout",
      exerciseIndex,
      exerciseName: exercise?.name ?? "",
      restTime: exercise?.restTime ?? 0,
    });
  }, [isExerciseModalOpen]);

  const setTrainingWrapper = (
    value: React.SetStateAction<ApiSchemas["ActiveTraining"]>,
  ) => {
    if (typeof value === "function") {
      setTrainingData((prev) => {
        const next = value(prev);
        scheduleTrainingSync(next);
        return next;
      });
      return;
    }

    scheduleTrainingSync(value);
    setTrainingData(value);
  };

  /** Current-set edits stay local until the set is completed or the workout ends. */
  const setTrainingLocal = (
    value: React.SetStateAction<ApiSchemas["ActiveTraining"]>,
  ) => {
    const next =
      typeof value === "function" ? value(latestTrainingRef.current) : value;
    latestTrainingRef.current = next;
    setTrainingData(next);
  };

  useEffect(() => {
    if (hasHydratedRef.current) {
      if (data.dateStart === latestTrainingRef.current.dateStart) return;
      setTrainingData(data);
      latestTrainingRef.current = data;
      return;
    }

    hasHydratedRef.current = true;
    setTrainingData(data);
    latestTrainingRef.current = data;
  }, [data]);

  const changeRef = useRef(change);
  changeRef.current = change;

  useEffect(() => {
    return () => {
      if (finishingRef.current) return;
      if (syncTimeoutRef.current !== null) {
        window.clearTimeout(syncTimeoutRef.current);
        syncTimeoutRef.current = null;
        runInBackground(
          changeRef.current(latestTrainingRef.current),
          "Не удалось сохранить тренировку",
        );
      }
    };
  }, []);

  useEffect(() => {
    if (selectedExerciseIndex === null) return;
    const selectedExercise = trainingData.exercises[selectedExerciseIndex];
    if (!selectedExercise) setSelectedExerciseIndex(null);
  }, [selectedExerciseIndex, trainingData.exercises]);

  if (!trainingData || trainingData.exercises.length === 0) return null;

  return (
    <div className={styles.container}>
      <div className={styles.layoutContainer}>
        <div className={styles.contentContainer}>
          <div className={styles.headerSection}>
            <ActiveTrainingHeader name={trainingData.name} />
          </div>
          <div className={styles.gridLayout}>
            <div className={styles.mainContent}>
              {activeExercise?.sets?.length > 0 && (
                <CurrentExercise
                  exercise={activeExercise}
                  exerciseIndex={activeExerciseIndex}
                  setTraining={setTrainingLocal}
                  onCompleteSet={(set) => {
                    runInBackground(
                      handleSetCompletion(set),
                      "Не удалось сохранить подход",
                    );
                  }}
                  showCompleteButton={!isViewingPastExercise}
                  previousSets={previousSetsForActiveExercise}
                  previousSetHistory={previousSetHistoryForActiveExercise}
                />
              )}
              <SetTracker
                exercise={activeExercise}
                setTraining={setTrainingWrapper}
                indexCurrentExercise={activeExerciseIndex}
                previousSets={previousSetsForActiveExercise}
              />
            </div>
            <div className={styles.sidebarContent}>
              <Card className="w-full overflow-hidden">
                <CardHeader className="pb-3">
                  <CardTitle className="text-lg sm:text-xl">
                    Упражнения
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <ExercisesSidebar
                    exercises={trainingData.exercises}
                    indexCurrentExercise={indexCurrentExercise}
                    activeExerciseIndex={activeExerciseIndex}
                    selectedExerciseIndex={selectedExerciseIndex}
                    setSelectedExerciseIndex={setSelectedExerciseIndex}
                    setTraining={setTrainingWrapper}
                    openExerciseModal={openExerciseModal}
                    onReplaceExercise={setReplaceExerciseIndex}
                  />
                </CardContent>
              </Card>

              <ExerciseSelectModal
                exercises={exercises}
                onSelect={addExercise}
                isOpen={isExerciseModalOpen}
                close={closeExerciseModal}
                isLoading={isExercisesLoading}
              />
              <ExerciseSelectModal
                exercises={replacementCandidates}
                onSelect={replaceExercise}
                isOpen={replaceExerciseIndex !== null}
                close={() => setReplaceExerciseIndex(null)}
                isLoading={isExercisesLoading}
                searchPlaceholder="Найти замену..."
              />
            </div>
          </div>
          <ActiveTrainingActions finishTraining={finishTraining} />
        </div>
      </div>
      {isResting && (
        <RestTimer
          restTime={restSeconds}
          setIsResting={setIsResting}
          isResting={isResting}
          nextLabel={restHint}
        />
      )}
      {setGapLabel && !isResting && (
        <SetTransition nextLabel={setGapLabel} onContinue={dismissSetGap} />
      )}
      <ContinuationPrompt
        prompt={continuation}
        onAnotherSet={chooseAnotherSet}
        onNextExercise={chooseNextExercise}
        onAddExercise={chooseAddExercise}
        onFinish={() => {
          void finishTraining();
        }}
        onDismiss={() => setContinuation(null)}
      />
    </div>
  );
};
