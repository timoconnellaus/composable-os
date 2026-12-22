// A comment's picture as a file the agent opens (stage 105, ADR 0834 amended 2026-12-16): the host's
// `file.read`, which answers an agent on a test environment only (local development, a staging
// client), saved under `.cos/review/pictures/`. On a live host, or for a picture the agent may not
// read, nothing is saved and the comment shows the picture's address instead.
import type { AgentHost } from "./connection.ts";
import type { Comment } from "./format.ts";
import type { ReviewState } from "./state.ts";

export const READ_FILE = "file.read";

interface FileRead {
  id: string;
  type: string;
  base64: string;
}

/**
 * The saved file of each of these comments' pictures, by the picture's id: kept from an earlier
 * read, else read from the host now. A picture the host refuses, or that cannot be read now, is
 * left out: a picture never fails the look it comes with.
 */
export async function pictureFiles(
  host: AgentHost,
  state: ReviewState,
  comments: readonly Pick<Comment, "picture">[],
): Promise<Map<string, string>> {
  const files = new Map<string, string>();
  for (const id of new Set(comments.flatMap((c) => (c.picture ? [c.picture] : [])))) {
    const saved = state.savedPicture(id);
    if (saved) {
      files.set(id, saved);
      continue;
    }
    try {
      const read = await host.call<FileRead>(READ_FILE, { id });
      files.set(id, state.savePicture(id, read.type, Buffer.from(read.base64, "base64")));
    } catch {
      // Refused (a live host, not the agent's to read) or not reachable: the address stands in.
    }
  }
  return files;
}
