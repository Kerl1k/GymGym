import { CheckIcon, PlusIcon, XIcon } from "lucide-react";

import { cloneUnitsTemplate } from "@/shared/lib/active-training-units";
import { cn } from "@/shared/lib/css";
import { ApiSchemas } from "@/shared/schema";
import { Button } from "@/shared/ui/kit/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/kit/card";

import { formatSetSummary } from "../model/set-summary";

type SetTrackerProps = {
  exercise: ApiSchemas["ActiveTraining"]["exercises"][0];
  setTraining: React.Dispatch<
    React.SetStateAction<ApiSchemas["ActiveTraining"]>
  >;
  indexCurrentExercise: number;
  previousSets?: ApiSchemas["Set"][];
};

function summaryForRow(
  set: ApiSchemas["Set"],
  seed: ApiSchemas["Set"] | undefined,
): string {
  const units = set.units.map((unit, index) => {
    if (unit.value !== 0) return unit;
    const seeded = seed?.units[index]?.value;
    if (typeof seeded === "number" && seeded > 0) {
      return { ...unit, value: seeded };
    }
    return unit;
  });
  return formatSetSummary({ ...set, units });
}

export function SetTracker({
  exercise,
  setTraining,
  indexCurrentExercise,
  previousSets = [],
}: SetTrackerProps) {
  const doneCount = exercise.sets.filter((set) => set.done).length;
  const allDone = exercise.sets.length > 0 && doneCount >= exercise.sets.length;
  const currentIndex = allDone
    ? -1
    : Math.min(doneCount, Math.max(exercise.sets.length - 1, 0));

  const addSet = () => {
    setTraining((prev) => {
      const updatedExercises = prev.exercises.map((item, index) => {
        if (index !== indexCurrentExercise) return item;
        const lastSet = item.sets[item.sets.length - 1];
        const newUnits = lastSet
          ? cloneUnitsTemplate(lastSet)
          : [
              { name: "Вес", value: 0 },
              { name: "Повторения", value: 12 },
            ];

        return {
          ...item,
          sets: [
            ...item.sets,
            {
              done: false,
              units: newUnits,
            },
          ],
        };
      });

      return {
        ...prev,
        exercises: updatedExercises,
      };
    });
  };

  const deleteSet = (setIndex: number) => {
    setTraining((prev) => {
      const updatedExercises = prev.exercises.map((item, index) => {
        if (index !== indexCurrentExercise) return item;
        return {
          ...item,
          sets: item.sets.filter((_, indexInSets) => indexInSets !== setIndex),
        };
      });

      return {
        ...prev,
        exercises: updatedExercises,
      };
    });
  };

  return (
    <Card>
      <CardHeader className="pb-0">
        <CardTitle className="text-base sm:text-lg">
          Подходы {doneCount}/{exercise.sets.length}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <ul className="divide-y divide-border">
          {exercise.sets.map((set, index) => {
            const isCurrent = index === currentIndex;
            const previousInWorkout =
              index > 0 ? exercise.sets[index - 1] : undefined;
            const historySet =
              previousSets.length > 0
                ? previousSets[Math.min(index, previousSets.length - 1)]
                : undefined;
            const seed = previousInWorkout?.units.some((unit) => unit.value > 0)
              ? previousInWorkout
              : historySet;
            const summary = isCurrent
              ? summaryForRow(set, seed)
              : formatSetSummary(set);
            const label = summary || (isCurrent ? "сейчас" : "—");
            const canDelete =
              !set.done && exercise.sets.length > 1 && !isCurrent;

            return (
              <li
                key={index}
                className={cn(
                  "flex min-h-11 items-center gap-3 py-2",
                  isCurrent && "rounded-lg bg-primary/10 px-2",
                )}
              >
                <span className="w-6 shrink-0 text-sm tabular-nums text-muted-foreground">
                  {index + 1}
                </span>
                <span
                  className={cn(
                    "min-w-0 flex-1 truncate whitespace-nowrap text-sm tabular-nums sm:text-base",
                    set.done ? "text-muted-foreground" : "text-foreground",
                    isCurrent && "font-medium text-foreground",
                  )}
                >
                  {label}
                </span>
                {set.done && (
                  <CheckIcon
                    className="size-4 shrink-0 text-primary"
                    aria-label="Выполнен"
                  />
                )}
                <span className="flex size-8 shrink-0 items-center justify-center">
                  {canDelete && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-8 text-muted-foreground hover:text-destructive"
                      aria-label={`Удалить подход ${index + 1}`}
                      onClick={() => deleteSet(index)}
                    >
                      <XIcon className="size-4" />
                    </Button>
                  )}
                </span>
              </li>
            );
          })}
        </ul>
        <Button
          type="button"
          variant="ghost"
          className="mt-2 w-full gap-2"
          onClick={addSet}
        >
          <PlusIcon className="size-4" />
          Добавить подход
        </Button>
      </CardContent>
    </Card>
  );
}
