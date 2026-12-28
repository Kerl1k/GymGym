import { useEffect, useState } from "react";

import { runInBackground } from "@/shared/lib/background";
import type { ApiSchemas } from "@/shared/schema";

import { trainingHistoryStore } from "./training-history.store";

export function useTrainingHistoryAll() {
  const [history, setHistory] = useState<ApiSchemas["TrainingHistory"][]>([]);
  const [isPending, setIsPending] = useState(true);

  useEffect(() => {
    let cancelled = false;

    runInBackground(
      trainingHistoryStore.fetchAll().then((items) => {
        if (cancelled) return;
        setHistory(items);
        setIsPending(false);
      }),
      "Failed to load full training history",
    );

    return () => {
      cancelled = true;
    };
  }, []);

  return {
    history,
    isPending,
  };
}
