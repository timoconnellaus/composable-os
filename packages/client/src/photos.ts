// Members' photos and private files for an app (stage 150, ADRs 2100 to 2102): the headless entry
// the phone parts share. Sending one with how far it has got, the addresses of the ones the person
// may see, taking one down and deleting one. No markup and no rules: the type, the size, the limits
// and who may see what are the host's, which checks them all again.
//
// An address is for the signed-in person alone and stops working in minutes, so a picture is asked
// for with their session's headers (`usePhotos` gives both) and nothing here is kept on the phone.
import { say } from "@composable-os/sdk/messages";
import { readEnvelope } from "./client.ts";
import { ApiError, NetworkError } from "./errors.ts";
import { type ClientHolding, type PackClient, packHooks, type UseMutation } from "./hooks.ts";
import type { ResponseLike } from "./types.ts";

/** Where a member's files are sent to (`POST ?use=&person=`). */
export const PHOTOS_PATH = "/api/v1/photos";
/** The most a picture may be as it is sent; the host says so too. */
export const PHOTO_MAX_BYTES = 15 * 1024 * 1024;

/** What a file is for: seen with the record it is on, the person's and named staff's, or their face. */
export type PhotoUse = "shared" | "private" | "profile";

/** One file the person may see now, as the host answers it. */
export interface OpenPhoto {
  id: string;
  type: "image/jpeg" | "application/pdf";
  width: number | null;
  height: number | null;
  url: string;
  smallUrl: string | null;
  until: string;
}

/** The operations this entry calls, as the generated client types them. */
export type PhotosOperations = {
  "photo.checkUpload": {
    kind: "query";
    input: { use: PhotoUse; person?: string; bytes: number };
    output: { ok: true };
  };
  "photo.open": { kind: "query"; input: { ids: string[] }; output: { items: OpenPhoto[] } };
  "photo.delete": { kind: "mutation"; input: { id: string }; output: { id: string } };
  "photo.takeDown": {
    kind: "mutation";
    input: { id: string };
    output: { id: string; hidden: boolean };
  };
  "photo.profile.get": {
    kind: "query";
    input: { people?: string[] };
    output: { items: (OpenPhoto & { person: string })[] };
  };
  "photo.profile.remove": {
    kind: "mutation";
    input: { person?: string };
    output: { person: string };
  };
};

export type PhotosClient = PackClient<PhotosOperations>;

/** How an app reaches the host for the bytes: the client's `baseUrl` and its session's headers. */
export interface PhotosHost {
  baseUrl: string;
  /** The session's headers (`tokenSession().headers`). A page on the host's own site has none. */
  headers?: () => Promise<Record<string, string>> | Record<string, string>;
}

// --- Sending -------------------------------------------------------------------------------------

/** A file to send: where it is on the phone (`uri`), or the file itself (`body`). */
export interface PhotoToSend {
  uri?: string;
  body?: unknown;
  name?: string;
  type?: string;
  /** Its size, when the phone knows it: one too big is then refused before it is sent. */
  bytes?: number;
}

export interface SendPhotoOptions {
  use: PhotoUse;
  /** Whose it is, when it is not the person's own: a child linked to them. */
  person?: string;
  /** How much of it has gone, 0 to 1. */
  onProgress?: (part: number) => void;
  /** Stops it (an `AbortController`'s signal): the host keeps nothing of one cut off. */
  signal?: AbortSignalLike;
}

export interface AbortSignalLike {
  readonly aborted: boolean;
  addEventListener(type: "abort", listener: () => void): void;
  removeEventListener(type: "abort", listener: () => void): void;
}

export interface SentPhoto {
  id: string;
  use: PhotoUse;
  type: "image/jpeg" | "application/pdf";
  width: number | null;
  height: number | null;
}

/** Sends one body and says how much has gone: `sendWithProgress` unless an app passes its own. */
export type SendBody = (
  url: string,
  init: {
    headers: Record<string, string>;
    body: unknown;
    onProgress?: ((part: number) => void) | undefined;
    signal?: AbortSignalLike | undefined;
  },
) => Promise<ResponseLike>;

interface Xhr {
  open(method: string, url: string): void;
  setRequestHeader(name: string, value: string): void;
  getResponseHeader(name: string): string | null;
  send(body: unknown): void;
  abort(): void;
  readonly status: number;
  readonly responseText: string;
  onload: (() => void) | null;
  onerror: (() => void) | null;
  onabort: (() => void) | null;
  ontimeout: (() => void) | null;
  timeout: number;
  readonly upload?: {
    onprogress:
      | ((event: { lengthComputable: boolean; loaded: number; total: number }) => void)
      | null;
  };
}

/** The longest one file may take: past it the person is asked to try again. */
const SEND_TIMEOUT_MS = 3 * 60_000;

/**
 * Sends with the platform's `XMLHttpRequest`, which a browser and React Native both have: `fetch`
 * does not say how much of a body has gone.
 */
export const sendWithProgress: SendBody = (url, init) =>
  new Promise((resolve, reject) => {
    const Request = (globalThis as { XMLHttpRequest?: new () => Xhr }).XMLHttpRequest;
    if (!Request) {
      reject(new Error("No XMLHttpRequest here: pass send to createPhotoUpload"));
      return;
    }
    const request = new Request();
    const stop = () => request.abort();
    const done = (finish: () => void) => {
      init.signal?.removeEventListener("abort", stop);
      finish();
    };
    const lost = () => done(() => reject(new Error("The file did not get through")));
    request.open("POST", url);
    request.timeout = SEND_TIMEOUT_MS;
    for (const [name, value] of Object.entries(init.headers)) {
      request.setRequestHeader(name, value);
    }
    if (request.upload && init.onProgress) {
      request.upload.onprogress = (event) => {
        if (event.lengthComputable && event.total > 0) {
          init.onProgress?.(Math.min(1, event.loaded / event.total));
        }
      };
    }
    request.onload = () =>
      done(() =>
        resolve({
          status: request.status,
          headers: { get: (name) => request.getResponseHeader(name) },
          text: async () => request.responseText,
        }),
      );
    request.onerror = lost;
    request.ontimeout = lost;
    request.onabort = lost;
    if (init.signal?.aborted) {
      lost();
      return;
    }
    init.signal?.addEventListener("abort", stop);
    request.send(init.body);
  });

/**
 * Makes the function a screen calls to send one photo or file; it answers the waiting file's id,
 * for the record's field. The host is asked first whether it may be sent, so one it would refuse
 * costs the person none of their data. Not sent again here: the screen offers "Try again".
 */
export function createPhotoUpload(
  client: ClientHolding & { readonly operations: { readonly "photo.checkUpload": unknown } },
  host: PhotosHost,
  send: SendBody = sendWithProgress,
) {
  // The generated client's `query` is typed over all its operations; this reads only its own.
  const api = client as unknown as PhotosClient;
  const base = host.baseUrl.replace(/\/+$/, "");
  return async function sendPhoto(
    file: PhotoToSend,
    options: SendPhotoOptions,
  ): Promise<SentPhoto> {
    const { use, person, onProgress, signal } = options;
    const about = { use, ...(person ? { person } : {}) };
    // Through the session's own fetch, which also renews a token this phone's clock thinks good.
    await api.query("photo.checkUpload", { ...about, bytes: file.bytes ?? 0 }).queryFn();
    const query = `use=${use}${person ? `&person=${encodeURIComponent(person)}` : ""}`;
    let response: ResponseLike;
    try {
      response = await send(`${base}${PHOTOS_PATH}?${query}`, {
        headers: {
          "content-type": file.type ?? "application/octet-stream",
          ...(await host.headers?.()),
        },
        // React Native reads a file from where it is on the phone when the body names it.
        body: file.body ?? { uri: file.uri, type: file.type, name: file.name },
        onProgress,
        signal,
      });
    } catch (error) {
      throw new NetworkError("The photo did not reach the host", error);
    }
    return (await readEnvelope(response)).data as SentPhoto;
  };
}

export type PhotoUpload = ReturnType<typeof createPhotoUpload>;

/** Whether sending the same file again could work: it did not get through, or the host was busy. */
export function photoMayRetry(error: unknown): boolean {
  if (error instanceof NetworkError) return true;
  if (!(error instanceof ApiError)) return false;
  const reason = (error.details as { reason?: unknown } | undefined)?.reason;
  return error.status >= 500 || error.status === 429 || reason === "cut_off";
}

/** The reasons the host gives in words meant for the person who sent it. */
const SAID = new Set([
  "too_large",
  "too_many_pixels",
  "type",
  "day_full",
  "person_full",
  "storage_full",
  "busy",
  "not_stored",
  "cut_off",
]);

/** What to tell the person whose photo did not go. */
export function photoErrorWords(error: unknown): string {
  if (error instanceof NetworkError) {
    return say("Your photo hasn't been sent. Check your signal and try again.");
  }
  if (error instanceof ApiError) {
    const details = error.details as { reason?: unknown; rule?: unknown } | undefined;
    if (SAID.has(String(details?.reason)) || details?.rule === "child_no_sharing") {
      return error.message;
    }
  }
  return say("Your photo wasn't added. Try again in a moment.");
}

// --- Seeing --------------------------------------------------------------------------------------

/** A picture's source, as React Native's `Image` takes it: where it is and the session's headers. */
export interface PhotoSource {
  uri: string;
  headers?: Record<string, string>;
}

/** A file the person may see, ready to draw. */
export interface ShownPhoto {
  id: string;
  type: "image/jpeg" | "application/pdf";
  width: number | null;
  height: number | null;
  large: PhotoSource;
  /** At most 400 wide, for a list; the large one for a file with no small size. */
  small: PhotoSource;
}

/** Asked for again after this long: an address lapses a minute later. */
const FRESH_MS = 4 * 60_000;

/** The app's `useQuery`, as far as these hooks use it. */
export type PhotosUseQuery = <T>(options: {
  queryKey: readonly unknown[];
  queryFn: () => Promise<T>;
  enabled?: boolean;
  staleTime?: number;
  gcTime?: number;
}) => { data: T | undefined; isPending: boolean; error: unknown; refetch?: () => unknown };

/** Which operations each hook calls. */
export const PHOTOS_HOOKS_CALL = {
  usePhotos: ["photo.open"],
  useDeletePhoto: ["photo.delete"],
  useTakePhotoDown: ["photo.takeDown"],
  useProfilePhotos: ["photo.profile.get"],
  useRemoveProfilePhoto: ["photo.profile.remove"],
} as const;

/**
 * Hooks for a React or React Native app: `createPhotosHooks({ useQuery, useMutation }, api, host)`,
 * with the signed-in person's generated client. The hooks it cannot back are not there.
 */
export function createPhotosHooks<C extends ClientHolding>(
  react: { useQuery: PhotosUseQuery; useMutation: UseMutation },
  client: C,
  host: PhotosHost,
) {
  return packHooks(client, PHOTOS_HOOKS_CALL, (api: PhotosClient) =>
    allPhotosHooks(react, api, host),
  );
}

function allPhotosHooks(
  { useQuery, useMutation }: { useQuery: PhotosUseQuery; useMutation: UseMutation },
  api: PhotosClient,
  host: PhotosHost,
) {
  const base = host.baseUrl.replace(/\/+$/, "");
  /** The answer's addresses, each with the headers it is asked for with. */
  const shown = async <T extends OpenPhoto>(items: T[]): Promise<(T & ShownPhoto)[]> => {
    const headers = await host.headers?.();
    const source = (path: string): PhotoSource => ({
      uri: `${base}${path}`,
      ...(headers ? { headers } : {}),
    });
    return items.map((item) => ({
      ...item,
      large: source(item.url),
      small: source(item.smallUrl ?? item.url),
    }));
  };
  return {
    /**
     * The files the person may see now, by id: one they may not, or one taken down, is not there.
     * Give a list's together (at most 50). `refetch` when one does not load: its address lapsed.
     */
    usePhotos(ids: readonly string[]) {
      const call = api.query("photo.open", { ids: [...ids] });
      return useQuery({
        queryKey: call.queryKey,
        queryFn: async () =>
          new Map((await shown((await call.queryFn()).items)).map((photo) => [photo.id, photo])),
        enabled: ids.length > 0,
        staleTime: FRESH_MS,
        gcTime: FRESH_MS,
      });
    },
    /** Delete one of the person's own for good. */
    useDeletePhoto() {
      return useMutation(api.mutation("photo.delete"));
    },
    /** "I'm in this photo, take it down": hidden from everyone, and staff check it. */
    useTakePhotoDown() {
      return useMutation(api.mutation("photo.takeDown"));
    },
    /** Profile pictures of people the person may see, by person; with none named, their own. */
    useProfilePhotos(people?: readonly string[]) {
      const call = api.query("photo.profile.get", people ? { people: [...people] } : {});
      return useQuery({
        queryKey: call.queryKey,
        queryFn: async () =>
          new Map(
            (await shown((await call.queryFn()).items)).map((photo) => [photo.person, photo]),
          ),
        enabled: people === undefined || people.length > 0,
        staleTime: FRESH_MS,
        gcTime: FRESH_MS,
      });
    },
    /** Delete the person's own profile picture, or a linked child's. */
    useRemoveProfilePhoto() {
      return useMutation(api.mutation("photo.profile.remove"));
    },
  };
}

type AllPhotosHooks = ReturnType<typeof allPhotosHooks>;
/** Every hook, for a block to pick the ones it calls. */
export type PhotosHooks = AllPhotosHooks;
