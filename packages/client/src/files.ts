// Sending a record file from a staff app (ADR 0834): a photo taken on a phone, say. The
// bytes go to the host's file route, never through an operation's input, and what comes back is
// the file's id, waiting to be attached: the screen then calls the tool that attaches it to its
// record. The host checks the type from the bytes, the size and who is asking; nothing here does.
//
// Not retried here: a file sent twice is two waiting files, and a file never attached is cleared
// by the host. The screen that asked decides whether to send again.
import { readEnvelope } from "./client.ts";
import { NetworkError } from "./errors.ts";
import type { ResponseLike } from "./types.ts";

/** The host's file route (`POST /api/files?name=`). */
export const FILE_UPLOAD_PATH = "/api/files";

/**
 * `fetch` with a body that is the file itself: a Blob, an ArrayBuffer or bytes, as the platform's
 * own `fetch` takes them (a browser's, React Native's).
 */
export type UploadFetch = (
  url: string,
  init: { method: string; headers: Record<string, string>; body: unknown },
) => Promise<ResponseLike>;

export interface FileUploadOptions {
  /** The host, as the client's `baseUrl`. */
  baseUrl: string;
  /** Default: the global `fetch`. */
  fetch?: UploadFetch;
  /** Headers for the call: the session's bearer token. May be async. */
  headers?: () => Record<string, string> | Promise<Record<string, string>>;
}

export interface FileToUpload {
  /** The file's name, e.g. `photo.jpg`. The host keeps its own name for it. */
  name: string;
  /** The file itself. */
  body: unknown;
  /** Its type, e.g. `image/jpeg`. The host decides the type from the bytes, whatever this says. */
  type?: string;
}

/** What the host says about a file it took (`file.upload`). */
export interface UploadedFile {
  id: string;
  type: string;
  bytes: number;
}

/** Makes the function a screen calls to send one file; it answers the file's id. */
export function createFileUpload(options: FileUploadOptions) {
  const base = options.baseUrl.replace(/\/+$/, "");
  return async function uploadFile(file: FileToUpload): Promise<UploadedFile> {
    const fetcher =
      options.fetch ?? ((globalThis as { fetch?: UploadFetch }).fetch as UploadFetch | undefined);
    if (!fetcher) throw new Error("No global fetch: pass fetch to createFileUpload");
    const headers = {
      "content-type": file.type ?? "application/octet-stream",
      ...(await options.headers?.()),
    };
    let response: ResponseLike;
    try {
      response = await fetcher(`${base}${FILE_UPLOAD_PATH}?name=${encodeURIComponent(file.name)}`, {
        method: "POST",
        headers,
        body: file.body,
      });
    } catch (error) {
      throw new NetworkError("Could not reach the host to send the file", error);
    }
    return (await readEnvelope(response)).data as UploadedFile;
  };
}

export type FileUpload = ReturnType<typeof createFileUpload>;
