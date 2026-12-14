// A setup file of the app's Workers suites (stage 68 step 7): the deployment's environment, which
// the Node host hands over at start (`startHost`), is the pool's `env` here. Until the suites move
// to Node (stage 68 step 11).
import { env } from "@composable-os/db/testing/env";
import { setDeploymentEnv } from "../src/server/request-env.ts";

setDeploymentEnv(env as unknown as Env);
