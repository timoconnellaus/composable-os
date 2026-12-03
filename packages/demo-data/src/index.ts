// Demo datasets (packages/demo-data): a business's worth of fictional records as the operations
// that make them, generated deterministically with dates relative to the day they are loaded.
// Core's demo job (`demo.step`, `demo.clear`) runs one, as the admin who asked, and removes it.
// A dataset is its product's (keyed by the product's id) and runs on top of the product's setup.
import { gym } from "./gym/index.ts";
import { type DemoDataset, setupKeys } from "./types.ts";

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
  isSetup,
  type Me,
  me,
  PAYMENTS_STEP,
  type Ref,
  ref,
  type SetupRef,
  setup,
  setupKeys,
} from "./types.ts";

/**
 * Every dataset the release carries, by the id of the product it is the demo of (stage 91 Part
 * G): the demo job offers a client its product's only. A product with none is on
 * `DEMO_PENDING` (products/src/check.ts) or fails the product check.
 */
export const DEMO_DATASETS: Readonly<Record<string, DemoDataset>> = Object.freeze({
  [gym.key]: gym,
});

/** The dataset of the product `key` names, or null. */
export function demoDataset(key: string): DemoDataset | null {
  return Object.hasOwn(DEMO_DATASETS, key) ? (DEMO_DATASETS[key] as DemoDataset) : null;
}

/** The seed a dataset is generated with unless another is given: the same demo every time. */
export const DEMO_SEED = 20261201;

/**
 * Each dataset's `$setup` keys, by product id: what the product check (`catalogOf`'s `demos`)
 * holds to the product's setup. Every dataset names the same keys whatever day it is loaded on,
 * so one fixed day is read.
 */
export function demoSetupKeys(): Record<string, string[]> {
  const options = {
    anchor: "2026-12-01",
    timeZone: "Australia/Sydney",
    currency: "AUD",
    seed: DEMO_SEED,
  };
  return Object.fromEntries(
    Object.entries(DEMO_DATASETS).map(([id, dataset]) => [id, setupKeys(dataset.steps(options))]),
  );
}
