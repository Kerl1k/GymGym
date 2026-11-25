import { useEffect, useState } from "react";

import { CheckIcon, MinusIcon, PlusIcon, TrendingUpIcon } from "lucide-react";

import {
  parseDecimalInput,
  REPS_UNIT_INDEX,
  setUnitValueAt,
  WEIGHT_UNIT_INDEX,
} from "@/shared/lib/active-training-units";
import { cn } from "@/shared/lib/css";
import { ApiSchemas } from "@/shared/schema";
import { Button } from "@/shared/ui/kit/button";
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/shared/ui/kit/card";

import {
  getProgressionHint,
  selectPreviousSetsAtIndex,
} from "../model/progression";
import { formatUnitValue } from "../model/set-summary";
import { getPresetsForUnit } from "../ui/NotedWeightModal.utils";

type SetSnapshot = ApiSchemas["Set"];
type ExerciseSnapshot = ApiSchemas["ActiveTraining"]["exercises"][number];

type CurrentExerciseProps = {
  exercise: ExerciseSnapshot;
  exerciseIndex: number;
  previousSets?: SetSnapshot[];
  /** Newest first. Each entry is one past workout's sets for this exercise. */
  previousSetHistory?: SetSnapshot[][];
  setTraining: React.Dispatch<
    React.SetStateAction<ApiSchemas["ActiveTraining"]>
  >;
  onCompleteSet: (set: SetSnapshot) => void;
  showCompleteButton?: boolean;
};

type DraftState = {
  key: string;
  values: number[];
  edited: boolean;
};

function clampUnit(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.round(value * 100) / 100);
}

function hasLoggedValue(set: SetSnapshot | undefined): boolean {
  return !!set && set.units.some((unit) => unit.value > 0);
}

function buildDraft(
  set: SetSnapshot | undefined,
  seed: SetSnapshot | undefined,
): number[] {
  if (!set) return [];
  return set.units.map((unit, index) => {
    if (unit.value !== 0) return unit.value;
    const seeded = seed?.units[index]?.value;
    if (typeof seeded === "number" && seeded > 0) return seeded;
    return 0;
  });
}

function sameUnitValue(a: number, b: number): boolean {
  return Math.abs(a - b) < 0.01;
}

function UnitPresets({
  presets,
  value,
  onSelect,
}: {
  presets: number[];
  value: number;
  onSelect: (preset: number) => void;
}) {
  if (presets.length === 0) return null;

  return (
    <div className="mt-3 flex gap-2 overflow-x-auto px-1 pt-1 pb-4">
      {presets.map((preset) => {
        const selected = sameUnitValue(value, preset);
        return (
          <button
            key={preset}
            type="button"
            aria-pressed={selected}
            onClick={() => onSelect(preset)}
            className={cn(
              "h-11 min-w-12 shrink-0 rounded-lg border px-3 text-base font-medium tabular-nums transition-colors",
              selected
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border bg-muted text-foreground hover:bg-muted/80",
            )}
          >
            {formatUnitValue(preset)}
          </button>
        );
      })}
    </div>
  );
}

function withDraftValues(set: SetSnapshot, values: number[]): SetSnapshot {
  return values.reduce(
    (next, value, unitIndex) => setUnitValueAt(next, unitIndex, value),
    set,
  );
}

export function CurrentExercise({
  exercise,
  exerciseIndex,
  previousSets = [],
  previousSetHistory = [],
  setTraining,
  onCompleteSet,
  showCompleteButton = true,
}: CurrentExerciseProps) {
  const [editingUnitIndex, setEditingUnitIndex] = useState<number | null>(null);
  const [editingText, setEditingText] = useState("");

  const currentSets = exercise.sets.filter((set) => set.done).length;
  const allDone =
    exercise.sets.length > 0 && currentSets >= exercise.sets.length;
  const activeSetIndex = Math.min(
    currentSets,
    Math.max(exercise.sets.length - 1, 0),
  );
  const activeSet = exercise.sets[activeSetIndex];
  const draftKey = `${exercise.id}:${activeSetIndex}`;

  const previousInWorkout =
    activeSetIndex > 0 ? exercise.sets[activeSetIndex - 1] : undefined;
  const historySet =
    previousSets.length > 0
      ? previousSets[Math.min(activeSetIndex, previousSets.length - 1)]
      : undefined;
  const seedSet = hasLoggedValue(previousInWorkout)
    ? previousInWorkout
    : historySet;

  const [draftState, setDraftState] = useState<DraftState>({
    key: "",
    values: [],
    edited: false,
  });

  const edited = draftState.key === draftKey && draftState.edited;
  const draftValues = edited
    ? draftState.values
    : buildDraft(activeSet, seedSet);

  useEffect(() => {
    setEditingUnitIndex(null);
  }, [draftKey]);

  const canEdit =
    !!activeSet && (!activeSet.done || (allDone && showCompleteButton));

  const persistOpenSet = (values: number[]) => {
    if (!activeSet || activeSet.done) return;
    setTraining((prev) => ({
      ...prev,
      exercises: prev.exercises.map((item, index) => {
        if (index !== exerciseIndex) return item;
        return {
          ...item,
          sets: item.sets.map((set, setIndex) =>
            setIndex === activeSetIndex ? withDraftValues(set, values) : set,
          ),
        };
      }),
    }));
  };

  const changeUnit = (unitIndex: number, rawValue: number) => {
    const next = draftValues.map((value, index) =>
      index === unitIndex ? clampUnit(rawValue) : value,
    );
    setDraftState({ key: draftKey, values: next, edited: true });
    persistOpenSet(next);
  };

  let progressionSource: SetSnapshot[][] = [];
  if (previousSetHistory.length > 0) {
    progressionSource = previousSetHistory;
  } else if (previousSets.length > 0) {
    progressionSource = [previousSets];
  }
  const progressionHint =
    activeSet && !activeSet.done
      ? getProgressionHint(
          selectPreviousSetsAtIndex(progressionSource, activeSetIndex),
        )
      : null;

  const shownWeight = draftValues[WEIGHT_UNIT_INDEX] ?? 0;
  const shownReps = draftValues[REPS_UNIT_INDEX] ?? 0;
  const isHintApplied =
    !!progressionHint &&
    Math.abs(shownWeight - progressionHint.weight) < 0.01 &&
    (progressionHint.reps <= 0 || shownReps === progressionHint.reps);

  const applyProgressionHint = () => {
    if (!progressionHint) return;
    const next = draftValues.slice();
    next[WEIGHT_UNIT_INDEX] = progressionHint.weight;
    if (progressionHint.reps > 0) {
      next[REPS_UNIT_INDEX] = progressionHint.reps;
    }
    setDraftState({ key: draftKey, values: next, edited: true });
    persistOpenSet(next);
  };

  const handleDone = () => {
    if (!activeSet) return;
    const values = draftValues.slice();
    if (editingUnitIndex !== null) {
      values[editingUnitIndex] = clampUnit(parseDecimalInput(editingText));
    }
    onCompleteSet(withDraftValues(activeSet, values));
  };

  if (!exercise.sets || !activeSet) return null;

  const units = activeSet.units ?? [];
  const setLabel = allDone
    ? "Все подходы записаны"
    : `Подход ${currentSets + 1} из ${exercise.sets.length}`;
  const hintLabel = progressionHint
    ? progressionHint.reps > 0
      ? `${formatUnitValue(progressionHint.weight)} × ${progressionHint.reps}`
      : `${formatUnitValue(progressionHint.weight)} кг`
    : "";

  return (
    <Card className="border-primary/20">
      <CardHeader>
        <CardTitle className="text-xl sm:text-2xl md:text-3xl">
          {exercise.name}
        </CardTitle>
        <p className="text-sm text-muted-foreground">{setLabel}</p>
      </CardHeader>

      <CardContent className="space-y-6">
        {units.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Нет параметров для этого подхода
          </p>
        ) : (
          units.map((unit, unitIndex) => {
            const value = draftValues[unitIndex] ?? 0;
            const previousUnit = historySet?.units?.[unitIndex];
            const isEditing = editingUnitIndex === unitIndex;

            return (
              <div key={`${unit.name}-${unitIndex}`} className="text-center">
                <div className="mb-2 text-sm font-medium text-muted-foreground">
                  {unit.name}
                </div>
                <div className="flex items-center justify-center gap-3 sm:gap-6">
                  <Button
                    type="button"
                    variant="outline"
                    className="size-16 touch-manipulation rounded-2xl p-0 sm:size-20"
                    disabled={!canEdit || value <= 0}
                    aria-label={`Уменьшить ${unit.name}`}
                    onClick={() => changeUnit(unitIndex, value - 1)}
                  >
                    <MinusIcon className="size-7" />
                  </Button>

                  {isEditing ? (
                    <input
                      autoFocus
                      inputMode="decimal"
                      aria-label={unit.name}
                      value={editingText}
                      onChange={(event) => setEditingText(event.target.value)}
                      onFocus={(event) => event.target.select()}
                      onBlur={() => {
                        changeUnit(unitIndex, parseDecimalInput(editingText));
                        setEditingUnitIndex(null);
                      }}
                      onKeyDown={(event) => {
                        if (event.key === "Enter") {
                          event.currentTarget.blur();
                        }
                      }}
                      className="w-32 border-b border-input bg-transparent text-center text-5xl font-bold tabular-nums text-foreground outline-none sm:text-6xl"
                    />
                  ) : (
                    <button
                      type="button"
                      className="min-w-28 touch-manipulation text-5xl font-bold tabular-nums text-foreground sm:min-w-36 sm:text-6xl"
                      aria-label={canEdit ? `Изменить ${unit.name}` : unit.name}
                      onClick={() => {
                        if (!canEdit) return;
                        setEditingText(
                          value === 0 ? "" : formatUnitValue(value),
                        );
                        setEditingUnitIndex(unitIndex);
                      }}
                    >
                      {formatUnitValue(value)}
                    </button>
                  )}

                  <Button
                    type="button"
                    variant="outline"
                    className="size-16 touch-manipulation rounded-2xl p-0 sm:size-20"
                    disabled={!canEdit}
                    aria-label={`Увеличить ${unit.name}`}
                    onClick={() => changeUnit(unitIndex, value + 1)}
                  >
                    <PlusIcon className="size-7" />
                  </Button>
                </div>
                {previousUnit && (
                  <p className="mt-2 text-xs text-muted-foreground sm:text-sm">
                    Прошлый раз: {formatUnitValue(previousUnit.value)}{" "}
                    {previousUnit.name || unit.name}
                  </p>
                )}
                {canEdit && (
                  <UnitPresets
                    presets={getPresetsForUnit(unit.name, unitIndex)}
                    value={value}
                    onSelect={(preset) => changeUnit(unitIndex, preset)}
                  />
                )}
              </div>
            );
          })
        )}

        {progressionHint && canEdit && !allDone && (
          <Button
            type="button"
            variant={isHintApplied ? "secondary" : "outline"}
            className="h-12 w-full gap-2 text-base"
            onClick={applyProgressionHint}
            disabled={isHintApplied}
          >
            <TrendingUpIcon className="size-4" />
            {isHintApplied
              ? `Уже стоит ${hintLabel}`
              : `Поставить ${hintLabel}`}
          </Button>
        )}

        {exercise.restTime > 0 && showCompleteButton && (
          <p className="text-center text-sm text-muted-foreground">
            После подхода отдых {exercise.restTime} сек
          </p>
        )}
      </CardContent>

      {showCompleteButton && (
        <CardFooter className="pt-2">
          <Button
            type="button"
            onClick={handleDone}
            className="mx-auto h-14 w-full max-w-3xl gap-2 text-lg"
          >
            <CheckIcon className="size-5" />
            {allDone ? "Записать ещё подход" : "Готово"}
          </Button>
        </CardFooter>
      )}
    </Card>
  );
}
