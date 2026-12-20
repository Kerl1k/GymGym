import { FC, useEffect } from "react";

import { SkipForwardIcon } from "lucide-react";
import { createPortal } from "react-dom";

import { Button } from "@/shared/ui/kit/button";

const SET_GAP_MS = 1500;

type SetTransitionProps = {
  nextLabel: string;
  onContinue: () => void;
};

export const SetTransition: FC<SetTransitionProps> = ({
  nextLabel,
  onContinue,
}) => {
  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const timer = window.setTimeout(onContinue, SET_GAP_MS);
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onContinue();
    };
    window.addEventListener("keydown", onKey);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.clearTimeout(timer);
      window.removeEventListener("keydown", onKey);
    };
  }, [onContinue]);

  const overlay = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Следующий подход"
      className="fixed inset-0 z-[80] flex flex-col bg-background px-6 pt-10 pb-[max(1.5rem,env(safe-area-inset-bottom))]"
    >
      <p className="text-center text-sm font-medium tracking-wide text-muted-foreground uppercase">
        Подход готов
      </p>

      <div className="flex flex-1 flex-col items-center justify-center">
        <p className="max-w-md text-center text-2xl font-semibold text-balance sm:text-3xl">
          Дальше: {nextLabel}
        </p>
      </div>

      <div className="mx-auto w-full max-w-md">
        <Button
          type="button"
          onClick={onContinue}
          className="h-14 w-full gap-2 text-lg"
        >
          <SkipForwardIcon className="size-5" />К подходу
        </Button>
      </div>
    </div>
  );

  return createPortal(overlay, document.body);
};
