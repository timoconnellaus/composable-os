// Demo datasets (packages/demo-data): a business's worth of fictional records as the operations
// that make them, generated deterministically with dates relative to the day they are loaded.
// Core's demo job (`demo.step`, `demo.clear`) runs one, as the admin who asked, and removes it.
import { gym } from "./gym/index.ts";
import type { DemoDataset } from "./types.ts";

export { IMPORT_BATCH } from "./build.ts";
export { random } from "./random.ts";
export { addDays, localInstant } from "./time.ts";
export {
  type DemoActor,
  type DemoDataset,
  type DemoOptions,
  type DemoStep,
  FAIL_CHARGE_STEP,
  type Find,
  isFind,
  isMe,
  isRef,
  type Me,
  me,
  PAYMENTS_STEP,
  type Ref,
  ref,
} from "./types.ts";

/** Every dataset the release carries, by key. */
export const DEMO_DATASETS: Readonly<Record<string, DemoDataset>> = Object.freeze({
  [gym.key]: gym,
});

/** The dataset `key` names, or null. */
export function demoDataset(key: string): DemoDataset | null {
  return Object.hasOwn(DEMO_DATASETS, key) ? (DEMO_DATASETS[key] as DemoDataset) : null;
}

/** The seed a dataset is generated with unless another is given: the same demo every time. */
export const DEMO_SEED = 20261201;
