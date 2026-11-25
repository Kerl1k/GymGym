import { useEffect, useMemo } from "react";

import { runInBackground } from "@/shared/lib/background";
import { useMobxSelector } from "@/shared/lib/useMobxSelector";

import { EXERCISES_PAGE_SIZE, exercisesStore } from "./exercises.store";

type UseExercisesListParams = {
  limit?: number;
  page?: number;
};

export function useExercisesFetchList({
  limit = EXERCISES_PAGE_SIZE,
  page = 1,
}: UseExercisesListParams = {}) {
  const query = useMemo(() => ({ page, limit }), [page, limit]);

  const { exercises, meta, isPending, isUnavailable } = useMobxSelector(() => {
    const data = exercisesStore.getList(query);
    return {
      exercises: data?.content ?? [],
      meta: data?.meta,
      isPending: exercisesStore.isListLoading(query),
      isUnavailable: exercisesStore.isListUnavailable(query),
    };
  });

  useEffect(() => {
    runInBackground(exercisesStore.fetchList(query));
  }, [query]);

  return {
    exercises,
    meta,
    isPending,
    isUnavailable,
  };
}
