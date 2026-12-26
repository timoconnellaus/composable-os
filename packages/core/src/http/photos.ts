// The members' photo route (stage 150, ADRs 2100 and 2102): the one way a member's picture or
// private file goes in or out of the host. Framework-free, as the file route is; cos-app mounts it
// before the HTTP surface, with the caller's context it resolved from the request.
//
//   POST /api/v1/photos?use=<shared|private|profile>[&person=<per_…>]
//        the file as the body: `photo.checkUpload` first, with the size the request says, before the
//        body is read; then `photo.upload` with the bytes
//   GET  /api/v1/photos/<mfl_…>?size=<large|small>&until=…&signature=…
//        the file: an address `photo.open` gave this caller, whose session it still needs
//
// Whatever the reason a file is not sent (no such file, somebody else's address, one that lapsed, a
// record the caller may not read, a picture taken down, no session), the answer is one and the same
// not-found. Nothing sent is kept by a cache, and nothing sent can run as a page.
import { MEMBER_PICTURE_MAX_BYTES } from "@composable-os/sdk";
import { OperationError, ValidationError } from "../errors.ts";
import type { Invoker } from "../invoke.ts";
import { PHOTOS_ROUTE } from "../photos/links.ts";
import type { AnyInvocationContext } from "../pipeline.ts";
import { contentDisposition } from "../records/files.ts";
import type { MediaStore } from "../records/media.ts";
import { errorReply } from "./envelope.ts";
import { readCapped } from "./media.ts";

export function isPhotosPath(pathname: string): boolean {
  return pathname === PHOTOS_ROUTE || pathname.startsWith(`${PHOTOS_ROUTE}/`);
}

export interface PhotosRouteOptions {
  invoker: Pick<Invoker, "invokeByName">;
  /** The caller, from the request's verified session. */
  context(request: Request): Promise<AnyInvocationContext>;
  /** The bucket (members' files are kept under `photos/`). */
  store: MediaStore | undefined;
}

const ID = /^mfl_[A-Za-z0-9]{1,60}$/;

const BASE_HEADERS = {
  "cache-control": "private, no-store",
  "x-content-type-options": "nosniff",
  "referrer-policy": "no-referrer",
} as const;

function json(status: number, body: string): Response {
  return new Response(body, {
    status,
    headers: { "content-type": "application/json; charset=utf-8", ...BASE_HEADERS },
  });
}

const notServed = () =>
  json(404, JSON.stringify({ error: { code: "not_found", message: "Not found" } }));

/** Serves one request to the photo route. */
export async function handlePhotos(
  request: Request,
  options: PhotosRouteOptions,
): Promise<Response> {
  const url = new URL(request.url);
  if (url.pathname === PHOTOS_ROUTE) {
    if (request.method !== "POST") return notServed();
    try {
      return await upload(request, url, options);
    } catch (error) {
      const reply = errorReply(error, true);
      return json(reply.status, reply.body);
    }
  }
  const id = url.pathname.slice(PHOTOS_ROUTE.length + 1);
  if ((request.method !== "GET" && request.method !== "HEAD") || !ID.test(id)) return notServed();
  try {
    return await serve(request, url, id, options);
  } catch (error) {
    if (error instanceof OperationError && error.code !== "internal") return notServed();
    return json(
      500,
      JSON.stringify({ error: { code: "internal", message: "Something went wrong" } }),
    );
  }
}

async function upload(request: Request, url: URL, options: PhotosRouteOptions): Promise<Response> {
  // A browser may send it only from the host's own pages, whose session cookie it carries.
  const origin = request.headers.get("origin");
  if (origin && origin !== url.origin) {
    throw new ValidationError("Send it from the app", { httpStatus: 403 });
  }
  const input = {
    use: url.searchParams.get("use") ?? "",
    ...(url.searchParams.has("person") ? { person: url.searchParams.get("person") } : {}),
  };
  // Before the body is read: the size the request says, whose it is and the limits.
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (!Number.isFinite(declared) || declared < 0) {
    throw new ValidationError("The size of the file is not a number", { reason: "size" });
  }
  const ctx = await options.context(request);
  await options.invoker.invokeByName("photo.checkUpload", { ...input, bytes: declared }, ctx);
  const bytes = await readCapped(request, MEMBER_PICTURE_MAX_BYTES);
  // Fewer bytes than were promised: the phone lost its signal halfway. Nothing is kept of it.
  if (declared && bytes.byteLength !== declared) {
    throw new ValidationError("Your photo didn't all arrive. Try again.", { reason: "cut_off" });
  }
  const result = await options.invoker.invokeByName("photo.upload", input, {
    ...ctx,
    ...(options.store ? { media: options.store } : {}),
    upload: { bytes },
  } as AnyInvocationContext);
  return json(200, JSON.stringify({ data: result }));
}

async function serve(
  request: Request,
  url: URL,
  id: string,
  options: PhotosRouteOptions,
): Promise<Response> {
  const ctx = await options.context(request);
  const answer = (await options.invoker.invokeByName(
    "photo.serve",
    {
      id,
      size: url.searchParams.get("size"),
      until: Number(url.searchParams.get("until")),
      signature: url.searchParams.get("signature"),
    },
    ctx,
  )) as { key: string; type: "image/jpeg" | "application/pdf" };
  const object = await options.store?.get(answer.key);
  if (!object) return notServed();
  const pdf = answer.type === "application/pdf";
  return new Response(request.method === "HEAD" ? null : object.body, {
    status: 200,
    headers: {
      ...BASE_HEADERS,
      "content-type": answer.type,
      "content-length": String(object.size),
      // A PDF is saved, never shown in a page; a picture is shown, never run.
      "content-disposition": pdf
        ? contentDisposition("attachment", "file.pdf")
        : contentDisposition("inline", "photo.jpg"),
      "content-security-policy": "default-src 'none'; sandbox",
      "cross-origin-resource-policy": "same-origin",
    },
  });
}
