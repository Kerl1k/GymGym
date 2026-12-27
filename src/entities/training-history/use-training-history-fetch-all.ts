import { useCallback, useEffect, useRef, useState } from "react";

import { runInBackground } from "@/shared/lib/background";
import { ApiSchemas } from "@/shared/schema";

import { trainingHistoryStore } from "./training-history.store";
import {
  buildTrainingHistoryQuery,
  type FetchTrainingHistoryWithFiltersProps,
} from "./use-training-history-with-filters";

const FETCH_ALL_PAGE_SIZE = 100;
/** Guard against a stuck full page; year review still needs the whole catalog. */
const FETCH_ALL_MAX_PAGES = 500;

export type FetchAllTrainingHistoryFilters = Omit<
  FetchTrainingHistoryWithFiltersProps,
  "limit" | "page"
>;

/**
 * Loads every page of training history.
 * Stops when a page is shorter than the page size. The store publishes lists
 * from the local catalog and does not keep `meta`, so `meta.pages` is unused.
 */
export async function fetchAllTrainingHistory(
  filters: FetchAllTrainingHistoryFilters = {},
): Promise<ApiSchemas["TrainingHistory"][]> {
  const all: ApiSchemas["TrainingHistory"][] = [];

  for (let page = 1; page <= FETCH_ALL_MAX_PAGES; page += 1) {
    const query = buildTrainingHistoryQuery({
      sort: "dateStart",
      sortDirection: "desc",
      ...filters,
      limit: FETCH_ALL_PAGE_SIZE,
      page,
    });
    await trainingHistoryStore.fetchList(query, true);
    const list = trainingHistoryStore.getList(query);
    // A missing list means the fetch did not publish, not that the page is empty.
    if (!list) break;
    const content = list.content ?? [];
    all.push(...content);
    if (content.length < FETCH_ALL_PAGE_SIZE) break;
  }

  return all;
}

export function useFetchAllTrainingHistory(
  filters: FetchAllTrainingHistoryFilters = {},
) {
  const [history, setHistory] = useState<ApiSchemas["TrainingHistory"][]>([]);
  const [isPending, setIsPending] = useState(true);
  const requestIdRef = useRef(0);

  const { sort, sortDirection, exerciseName, dateFrom } = filters;

  const refetch = useCallback(async () => {
    const requestId = requestIdRef.current + 1;
    requestIdRef.current = requestId;
    setIsPending(true);
    try {
      const items = await fetchAllTrainingHistory({
        sort,
        sortDirection,
        exerciseName,
        dateFrom,
      });
      if (requestId !== requestIdRef.current) return items;
      setHistory(items);
      return items;
    } finally {
      if (requestId === requestIdRef.current) {
        setIsPending(false);
      }
    }
  }, [sort, sortDirection, exerciseName, dateFrom]);

  useEffect(() => {
    runInBackground(refetch());
  }, [refetch]);

  return {
    history,
    isPending,
    refetch,
  };
}
