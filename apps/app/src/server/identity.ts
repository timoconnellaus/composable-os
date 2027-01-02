// Identity enforcement for every request. The TanStack Start request middleware (src/start.ts)
// calls `authorize()` for every route and server function; this module stays framework-free so it
// can be tested directly in workerd.
import { createIdentityProvider, type IdentityEnv, type Principal } from "@composable-os/auth";
import type { CrmDb } from "@composable-os/db";
import { isDraftScope } from "@composable-os/db/client-draft";
import { type PreviewEnv, previewPrincipal } from "./build/preview.ts";
import { staffCookieAllowed } from "./staff-origin.ts";
import { type SupportEnv, supportPrincipal } from "./support.ts";

/** Paths anyone may load. Everything else needs a Principal. */
// /buy: the host's plain checkout start (stage 25), for buyers who have no account.
// /blocks: a pack's web block mounted on its own (stage 41), in development only (a production
// build mounts nothing there); the block's calls go to /api/v1/op as whoever the cookie says.
const DEV = (import.meta as { env?: { DEV?: boolean } }).env?.DEV === true;
// /desk, /enrol: the enrolled tablet's pages (stage 44 step 6, ADR 0649), which the Worker routes
// here only from the desk origin (server.ts answers them as not found on the staff origin); they
// take no sign-in, and their calls go to the desk origin's own handler. /accept: the page handed
// to a customer on the business's phone (stage 39 step 4, ADR 0753), on the desk origin only too.
// /screen: a screen's page, the TV on the wall (stage 83 step 4, ADR 1032), on the desk origin too.
const PUBLIC_PATHS = new Set([
  "/sign-in",
  "/api/health",
  "/buy",
  "/desk",
  "/enrol",
  "/accept",
  "/screen",
]);
const DEV_PUBLIC_PATHS = new Set(["/blocks"]);
// /gatekeeper/: OAuth redirects, connect pages and provider pushes (stage 6a); each gatekeeper
// authenticates its own routes with nonces and signatures. /order/: a guest's order page, opened
// by the order's token (stage 25); the page shows nothing without it. /quote/ and /invoice/: the
// customer's page for one quote or invoice, opened by its emailed link's token (stage 35 step 8,
// ADR 1640), and as empty without it. /sign/: where a parent or guardian signs for a child, opened
// the same way (stage 163, ADR 2232). /waiver/: where a guest signs before they come, by the link
// staff emailed (ADR 2381) or the one to a place booked for them (stage 183, ADR 2433). /guest/: the
// page of somebody a member brings, by the link of that one visit (stage 181, ADR 2412).
// /friend/: where a friend says who they are, from a member's link (stage 189, ADR 2490): it shows a
// first name and the offer, and takes details without saying whether they are known.
const PUBLIC_PREFIXES = [
  "/api/auth/",
  "/gatekeeper/",
  "/order/",
  "/quote/",
  "/invoice/",
  "/sign/",
  "/waiver/",
  "/guest/",
  "/friend/",
];

/**
 * Server functions callable without a Principal live in files named `*.public.ts`. Every other
 * server function is denied to anonymous callers, so a new one is private by default. The rule is
 * applied by `refusesAnonymous`, in the middleware every server function runs (start.ts): the
 * request middleware is not told which function a request names (TanStack Start 1.169 never sets
 * `serverFnMeta` there, whatever its types say), so it cannot judge a function by its file.
 */
const PUBLIC_SERVER_FN_FILE = /\.public\.tsx?$/;

export interface RequestKind {
  handlerType: "serverFn" | "router";
}

export type AuthorizeResult =
  | { ok: true; principal: Principal | null }
  | { ok: false; response: Response };

/** `dev`: whether this is a development server (Vite's), where `/blocks` is open too. */
export function isPublicPath(pathname: string, dev = DEV): boolean {
  return (
    PUBLIC_PATHS.has(pathname) ||
    (dev && DEV_PUBLIC_PATHS.has(pathname)) ||
    PUBLIC_PREFIXES.some((prefix) => pathname.startsWith(prefix))
  );
}

export async function authorize(
  request: Request,
  env: IdentityEnv & Pick<SupportEnv, "COS_SUPPORT_PUBLIC_KEY">,
  kind: RequestKind,
): Promise<AuthorizeResult> {
  // Hosted support access (ADR 0212): a valid `cos_support` cookie for a grant that is still
  // approved and unexpired makes the request the grant's support user. Anything else about the
  // cookie is ignored.
  const url = new URL(request.url);
  // A draft scope (the builder's preview, stage 87 step 2): its ticket's viewer and nothing else.
  // No live session, support grant or sign-in page reaches it.
  if (isDraftScope(env)) {
    const viewer = await previewPrincipal(request, env as unknown as PreviewEnv);
    if (viewer) return { ok: true, principal: viewer };
    if (kind.handlerType === "serverFn") return { ok: true, principal: null };
    return { ok: false, response: unauthorized() };
  }
  const support = await supportPrincipal(request, env);
  const provider = createIdentityProvider(env);
  let principal = support ?? (await provider.resolve(request));
  // A staff cookie is used only from the host's own pages (staff-origin.ts, stage 47): a page is
  // opened from anywhere, but a server function, an /api/* route or the socket only from here. A
  // public page (a gatekeeper's callback, /buy) asked from elsewhere is served as to anyone.
  if (principal && !staffCookieAllowed(request)) {
    const publicPage =
      kind.handlerType === "router" &&
      isPublicPath(url.pathname) &&
      !url.pathname.startsWith("/api/");
    if (!publicPage) return { ok: false, response: forbidden() };
    principal = null;
  }
  if (principal) {
    if (support) return { ok: true, principal };
    // Server functions are judged by `refusesFixedRole` in their own middleware (start.ts): only
    // there is the function's file known.
    if (kind.handlerType === "router" && !packRoleMayReach(url.pathname)) {
      if (await holdsPackRole(env.DB, principal)) return { ok: false, response: forbidden() };
    }
    return { ok: true, principal };
  }

  // An anonymous server function call goes on with no Principal, and the function's own
  // middleware (start.ts) refuses it unless its file is `*.public.ts` (`refusesAnonymous`).
  if (kind.handlerType === "serverFn") return { ok: true, principal: null };
  if (isPublicPath(url.pathname)) return { ok: true, principal: null };
  if (url.pathname.startsWith("/api/")) return { ok: false, response: unauthorized() };

  if (provider.signInPath) {
    const target = new URL(provider.signInPath, url);
    target.searchParams.set("redirect", url.pathname + url.search);
    return { ok: false, response: Response.redirect(target.toString(), 302) };
  }
  // A provider with no sign-in page of its own: never serve a request it did not admit.
  return { ok: false, response: unauthorized() };
}

/**
 * What an account holding a pack role (a coach, the door, a rostered cleaner; ADR 0436) may reach
 * besides the admin's pages, whose layout shows it only its screens (stage 47, ADR 0660): its
 * session (`session.public.ts`), operations (`call-operation.ts`, which the pipeline holds to the
 * role: its tools, its reads and `screens.mine`), sign-in and sign-out (`/api/auth/*`) and the
 * health check. Every other server function and `/api/*` route (the assistant's, system status, the
 * hello workflow) is refused before its handler runs: routes here, server functions by
 * `refusesFixedRole` in the middleware every server function runs (start.ts).
 */
const PACK_ROLE_SERVER_FN = /(?:^|\/)src\/server\/(?:session\.public|call-operation)\.ts$/;
const PACK_ROLE_API = ["/api/auth/", "/api/health"];

/** Whether a pack-role account may reach this path (pages yes; of `/api/*`, the short list). */
export function packRoleMayReach(pathname: string): boolean {
  if (pathname.startsWith("/api/")) return PACK_ROLE_API.some((p) => pathname.startsWith(p));
  return true;
}

/** Whether a pack-role account may call the server functions of this file (src-relative path). */
export function packRoleMayCallServerFn(filename: string | undefined): boolean {
  return PACK_ROLE_SERVER_FN.test(filename ?? "");
}

/**
 * Whether to refuse this server function to the signed-in account: it holds a pack role and the
 * function is not one it may call. One read, only for a function outside the short list.
 */
export async function refusesFixedRole(
  env: { DB: CrmDb },
  principal: Principal | null,
  filename: string | undefined,
): Promise<boolean> {
  if (!principal || packRoleMayCallServerFn(filename)) return false;
  return holdsPackRole(env.DB, principal);
}

/**
 * Whether to refuse this server function to a caller with no Principal: its file (TanStack Start's
 * `serverFnMeta.filename`, src-relative) is not `*.public.ts`. A function whose file is not known
 * is refused, so the rule fails closed.
 */
export function refusesAnonymous(principal: Principal | null, filename: string | undefined) {
  return !principal && !PUBLIC_SERVER_FN_FILE.test(filename ?? "");
}

/** Whether the signed-in account holds a pack role. */
async function holdsPackRole(db: CrmDb, principal: Principal): Promise<boolean> {
  // By id first, one row of the primary key; the OR with lower(email) reads the whole table.
  const byId = await db.query
    .selectFrom("core_user")
    .select("pack_role")
    .where("id", "=", principal.userId)
    .where("kind", "=", "human")
    .executeTakeFirst();
  if (byId) return Boolean(byId.pack_role);
  const email = principal.email.trim().toLowerCase();
  const row = await db.query
    .selectFrom("core_user")
    .select("pack_role")
    .where("kind", "=", "human")
    .where((eb) =>
      eb.or([eb("id", "=", principal.userId), eb(eb.fn("lower", ["email"]), "=", email)]),
    )
    .orderBy((eb) => eb.case().when("id", "=", principal.userId).then(0).else(1).end())
    .limit(1)
    .executeTakeFirst();
  return Boolean(row?.pack_role);
}

function forbidden(): Response {
  return Response.json({ error: "forbidden" }, { status: 403 });
}

/** The answer a request with no Principal gets where it needs one. */
export function unauthorized(): Response {
  return Response.json({ error: "unauthorized" }, { status: 401 });
}
