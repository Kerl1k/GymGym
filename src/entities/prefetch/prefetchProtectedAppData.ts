import { authStore } from "@/entities/auth/auth.store";
import {
  EXERCISES_PAGE_SIZE,
  exercisesStore,
} from "@/entities/exercises/exercises.store";
import { bootstrapOffline } from "@/entities/offline/bootstrap";
import { trainingStore } from "@/entities/training/training.store";
import { activeTrainingStore } from "@/entities/training-active/active-training.store";
import { trainingHistoryStore } from "@/entities/training-history/training-history.store";


/** Как в `useTrainingList` без аргументов */
function trainingListDefaultInit() {
  const orderBy = undefined;
  const filterBy = undefined;
  return {
    params: {
      query: {
        page: 1,
        limit: 20,
        filter: JSON.stringify(filterBy),
        orderBy: JSON.stringify(orderBy),
      },
    },
  };
}

/** Как в `useFetchActiveHistory({})` */
function trainingHistoryDefaultInit() {
  const limit = 10;
  const page = undefined;
  const orderBy = undefined;
  return {
    params: {
      query: {
        limit,
        page,
        orderBy: JSON.stringify(orderBy),
        where: undefined,
      },
    },
  };
}

export async function prefetchProtectedAppData(): Promise<void> {
  await bootstrapOffline();

  const trainingQuery = trainingListDefaultInit().params.query;
  const historyQuery = trainingHistoryDefaultInit().params.query;

  await Promise.allSettled([
    authStore.fetchProfile(),
    activeTrainingStore.fetch(),
    trainingStore.fetchList(trainingQuery),
    exercisesStore.fetchList({ page: 1, limit: EXERCISES_PAGE_SIZE }),
    trainingHistoryStore.fetchList(historyQuery),
  ]);
}
