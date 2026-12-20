import { FC } from "react";

import { Button } from "@/shared/ui/kit/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/shared/ui/kit/dialog";

export type ContinuationPromptState =
  | {
      kind: "exercise";
      exerciseIndex: number;
      exerciseName: string;
      nextExerciseName: string;
      restTime: number;
    }
  | {
      kind: "workout";
      exerciseIndex: number;
      exerciseName: string;
      restTime: number;
    };

type ContinuationPromptProps = {
  prompt: ContinuationPromptState | null;
  onAnotherSet: () => void;
  onNextExercise: () => void;
  onAddExercise: () => void;
  onFinish: () => void;
  onDismiss: () => void;
};

export const ContinuationPrompt: FC<ContinuationPromptProps> = ({
  prompt,
  onAnotherSet,
  onNextExercise,
  onAddExercise,
  onFinish,
  onDismiss,
}) => {
  return (
    <Dialog
      open={prompt !== null}
      onOpenChange={(open) => {
        if (!open) onDismiss();
      }}
    >
      <DialogContent className="sm:max-w-md">
        {prompt?.kind === "exercise" ? (
          <>
            <DialogHeader>
              <DialogTitle>Подходы закончились</DialogTitle>
              <DialogDescription>
                «{prompt.exerciseName}» — запланированные подходы сделаны.
                Записать ещё один или перейти дальше?
              </DialogDescription>
            </DialogHeader>
            <div className="flex flex-col gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={onAnotherSet}
                className="h-12 w-full text-base"
              >
                Ещё подход
              </Button>
              <Button
                type="button"
                onClick={onNextExercise}
                className="h-auto min-h-12 w-full whitespace-normal py-3 text-base"
              >
                Следующее: {prompt.nextExerciseName}
              </Button>
            </div>
          </>
        ) : prompt?.kind === "workout" ? (
          <>
            <DialogHeader>
              <DialogTitle>Тренировка закончилась</DialogTitle>
              <DialogDescription>
                Все упражнения из плана сделаны. Добавить что-то ещё или можно
                завершать?
              </DialogDescription>
            </DialogHeader>
            <div className="flex flex-col gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={onAnotherSet}
                className="h-12 w-full text-base"
              >
                Ещё подход
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={onAddExercise}
                className="h-12 w-full text-base"
              >
                Добавить упражнение
              </Button>
              <Button
                type="button"
                onClick={onFinish}
                className="h-12 w-full text-base"
              >
                Завершить тренировку
              </Button>
            </div>
          </>
        ) : (
          <DialogTitle className="sr-only">Продолжение тренировки</DialogTitle>
        )}
      </DialogContent>
    </Dialog>
  );
};
