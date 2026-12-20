import { STORE_SNAPSHOTS, idbGet, idbSet } from "./db";

const TRAINING_EXERCISE_ORDER_KEY = "trainingExerciseOrder";

type TrainingExerciseOrderMap = Record<string, string[]>;

let cache: TrainingExerciseOrderMap | null = null;

async function readMap(): Promise<TrainingExerciseOrderMap> {
  if (cache) return cache;
  cache = (await idbGet<TrainingExerciseOrderMap>(
    STORE_SNAPSHOTS,
    TRAINING_EXERCISE_ORDER_KEY,
  )) ?? {};
  return cache;
}

async function writeMap(map: TrainingExerciseOrderMap): Promise<void> {
  cache = map;
  await idbSet(STORE_SNAPSHOTS, TRAINING_EXERCISE_ORDER_KEY, map);
}

export async function hydrateTrainingExerciseOrders(): Promise<void> {
  await readMap();
}

export function getTrainingExerciseOrder(
  trainingId: string,
): string[] | undefined {
  const order = cache?.[trainingId];
  return order && order.length > 0 ? order : undefined;
}

export async function rememberTrainingExerciseOrder(
  trainingId: string,
  exerciseIds: string[],
): Promise<void> {
  if (!trainingId) return;
  const map = { ...(await readMap()) };
  map[trainingId] = exerciseIds.filter(Boolean);
  await writeMap(map);
}

export async function forgetTrainingExerciseOrder(
  trainingId: string,
): Promise<void> {
  const map = { ...(await readMap()) };
  if (!(trainingId in map)) return;
  delete map[trainingId];
  await writeMap(map);
}

export async function remapTrainingExerciseOrderIds(
  tempId: string,
  serverId: string,
): Promise<void> {
  if (!tempId || !serverId || tempId === serverId) return;

  const current = await readMap();
  const next: TrainingExerciseOrderMap = {};

  for (const [trainingId, exerciseIds] of Object.entries(current)) {
    const nextTrainingId = trainingId === tempId ? serverId : trainingId;
    next[nextTrainingId] = exerciseIds.map((id) =>
      id === tempId ? serverId : id,
    );
  }

  await writeMap(next);
}

export function resetTrainingExerciseOrderCache(): void {
  cache = null;
}
