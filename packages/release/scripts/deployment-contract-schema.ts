// Writes deployment-contract.schema.json from the contract's code (src/deployment-contract.ts).
// The test `deployment-contract.test.ts` fails when the committed file differs; run this then. The
// file is formatted by Biome as the repository's JSON is; a release carries the same JSON as
// `deploymentContractSchemaText()` writes it.
//
// Usage: pnpm --filter @composable-os/release contract-schema
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  DEPLOYMENT_CONTRACT_SCHEMA_FILE,
  deploymentContractSchemaText,
} from "../src/deployment-contract.ts";

const target = fileURLToPath(new URL(`../${DEPLOYMENT_CONTRACT_SCHEMA_FILE}`, import.meta.url));
writeFileSync(target, deploymentContractSchemaText());
execFileSync("pnpm", ["exec", "biome", "format", "--write", target], { stdio: "inherit" });
console.log(`wrote ${target}`);
