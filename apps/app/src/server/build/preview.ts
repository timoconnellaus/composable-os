// The builder's preview hostname (stage 87 step 2, ADR 1091): the client's app on its draft's copy,
// in a frame on Build, at `<id>-preview.<domain>` (a single-client deployment's
// `COS_PREVIEW_ORIGIN`). The entry has already chosen the draft scope by the address alone; this
// signs the frame in, and refuses everything without a ticket.
//
//   GET /__preview/enter?ticket=…&to=/path   a ticket from `build.preview` (on the staff hostname)
//                                            becomes this hostname's own cookie, then the page
//   anything else                            only with that cookie, as the ticket's viewer
//
// - Owner and Staff are staff accounts in the copy (the admin's own; the sample staff member):
//   the app is served as for them, and nothing else signs in here (no live session, no support
//   grant: `previewPrincipal` is the only identity a draft scope has).
// - Customer is the sample customer: the customer pages the host serves for the business. None is
//   served from this app yet (stage 84's hosted pages), so it sees that said.
// - The page may be framed by the client's staff address only (`frame-ancestors`).
import type { Principal } from "@composable-os/auth";
import { hostOnlyCookies } from "@composable-os/auth";
import { type PreviewTicket, previewTicketKey, verifyPreviewTicket } from "@composable-os/core";
import { type CrmDb, createCrmDb } from "@composable-os/db";
import { isDraftScope } from "@composable-os/db/client-draft";
import { readCookie } from "../support.ts";

/** Where a frame signs in with its ticket. */
export const PREVIEW_ENTER_PATH = "/__preview/enter";

/** What the preview reads of a draft scope's environment. */
export interface PreviewEnv {
  DB: D1Database | CrmDb;
  BETTER_AUTH_SECRET?: string;
  /** The client's id on a host of many clients; absent on a single client. */
  COS_CLIENT_ID?: string;
  /** The client's staff address: the one page that may frame the preview. */
  BETTER_AUTH_URL?: string;
  APP_ORIGIN?: string;
}

/** The preview cookie's name: `__Host-` prefixed on a host of many clients (ADR 0616). */
export function previewCookieName(env: object): string {
  return hostOnlyCookies(env) ? "__Host-cos-preview" : "cos-preview";
}

/** The ticket a request carries in its preview cookie, verified; null when it has none. */
export async function previewTicketOf(
  request: Request,
  env: PreviewEnv,
  now = Date.now(),
): Promise<PreviewTicket | null> {
  if (!env.BETTER_AUTH_SECRET) return null;
  const ticket = readCookie(request, previewCookieName(env));
  if (!ticket) return null;
  const key = await previewTicketKey(env.BETTER_AUTH_SECRET);
  return verifyPreviewTicket(key, ticket, env.COS_CLIENT_ID ?? "", now);
}

/**
 * The staff account a preview request is made as (Owner or Staff), from its ticket, or null. Only
 * in a draft scope: anywhere else it answers null, and the preview cookie is never read.
 */
export async function previewPrincipal(
  request: Request,
  env: PreviewEnv,
): Promise<Principal | null> {
  if (!isDraftScope(env)) return null;
  const ticket = await previewTicketOf(request, env);
  if (!ticket || ticket.w === "customer") return null;
  const user = await createCrmDb(env.DB)
    .query.selectFrom("core_user")
    .select(["id", "email", "name", "role"])
    .where("id", "=", ticket.u)
    .where("kind", "=", "human")
    .where("deactivated_at", "is", null)
    .executeTakeFirst();
  return user ? { userId: user.id, email: user.email, name: user.name, roles: [user.role] } : null;
}

const PLAIN = { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" };

function page(title: string, text: string, status: number): Response {
  return new Response(
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title}</title></head><body style="font-family:system-ui,sans-serif;max-width:32rem;margin:4rem auto;padding:0 1rem"><h1>${title}</h1><p>${text}</p></body></html>`,
    { status, headers: PLAIN },
  );
}

/** A path on this hostname to go to after signing in: same-origin and absolute, else `/`. */
function landing(to: string | null): string {
  if (!to?.startsWith("/") || to.startsWith("//") || to.startsWith("/\\")) return "/";
  return to;
}

/**
 * The one page that may frame the preview: the Build page the ticket was made for (signed into
 * it), else the client's staff address.
 */
function framer(env: PreviewEnv, ticket?: PreviewTicket | null): string | null {
  for (const value of [ticket?.f, env.BETTER_AUTH_URL, env.APP_ORIGIN]) {
    try {
      if (value) return new URL(value).origin;
    } catch {}
  }
  return null;
}

/** `response` framed only by the client's Build page. */
function framedByBuild(
  response: Response,
  env: PreviewEnv,
  ticket?: PreviewTicket | null,
): Response {
  const out = new Response(response.body, response);
  const origin = framer(env, ticket);
  if (!out.headers.has("content-security-policy")) {
    out.headers.set("content-security-policy", `frame-ancestors ${origin ?? "'none'"}`);
  }
  out.headers.delete("x-frame-options");
  return out;
}

/**
 * A request on the preview hostname, in the draft scope: the ticket's entry, a refusal without
 * one, the customer's page, or the app as the ticket's viewer (`serve`).
 */
export async function previewFetch(
  request: Request,
  env: PreviewEnv,
  serve: () => Response | Promise<Response>,
): Promise<Response> {
  if (!isDraftScope(env)) return new Response("Not found", { status: 404 });
  const url = new URL(request.url);
  if (url.pathname === PREVIEW_ENTER_PATH) {
    if (request.method !== "GET") return new Response("Use GET", { status: 405 });
    const ticket = url.searchParams.get("ticket");
    const key = env.BETTER_AUTH_SECRET ? await previewTicketKey(env.BETTER_AUTH_SECRET) : null;
    const good =
      key && (await verifyPreviewTicket(key, ticket, env.COS_CLIENT_ID ?? "", Date.now()));
    if (!good || !ticket) return framedByBuild(refused(), env);
    const maxAge = Math.max(1, Math.floor((good.e - Date.now()) / 1000));
    return framedByBuild(
      new Response(null, {
        status: 302,
        headers: {
          location: landing(url.searchParams.get("to")),
          "cache-control": "no-store",
          // The frame is on Build's page: sent in that frame (SameSite=None, so Secure), held
          // apart per top-level site where a browser partitions frames' cookies.
          "set-cookie": `${previewCookieName(env)}=${ticket}; Path=/; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=None; Partitioned`,
        },
      }),
      env,
      good,
    );
  }
  const ticket = await previewTicketOf(request, env);
  if (!ticket) return framedByBuild(refused(), env);
  if (ticket.w === "customer" && !url.pathname.startsWith("/api/")) {
    return framedByBuild(
      page(
        "Nothing your customers see yet",
        "When your business has pages its customers use, they show here as a customer sees them.",
        200,
      ),
      env,
      ticket,
    );
  }
  return framedByBuild(await serve(), env, ticket);
}

function refused(): Response {
  return page(
    "Open the preview from Build",
    "This preview opens from Build, signed in for you.",
    401,
  );
}
