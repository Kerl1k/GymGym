import { FC, useEffect, useMemo, useState } from "react";

import { SkipForwardIcon } from "lucide-react";
import { createPortal } from "react-dom";

import { requestRestTimerNotificationPermission } from "@/shared/lib/restTimerNotification";
import { Button } from "@/shared/ui/kit/button";

import { Timer } from "../components/timer";

type RestTimeProps = {
  restTime: number;
  isResting: boolean;
  setIsResting: React.Dispatch<React.SetStateAction<boolean>>;
  nextLabel?: string;
};

export const RestTimer: FC<RestTimeProps> = ({
  isResting,
  setIsResting,
  restTime,
  nextLabel,
}) => {
  const [timeLeft, setTimeLeft] = useState(restTime);
  const [notifPermission, setNotifPermission] = useState<
    NotificationPermission | "unsupported"
  >(
    typeof Notification === "undefined"
      ? "unsupported"
      : Notification.permission,
  );

  const skipRest = () => {
    setIsResting(false);
  };

  useEffect(() => {
    if (isResting) {
      setTimeLeft(restTime);
    }
    if (isResting && restTime <= 0) {
      setIsResting(false);
    }
  }, [isResting, restTime, setIsResting]);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setIsResting(false);
    };
    window.addEventListener("keydown", onKey);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [setIsResting]);

  const canAskNotif = useMemo(
    () => notifPermission !== "unsupported" && notifPermission !== "granted",
    [notifPermission],
  );
  const requestNotif = async () => {
    const perm = await requestRestTimerNotificationPermission();
    setNotifPermission(perm);
  };

  const overlay = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Отдых"
      className="fixed inset-0 z-[80] flex flex-col bg-background px-6 pt-10 pb-[max(1.5rem,env(safe-area-inset-bottom))]"
    >
      <p className="text-center text-sm font-medium tracking-wide text-muted-foreground uppercase">
        Отдых
      </p>

      <div className="flex flex-1 flex-col items-center justify-center">
        <div className="w-full max-w-md">
          <Timer
            key={restTime}
            prominent
            setTimeLeft={setTimeLeft}
            timeLeft={timeLeft}
            duration={restTime}
            onComplete={() => setIsResting(false)}
          />
        </div>
        {nextLabel && (
          <p className="mt-8 max-w-md text-center text-lg text-foreground sm:text-xl">
            Дальше: {nextLabel}
          </p>
        )}
      </div>

      <div className="mx-auto flex w-full max-w-md flex-col gap-2">
        <Button
          type="button"
          onClick={skipRest}
          className="h-14 w-full gap-2 text-lg"
        >
          <SkipForwardIcon className="size-5" />К подходу
        </Button>
        {canAskNotif && (
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              void requestNotif();
            }}
            className="h-auto whitespace-normal text-sm text-muted-foreground"
          >
            Уведомить, когда отдых закончится
          </Button>
        )}
      </div>
    </div>
  );

  return createPortal(overlay, document.body);
};
