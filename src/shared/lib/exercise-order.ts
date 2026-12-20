type OrderedExercise = {
  id?: string;
  name?: string;
};

function exerciseOrderKey(item: OrderedExercise): string {
  if (item.id) return `id:${item.id}`;
  return `name:${item.name ?? ""}`;
}

function enqueueByKey<T extends OrderedExercise>(items: T[]): Map<string, T[]> {
  const queues = new Map<string, T[]>();
  for (const item of items) {
    const key = exerciseOrderKey(item);
    const queue = queues.get(key) ?? [];
    queue.push(item);
    queues.set(key, queue);
  }
  return queues;
}

/** Keep `items` in the order of `reference`, matching duplicates by queue. */
export function reorderByReference<T extends OrderedExercise>(
  items: T[],
  reference: OrderedExercise[],
): T[] {
  const queues = enqueueByKey(items);
  const ordered: T[] = [];

  for (const ref of reference) {
    const next = queues.get(exerciseOrderKey(ref))?.shift();
    if (next) ordered.push(next);
  }

  for (const queue of queues.values()) {
    ordered.push(...queue);
  }

  return ordered;
}

/**
 * Rebuild the exercise list from the saved id sequence.
 * Server payloads may sort by id and drop duplicates, so missing copies
 * are taken from the local list when it is still available.
 */
export function restoreExercisesByIds<T extends OrderedExercise>(
  serverItems: T[],
  savedIds: string[],
  localItems: T[] = [],
): T[] {
  const orderIds = savedIds.filter(Boolean);
  if (orderIds.length === 0) {
    return localItems.length > 0
      ? reorderByReference(serverItems, localItems)
      : serverItems;
  }

  const serverQueues = enqueueByKey(serverItems);
  const localQueues = enqueueByKey(localItems);
  const restored: T[] = [];
  const used = new Set<T>();

  for (const id of orderIds) {
    const key = exerciseOrderKey({ id });
    const fromServer = serverQueues.get(key)?.shift();
    const fromLocal = localQueues.get(key)?.shift();
    const next = fromServer ?? fromLocal;
    if (!next) continue;
    restored.push(next);
    used.add(next);
  }

  for (const item of serverItems) {
    if (!used.has(item)) restored.push(item);
  }

  return restored;
}
