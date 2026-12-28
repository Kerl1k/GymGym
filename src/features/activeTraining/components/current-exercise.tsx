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

import styles from "./current-exercise.module.scss";

const COMPLETE_LOCK_MS = 1000;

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

function isWeightUnit(name: string | undefined, unitIndex: number): boolean {
  const normalized = (name ?? "").trim().toLowerCase().replace(/\.+$/g, "");
  if (!normalized) return unitIndex === WEIGHT_UNIT_INDEX;
  return (
    normalized.startsWith("вес") ||
    normalized.startsWith("кг") ||
    normalized === "kg" ||
    normalized === "lb" ||
    normalized === "lbs" ||
    normalized === "weight"
  );
}

function isRepsUnit(name: string | undefined, unitIndex: number): boolean {
  const normalized = (name ?? "").trim().toLowerCase().replace(/\.+$/g, "");
  if (!normalized) return unitIndex === REPS_UNIT_INDEX;
  return (
    ["раз", "повт", "повтор", "повторения", "reps", "rep"].includes(
      normalized,
    ) ||
    normalized.startsWith("повт") ||
    normalized.startsWith("повтор")
  );
}

type PresetLayout = "weight" | "reps" | "wrap";

function presetLayoutForUnit(
  name: string | undefined,
  unitIndex: number,
): PresetLayout {
  if (isWeightUnit(name, unitIndex)) return "weight";
  if (isRepsUnit(name, unitIndex)) return "reps";
  return "wrap";
}

function UnitPresets({
  presets,
  value,
  layout,
  onSelect,
}: {
  presets: number[];
  value: number;
  layout: PresetLayout;
  onSelect: (preset: number) => void;
}) {
  if (presets.length === 0) return null;

  return (
    <div
      className={cn(
        "mt-3 px-1",
        layout === "reps"
          ? "grid grid-cols-3 gap-2"
          : "flex flex-wrap justify-center gap-1.5",
      )}
    >
      {presets.map((preset) => {
        const selected = sameUnitValue(value, preset);
        return (
          <button
            key={preset}
            type="button"
            aria-pressed={selected}
            onClick={() => onSelect(preset)}
            className={cn(
              "rounded-lg border font-medium tabular-nums transition-colors",
              "h-9 text-sm",
              layout === "reps" ? "w-full" : "min-w-9 px-2",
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
  const [completeLocked, setCompleteLocked] = useState(false);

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

  useEffect(() => {
    if (!completeLocked) return;
    const timer = window.setTimeout(
      () => setCompleteLocked(false),
      COMPLETE_LOCK_MS,
    );
    return () => window.clearTimeout(timer);
  }, [completeLocked]);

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
    if (!activeSet || completeLocked) return;
    const values = draftValues.slice();
    if (editingUnitIndex !== null) {
      values[editingUnitIndex] = clampUnit(parseDecimalInput(editingText));
    }
    setCompleteLocked(true);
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
    <Card className={cn("border-primary/20", completeLocked && styles.advance)}>
      <CardHeader>
        <CardTitle className="text-xl sm:text-2xl md:text-3xl">
          {exercise.name}
        </CardTitle>
        <p
          key={`${exercise.id}-${currentSets}`}
          className={cn("text-sm text-muted-foreground", styles.setLabel)}
        >
          {setLabel}
        </p>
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
            const weightUnit = isWeightUnit(unit.name, unitIndex);
            const presetLayout = presetLayoutForUnit(unit.name, unitIndex);
            const valueSlotClass =
              "box-border h-11 max-h-11 min-h-11 w-24 shrink-0 self-center p-0 leading-none sm:h-12 sm:max-h-12 sm:min-h-12 sm:w-28";
            const stepperClass =
              "size-11 shrink-0 touch-manipulation self-center rounded-2xl p-0 sm:size-12";
            const stepperIconClass = "size-5";

            return (
              <div key={`${unit.name}-${unitIndex}`} className="text-center">
                <div className="mb-2 text-sm font-medium text-muted-foreground">
                  {unit.name}
                </div>
                <div
                  className="flex h-11 flex-nowrap items-center justify-center gap-1.5 sm:h-12 sm:gap-2"
                >
                  {weightUnit && (
                    <Button
                      type="button"
                      variant="outline"
                      className={cn(stepperClass, "text-sm font-semibold")}
                      disabled={!canEdit || value <= 0}
                      aria-label={`Уменьшить ${unit.name} на 5`}
                      onClick={() => changeUnit(unitIndex, value - 5)}
                    >
                      −5
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant="outline"
                    className={stepperClass}
                    disabled={!canEdit || value <= 0}
                    aria-label={`Уменьшить ${unit.name}`}
                    onClick={() => changeUnit(unitIndex, value - 1)}
                  >
                    <MinusIcon className={stepperIconClass} />
                  </Button>

                  <div className={cn("relative", valueSlotClass)}>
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
                        className={cn(
                          "absolute inset-0 m-0 box-border h-full w-full appearance-none border-0 border-b border-input bg-transparent p-0 text-center font-bold tabular-nums text-foreground outline-none",
                          "text-4xl leading-[2.75rem] sm:text-5xl sm:leading-[3rem]",
                        )}
                      />
                    ) : (
                      <button
                        type="button"
                        className={cn(
                          "absolute inset-0 flex h-full w-full touch-manipulation items-center justify-center font-bold tabular-nums text-foreground",
                          "text-4xl sm:text-5xl",
                        )}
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
                  </div>

                  <Button
                    type="button"
                    variant="outline"
                    className={stepperClass}
                    disabled={!canEdit}
                    aria-label={`Увеличить ${unit.name}`}
                    onClick={() => changeUnit(unitIndex, value + 1)}
                  >
                    <PlusIcon className={stepperIconClass} />
                  </Button>
                  {weightUnit && (
                    <Button
                      type="button"
                      variant="outline"
                      className={cn(stepperClass, "text-sm font-semibold")}
                      disabled={!canEdit}
                      aria-label={`Увеличить ${unit.name} на 5`}
                      onClick={() => changeUnit(unitIndex, value + 5)}
                    >
                      +5
                    </Button>
                  )}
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
                    layout={presetLayout}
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
            disabled={completeLocked}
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
