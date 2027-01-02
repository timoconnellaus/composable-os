// Demo data (packages/demo-data): the framework a product's demo is written in (stage 92 Part A).
// A dataset is a business's worth of fictional records as the operations that make them,
// generated deterministically with dates relative to the day they are loaded. Core's demo job
// (`demo.step`, `demo.clear`) runs one, as the admin who asked, and removes it.
//
// A dataset is its product's (keyed by the product's id), runs on top of the product's setup and
// lives in the product's own folder (`products/<id>/demo/`): the build's catalogue
// (`@composable-os/products/catalogue`, its `demos`) names the datasets a host carries. This
// package names none.
import { type DemoDataset, setupKeys } from "./types.ts";

export { defined, IMPORT_BATCH, type ImportRecord, imports } from "./build.ts";
export { type Random, random } from "./random.ts";
export { addDays, addMinutes, localInstant, WEEKDAY_KEYS, weekday } from "./time.ts";
export {
  DEMO_RECORDS_STEP,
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

/** The seed a dataset is generated with unless another is given: the same demo every time. */
export const DEMO_SEED = 20261201;

/**
 * Each dataset's `$setup` keys, by product id: what the product check (`catalogOf`'s `demos`)
 * holds to the product's setup. Every dataset names the same keys whatever day it is loaded on,
 * so one fixed day is read. `datasets` is a catalogue's `demos`.
 */
export function demoSetupKeys(
  datasets: Readonly<Record<string, DemoDataset>>,
): Record<string, string[]> {
  const options = {
    anchor: "2026-12-01",
    timeZone: "Australia/Sydney",
    currency: "AUD",
    seed: DEMO_SEED,
  };
  return Object.fromEntries(
    Object.entries(datasets).map(([id, dataset]) => [id, setupKeys(dataset.steps(options))]),
  );
}
