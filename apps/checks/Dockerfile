# The checks sandbox (stage 87 step 4, ADR 1092): the platform's own checkout with the test
# toolchain installed, running the checks server (src/server.ts, bundled to dist/server.mjs). Built for each release from the repository's root
# (`docker build -f apps/checks/Dockerfile .`; wrangler builds it so from wrangler.jsonc), so a
# business's extension is tested against the platform version it runs on. Everything is installed
# here, at build time: the container runs with no network.
FROM node:24-slim

ENV CI=1 \
    NODE_ENV=production \
    PNPM_HOME=/pnpm \
    PATH=/pnpm:$PATH
# workerd (the tests' runtime) loads the system's CA certificates as it starts, network or not.
RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates \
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
# else is written. A user of its own, never root.
RUN useradd --create-home --uid 10001 checks \
    && mkdir -p /platform/apps/checks/work \
    && chown -R checks /platform/apps/checks/work /platform/apps/checks/node_modules
USER checks

ENV PORT=8080
EXPOSE 8080
WORKDIR /platform/apps/checks
CMD ["node", "dist/server.mjs"]
