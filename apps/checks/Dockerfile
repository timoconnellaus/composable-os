# The checks sandbox (stage 87 step 4, ADR 1092): the platform's own checkout with the test
# toolchain installed, running the checks server (src/server.ts, bundled to bundle/server.mjs). Built
# for each release from the checkout's tracked files (scripts/build-image.mjs: a tar of `git
# ls-files`, never an untracked file), so a business's extension is tested against the platform
# version it runs on. Everything is installed here, at build time: the container runs with no
# network.
FROM node:24-slim

ENV CI=1 \
    NODE_ENV=production \
    PNPM_HOME=/pnpm \
    PATH=/pnpm:$PATH
# workerd (the tests' runtime) loads the system's CA certificates as it starts, network or not.
# tini runs as process 1 and reaps what a run's killed process group leaves (supervise.ts): Node,
# as process 1, would leave them as zombies.
RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates tini \
    && rm -rf /var/lib/apt/lists/* \
    && corepack enable

WORKDIR /platform
COPY . .
# The checks' package and what it needs (the SDK, extension-check, the test config, vitest and the
# Workers pool with workerd), and the root's own (TypeScript, which the screen lint reads with).
RUN pnpm install --frozen-lockfile --prod=false \
      --filter "@composable-os/checks..." --filter composable-os \
    && pnpm store prune \
    && rm -rf /root/.cache /root/.local/share/pnpm \
    && node apps/checks/scripts/build.mjs

# The extensions' folders are written under apps/checks/work and removed after each run; nothing
# else can be written. A user of its own, never root, which owns only that folder: the checkout,
# its node_modules and the server stay root's, read-only to every run.
RUN useradd --create-home --uid 10001 checks \
    && mkdir -p /platform/apps/checks/work \
    && chown checks /platform/apps/checks/work
USER checks

ENV PORT=8080
EXPOSE 8080
WORKDIR /platform/apps/checks
ENTRYPOINT ["/usr/bin/tini", "--"]
CMD ["node", "bundle/server.mjs"]
