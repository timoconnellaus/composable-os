// A fixture product (stage 20, acceptance criterion 4): building with it must yield Workers named
// `demo-*` and a UI that says "Demo", with no code change. (Its app and runner names are the
// product's; since stage 68 the release carries no app or runner Worker.)
//
//   node scripts/release/build-release.ts --host scripts/release/test/testdata/products/demo/product.ts
import { defineHost } from "@composable-os/product";

export const product = defineHost({
  id: "demo",
  label: "Demo",
  names: {
    app: "demo-app",
    runner: "demo-runner",
    gatekeeperPrefix: "demo-gatekeeper-",
    database: "demo",
    resourcePrefix: "demo-",
  },
  packs: [],
  updateRepository: "example/demo",
  billingUrl: "https://demo.example/billing",
  strings: {
    name: "Demo",
  },
});
