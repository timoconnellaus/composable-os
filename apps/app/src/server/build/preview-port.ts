// The builder's preview copy as cos-app hands it to the build.* operations (stage 87 step 2, ADR
// 1091): `ctx.buildPreview`, made from the client's environment. It fills, throws away and
// restores the copy (`previewCopyOf`), runs an operation in the draft scope (the copy as the
// database, every store the draft's, nothing sent), and signs the preview's tickets with the
// client's own key. A draft scope's own calls get none: a draft never fills its own copy.
import {
  type BuildPreview,
  invokeByName,
  parseFloor,
  previewTicketKey,
  signPreviewTicket,
} from "@composable-os/core";
import { previewCopyOf } from "@composable-os/db/client-draft";
import { aiContextFor } from "../ai.ts";
import { blobStoreFor, integrationRuntimeFor } from "../integrations.ts";
import { automationWiring, extensionHostFor, type OperationsEnv } from "../operations.ts";
import { runInClientEnv } from "../request-env.ts";

/** What the port reads of the client's environment beside the operations' own. */
interface PreviewPortEnv extends OperationsEnv {
  BETTER_AUTH_URL?: string;
  BETTER_AUTH_SECRET?: string;
  COS_CLIENT_ID?: string;
  COS_PREVIEW_ORIGIN?: string;
}

/**
 * The preview's origin. A single-client deployment names `http://preview.localhost` with no port
 * (as the desk's `desk.localhost`): the page's own port is used, so it follows the dev server.
 */
export function previewOriginOf(
  env: { COS_PREVIEW_ORIGIN?: string },
  appOrigin?: string,
): string | null {
  const named = env.COS_PREVIEW_ORIGIN;
  if (!named) return null;
  try {
    const url = new URL(named);
    if (!url.port && appOrigin) {
      const page = new URL(appOrigin);
      if (url.hostname.endsWith(".localhost") && page.port) url.port = page.port;
    }
    return url.origin;
  } catch {
    return null;
  }
}

/** `ctx.buildPreview` for a staff call or a builder turn in `env`, or none where there is no copy. */
export function buildPreviewFor(env: object, appOrigin?: string): BuildPreview | undefined {
  const own = env as PreviewPortEnv;
  const copy = previewCopyOf(env);
  if (!copy || !own.BETTER_AUTH_SECRET) return undefined;
  const scope = () => copy.environment<Env>();
  return {
    origin: previewOriginOf(own, appOrigin),
    // The client's copy: one rebuild of it at a time in this process (rebuildCopy).
    key: own.COS_CLIENT_ID ?? "",
    async fill() {
      const filled = await copy.fill();
      return {
        filledAt: filled.filledAt,
        bookmark: filled.bookmark,
        heldMs: filled.heldMs,
        method: filled.method,
      };
    },
    discard: () => copy.discard(),
    restore: (bookmark) => copy.restore(bookmark),
    database: () => scope().DB,
    invoke(operation, input, as) {
      const draft = scope();
      const ops = draft as unknown as OperationsEnv;
      return runInClientEnv(draft, () => {
        const db = draft.DB;
        const extensionHost = extensionHostFor(ops);
        const integrations = integrationRuntimeFor(ops);
        const blobs = blobStoreFor(ops);
        return invokeByName(operation, input, {
          ...as,
          db,
          floor: parseFloor(ops.APPROVAL_FLOOR),
          ...(extensionHost ? { extensionHost } : {}),
          ...(integrations ? { integrations } : {}),
          ...(blobs ? { blobs } : {}),
          ...automationWiring(ops),
          ...aiContextFor(ops, db),
        });
      });
    },
    async ticket(viewer, subject) {
      const key = await previewTicketKey(own.BETTER_AUTH_SECRET as string);
      return signPreviewTicket(key, {
        client: own.COS_CLIENT_ID ?? "",
        viewer,
        subject,
        now: Date.now(),
        // The Build page that asked: the one page that may frame the preview.
        ...(framerOf(own, appOrigin) ? { framer: framerOf(own, appOrigin) as string } : {}),
      });
    },
  };
}

/** The staff page's origin: the request's, else the client's staff address. */
function framerOf(env: { BETTER_AUTH_URL?: string }, appOrigin?: string): string | null {
  for (const value of [appOrigin, env.BETTER_AUTH_URL]) {
    try {
      if (value) return new URL(value).origin;
    } catch {}
  }
  return null;
}
