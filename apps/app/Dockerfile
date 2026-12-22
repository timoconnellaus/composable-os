# The host image (stage 70 step 2, ADR 1310 decision 24): web, worker, connections and the operator
# from one image, chosen by the command (node/cos.mjs). Built by scripts/release/build-image.ts with
# the repository's root as the context, after `vite build` (the app and the runner in one bundle,
# every dependency inside it: vite.config.ts `ssr.noExternal`), so the image is the build's output
# and Node, nothing else: no package manager, no source, no secret. linux/arm64 for the box (a
# Graviton instance) and linux/amd64 for development elsewhere; nothing here is compiled per
# platform. The base image is pinned by its index's digest (Node 24.24.0, Debian bookworm, slim).
FROM node:24.24.0-bookworm-slim@sha256:115c0283a4266dd3efe6c0cd3841738842d8fd66fb8b4fd2eebbaee2ff7d27b8

ENV NODE_ENV=production \
    COS_POSTGRES_DIR=/app/postgres
WORKDIR /app

# The Postgres files the operator makes and migrates a client's schema from (its release's own).
COPY packages/db/postgres/ /app/postgres/
COPY apps/app/node/main.mjs apps/app/node/cos.mjs /app/apps/app/node/
COPY apps/app/dist/ /app/apps/app/dist/

# The image runs as Node's own unprivileged user; the box's files it reads are mounted read-only.
USER node
ENTRYPOINT ["node", "/app/apps/app/node/cos.mjs"]
CMD ["web"]
