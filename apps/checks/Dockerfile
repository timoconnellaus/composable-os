# The checks image (stage 87 step 4, ADR 1092; stage 69 step 8, ADR 1310 decision 26): the
# platform's own checkout with the test toolchain installed, run as the fleet's checks function, a
# Lambda function with no route out. Its command is the function's runtime interface client
# (src/lambda.ts, bundled to bundle/lambda.mjs): one invocation, one check run, then it exits.
# Built for each release from the checkout's tracked files (scripts/build-image.mjs: a tar of `git
# ls-files`, never an untracked file), so a business's extension is tested against the platform
# version it runs on. Everything is installed here, at build time: the function has no network.
FROM node:24-slim

ENV CI=1 \
    NODE_ENV=production \
    PNPM_HOME=/pnpm \
    PATH=/pnpm:$PATH
# tini reaps what a run's killed process group leaves (supervise.ts): as a subreaper (-s), since in
# Lambda it is not process 1.
RUN apt-get update \
    && apt-get install -y --no-install-recommends tini \
    && rm -rf /var/lib/apt/lists/* \
    && corepack enable

WORKDIR /platform
COPY . .
# The checks' package and what it needs (the SDK, extension-check, the extension test config and
# vitest), and the root's own (TypeScript, which the screen lint reads with).
RUN pnpm install --frozen-lockfile --prod=false \
      --filter "@composable-os/checks..." --filter composable-os \
    && pnpm store prune \
    && rm -rf /root/.cache /root/.local/share/pnpm \
    && node apps/checks/scripts/build.mjs \
    && chmod -R a+rX /platform

# Nothing here is written by a run: Lambda's filesystem is read-only but for /tmp, where each run
# writes its folder (run-paths.ts). Lambda runs the image as a user of its own; locally (the image
# test) a user of its own too, never root, who owns nothing in the checkout.
RUN useradd --create-home --uid 10001 checks
USER checks

WORKDIR /platform/apps/checks
ENTRYPOINT ["/usr/bin/tini", "-s", "--"]
CMD ["node", "bundle/lambda.mjs"]
