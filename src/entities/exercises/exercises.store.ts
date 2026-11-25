import { makeAutoObservable, observable, runInAction } from "mobx";

import { fetchClient } from "@/entities/instance";
import {
  connectivityStore,
  createLocalExercise,
  enqueueMutation,
  readExercisesSnapshot,
  removeExerciseFromSnapshot,
  requestFlush,
  upsertExerciseInSnapshot,
  writeExercisesSnapshot,
} from "@/entities/offline";
import { ApiSchemas } from "@/shared/schema";

export const EXERCISES_PAGE_SIZE = 50;

export type ExerciseListQuery = {
  page: number;
  limit: number;
};

type ExerciseListMeta = {
  limit: number;
  page: number;
  pages: number;
};

type ExerciseListResponse = {
  content?: ApiSchemas["ExerciseType"][];
  meta?: ExerciseListMeta;
};

const loadedFromServer = new Set<string>();
const pendingLocalIds = new Set<string>();
const requestGeneration = new Map<string, number>();

function listKey(query: ExerciseListQuery): string {
  return JSON.stringify({ page: query.page, limit: query.limit });
}

function parseQuery(key: string): ExerciseListQuery | undefined {
  try {
    const parsed = JSON.parse(key) as ExerciseListQuery;
    if (typeof parsed.page !== "number" || typeof parsed.limit !== "number") {
      return undefined;
    }
    return { page: parsed.page, limit: parsed.limit };
  } catch {
    return undefined;
  }
}

function slicePage(
  content: ApiSchemas["ExerciseType"][],
  query: ExerciseListQuery,
): ExerciseListResponse {
  const limit = query.limit > 0 ? query.limit : EXERCISES_PAGE_SIZE;
  const page = query.page > 0 ? query.page : 1;
  const pages = Math.max(1, Math.ceil(content.length / limit));
  const start = (page - 1) * limit;

  return {
    content: content.slice(start, start + limit),
    meta: { limit, page, pages },
  };
}

function withPendingLocal(
  query: ExerciseListQuery,
  content: ApiSchemas["ExerciseType"][],
  catalog: ApiSchemas["ExerciseType"][],
): ApiSchemas["ExerciseType"][] {
  if (query.page !== 1 || pendingLocalIds.size === 0) return content;

  const incomingIds = new Set(content.map((item) => item.id));
  const pending = catalog.filter(
    (item) => pendingLocalIds.has(item.id) && !incomingIds.has(item.id),
  );
  if (pending.length === 0) return content;

  return [...pending, ...content].slice(0, query.limit);
}

class ExercisesStore {
  private lists = observable.map<string, ExerciseListResponse | undefined>(undefined, {
    deep: false,
  });
  private listLoading = observable.map<string, boolean>(undefined, { deep: false });
  private listUnavailable = observable.map<string, boolean>(undefined, { deep: false });
  private catalog: ApiSchemas["ExerciseType"][] | null = null;
  createPending = false;
  changePending = false;
  deletingId: string | null = null;
  private hydrated = false;

  constructor() {
    makeAutoObservable(this, {}, { autoBind: true });
  }

  getList(query: ExerciseListQuery): ExerciseListResponse | undefined {
    return this.lists.get(listKey(query));
  }

  isListLoading(query: ExerciseListQuery): boolean {
    const key = listKey(query);
    return (this.listLoading.get(key) ?? false) && this.lists.get(key) === undefined;
  }

  isListUnavailable(query: ExerciseListQuery): boolean {
    return this.listUnavailable.get(listKey(query)) ?? false;
  }

  getCatalog(): ApiSchemas["ExerciseType"][] {
    return this.catalog ?? [];
  }

  async readCatalog(): Promise<ApiSchemas["ExerciseType"][]> {
    if (this.catalog && this.catalog.length > 0) return this.catalog;
    return (await readExercisesSnapshot())?.content ?? this.catalog ?? [];
  }

  applySnapshot(content: ApiSchemas["ExerciseType"][]) {
    this.catalog = content;
    if (this.lists.size === 0) {
      const query = { page: 1, limit: EXERCISES_PAGE_SIZE };
      this.lists.set(listKey(query), slicePage(content, query));
      return;
    }

    this.lists.forEach((_, key) => {
      const query = parseQuery(key);
      if (!query) return;
      this.lists.set(key, slicePage(content, query));
    });
  }

  replaceId(tempId: string, serverExercise: ApiSchemas["ExerciseType"]) {
    pendingLocalIds.delete(tempId);
    pendingLocalIds.add(serverExercise.id);
    this.lists.forEach((list, key) => {
      if (!list?.content) return;
      this.lists.set(key, {
        ...list,
        content: list.content.map((item) =>
          item.id === tempId ? serverExercise : item,
        ),
      });
    });
    if (!this.catalog) return;
    this.catalog = this.catalog.map((item) =>
      item.id === tempId ? serverExercise : item,
    );
  }

  async hydrateFromCache(): Promise<void> {
    if (this.hydrated) return;
    const snapshot = await readExercisesSnapshot();
    if (snapshot?.content) {
      runInAction(() => {
        this.applySnapshot(snapshot.content);
        this.hydrated = true;
      });
    }
  }

  private mergeCreatedIntoLists(createdExercise: ApiSchemas["ExerciseType"]) {
    pendingLocalIds.add(createdExercise.id);
    this.catalog = [
      createdExercise,
      ...(this.catalog ?? []).filter((item) => item.id !== createdExercise.id),
    ];

    let updatedPageOne = false;
    this.lists.forEach((list, key) => {
      const query = parseQuery(key);
      if (!query || query.page !== 1 || !list) return;

      updatedPageOne = updatedPageOne || query.limit === EXERCISES_PAGE_SIZE;
      const previousContent = list.content ?? [];
      const contentWithoutCreated = previousContent.filter(
        (exercise) => exercise.id !== createdExercise.id,
      );

      this.lists.set(key, {
        ...list,
        content: [createdExercise, ...contentWithoutCreated].slice(0, query.limit),
      });
    });

    if (!updatedPageOne) {
      const query = { page: 1, limit: EXERCISES_PAGE_SIZE };
      this.lists.set(listKey(query), {
        content: [createdExercise],
        meta: { limit: EXERCISES_PAGE_SIZE, page: 1, pages: 1 },
      });
    }
  }

  private patchInLists(updated: ApiSchemas["ExerciseTypeUpdateBody"]) {
    const patch = (item: ApiSchemas["ExerciseType"]) =>
      item.id === updated.id
        ? {
            ...item,
            name: updated.name ?? item.name,
            favorite: updated.favorite ?? item.favorite,
            description: updated.description ?? item.description,
            restTime: updated.restTime ?? item.restTime,
            muscleGroups: updated.muscleGroups ?? item.muscleGroups,
            units: updated.units ?? item.units,
          }
        : item;

    this.lists.forEach((list, key) => {
      if (!list?.content) return;
      this.lists.set(key, {
        ...list,
        content: list.content.map(patch),
      });
    });
    if (this.catalog) {
      this.catalog = this.catalog.map(patch);
    }
  }

  private removeFromLists(exerciseId: string) {
    pendingLocalIds.delete(exerciseId);
    this.lists.forEach((list, key) => {
      if (!list?.content) return;
      this.lists.set(key, {
        ...list,
        content: list.content.filter((item) => item.id !== exerciseId),
      });
    });
    if (this.catalog) {
      this.catalog = this.catalog.filter((item) => item.id !== exerciseId);
    }
  }

  private async mergeIntoCatalog(
    content: ApiSchemas["ExerciseType"][],
  ): Promise<void> {
    const previous = this.catalog ?? (await readExercisesSnapshot())?.content ?? [];
    const merged = new Map(previous.map((item) => [item.id, item]));
    content.forEach((item) => merged.set(item.id, item));
    const next = [...merged.values()];
    await writeExercisesSnapshot(next);
    runInAction(() => {
      this.catalog = next;
    });
  }

  async refetchKnownLists(): Promise<void> {
    const queries = [...this.lists.keys()]
      .map(parseQuery)
      .filter((query): query is ExerciseListQuery => query !== undefined);

    if (queries.length === 0) {
      await this.fetchList({ page: 1, limit: EXERCISES_PAGE_SIZE }, true);
      return;
    }

    await Promise.all(queries.map((query) => this.fetchList(query, true)));
  }

  async fetchList(query: ExerciseListQuery, force = false): Promise<void> {
    const key = listKey(query);
    await this.hydrateFromCache();

    if (!force && loadedFromServer.has(key)) return;
    if (!force && (this.listLoading.get(key) ?? false)) return;

    const generation = (requestGeneration.get(key) ?? 0) + 1;
    requestGeneration.set(key, generation);

    if (!connectivityStore.isOnline) {
      const snapshot = await readExercisesSnapshot();
      runInAction(() => {
        if (requestGeneration.get(key) !== generation) return;
        if (snapshot) {
          this.listUnavailable.set(key, false);
          this.catalog = snapshot.content;
          this.lists.set(key, slicePage(snapshot.content, query));
          return;
        }
        this.listUnavailable.set(key, true);
      });
      return;
    }

    runInAction(() => {
      this.listLoading.set(key, true);
    });
    try {
      const result = await fetchClient.GET("/api/exercise-type", {
        params: {
          query: {
            page: query.page,
            limit: query.limit,
          },
        },
      });
      if (result.error) throw result.error;

      const content = result.data?.content ?? [];
      content.forEach((item) => pendingLocalIds.delete(item.id));
      const meta = result.data?.meta ?? {
        limit: query.limit,
        page: query.page,
        pages: 1,
      };
      await this.mergeIntoCatalog(content);

      runInAction(() => {
        if (requestGeneration.get(key) !== generation) return;
        this.listUnavailable.set(key, false);
        this.lists.set(key, {
          content: withPendingLocal(query, content, this.catalog ?? []),
          meta,
        });
        this.hydrated = true;
        loadedFromServer.add(key);
      });
    } catch {
      const snapshot = await readExercisesSnapshot();
      runInAction(() => {
        if (requestGeneration.get(key) !== generation) return;
        if (snapshot) {
          this.listUnavailable.set(key, false);
          this.catalog = snapshot.content;
          this.lists.set(key, slicePage(snapshot.content, query));
          return;
        }
        this.listUnavailable.set(key, true);
      });
    } finally {
      runInAction(() => {
        if (requestGeneration.get(key) === generation) {
          this.listLoading.set(key, false);
        }
      });
    }
  }

  async create(data: ApiSchemas["ExerciseTypeCreateBody"]): Promise<void> {
    this.createPending = true;
    try {
      const local = createLocalExercise(data);
      runInAction(() => {
        this.mergeCreatedIntoLists(local);
      });
      await upsertExerciseInSnapshot(local);
      await enqueueMutation({
        type: "exercise.create",
        tempId: local.id,
        body: data,
      });
      requestFlush();
    } finally {
      runInAction(() => {
        this.createPending = false;
      });
    }
  }

  async change(data: ApiSchemas["ExerciseTypeUpdateBody"]): Promise<void> {
    this.changePending = true;
    try {
      runInAction(() => {
        this.patchInLists(data);
      });

      const fromCatalog = this.catalog?.find((item) => item.id === data.id);
      if (fromCatalog) {
        await upsertExerciseInSnapshot(fromCatalog);
      }

      await enqueueMutation({
        type: "exercise.update",
        entityId: data.id,
        body: data,
      });
      requestFlush();
    } finally {
      runInAction(() => {
        this.changePending = false;
      });
    }
  }

  async remove(exerciseId: string): Promise<void> {
    this.deletingId = exerciseId;
    try {
      runInAction(() => {
        this.removeFromLists(exerciseId);
      });
      await removeExerciseFromSnapshot(exerciseId);
      await enqueueMutation({
        type: "exercise.delete",
        entityId: exerciseId,
      });
      requestFlush();
    } finally {
      runInAction(() => {
        this.deletingId = null;
      });
    }
  }
}

export const exercisesStore = new ExercisesStore();
