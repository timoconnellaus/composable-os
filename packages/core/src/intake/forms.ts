// The form side of the public-write door (stage 29 step 2, ADR 0720): the questions a business
// saves are checked on every write, and the door finds a form only while it takes answers from
// the caller.

import { jsonColumn } from "@composable-os/db";
import { type Questions, SLUG_MAX, SLUG_RE } from "@composable-os/sdk";
import { NotFoundError } from "../errors.ts";
import { getObject } from "../fields/index.ts";
import type { HandlerContext } from "../operation.ts";
import { loadRecord } from "../operations/record.ts";
import { liveContent } from "../records/publish.ts";
import { orgReader } from "../visibility/index.ts";
import { listVisible } from "../visibility/records.ts";
import {
  type DestinationObject,
  destinationObjectOf,
  type FormObject,
  formObjectOf,
  isTrue,
  type SubmissionObject,
  submissionObjectOf,
} from "./declared.ts";

/** A form the door found, as it takes answers now. */
export interface OpenForm {
  object: FormObject;
  submission: SubmissionObject;
  id: string;
  /** The working copy's values (its state, dates, cap and who is told: not versioned). */
  values: Record<string, unknown>;
  /** The published version answered, and its questions. */
  version: number;
  questions: Questions;
  /** The rest of the published content (a title, a thank-you), for the client to draw. */
  content: Record<string, unknown>;
  anonymous: boolean;
  answeredBy: string | null;
  destination: DestinationObject | null;
}

/** Who is asking, for "open to this caller": the public, a signed-in customer, or staff. */
export type Asker = "public" | "customer" | "staff";

/**
 * The id of the live form of `objectName` whose address is `slug` (a form object with
 * `publishable.slug`), or the form an old address of it points to (a slug changed after
 * publishing keeps its old one as a redirect), or not found: the same answer as `openForm` gives, so an address tells a
 * caller nothing a closed or unpublished form would not. Whether it takes answers is `openForm`'s.
 */
export async function formIdBySlug(
  ctx: Pick<HandlerContext, "db">,
  objectName: string,
  slug: string,
): Promise<string> {
  const object = formObjectOf(getObject(objectName));
  const notFound = () => new NotFoundError(objectName, slug);
  const field = object?.publishable?.slug;
  if (!object || !field || slug.length > SLUG_MAX || !SLUG_RE.test(slug)) throw notFound();
  const page = await listVisible(orgReader(ctx.db), object, {
    filter: { field, op: "eq", value: slug },
    limit: 1,
  });
  const id = page.items[0]?.id;
  if (id) return id;
  // An old address of a published form whose slug changed (ADR 0442): a printed QR code or a link
  // still finds the form. Whether it takes answers is openForm's, as for its address now.
  const redirect = await ctx.db
    .selectFrom("core_slug_redirect")
    .select("record_id")
    .where("object_type", "=", object.name)
    .where("slug", "=", slug)
    .executeTakeFirst();
  if (!redirect) throw notFound();
  return redirect.record_id;
}

/**
 * The form `id` of `objectName`, published and taking answers from `asker` now; otherwise not
 * found, the same answer whatever the reason (a draft, closed, unpublished, out of its dates, not
 * open to this caller, or no such form). Staff enter any published form (a phone call, paper, a
 * staff form). A `links` form takes answers only by a personal link (ADR 0723): `byLink` opens a
 * form to the holder of a live link whoever it is open to, but never a staff form or an anonymous
 * one (an anonymous form keeps no Person, so a link to one would be a lie).
 */
export async function openForm(
  ctx: Pick<HandlerContext, "db" | "now">,
  objectName: string,
  id: string,
  asker: Asker,
  options: { byLink?: boolean } = {},
): Promise<OpenForm> {
  const object = formObjectOf(getObject(objectName));
  const notFound = () => new NotFoundError(objectName, id);
  if (!object) throw notFound();
  const submission = submissionObjectOf(object);
  if (!submission) throw notFound();
  const record = await loadRecord(orgReader(ctx.db), object, id);
  if (!record) throw notFound();
  const live = await liveContent(ctx, object.name, id);
  if (!live) throw notFound();
  const open = formAsOpen(object, submission, id, record.values, live, asker, options, ctx.now);
  if (!open) throw notFound();
  return open;
}

/**
 * Whether a form with these working values and this published version takes answers from `asker`
 * now, and how: `openForm`'s judgement, with no read of its own. Null when it does not.
 */
function formAsOpen(
  object: FormObject,
  submission: SubmissionObject,
  id: string,
  values: Record<string, unknown>,
  live: { version: number; content: Record<string, unknown> },
  asker: Asker,
  options: { byLink?: boolean },
  at: string,
): OpenForm | null {
  const { intake } = object;
  const published = live.content;
  // Who may answer, anonymity and the destination are the version's, as the questions are: an
  // edit does not change how a published form treats answers until a person publishes it.
  const answeredBy =
    typeof published[intake.answeredBy] === "string"
      ? (published[intake.answeredBy] as string)
      : null;
  if (asker !== "staff") {
    const state = object.states ? values[object.states.field] : null;
    if (typeof state !== "string" || !intake.openIn.includes(state)) return null;
    const opens = intake.opensAt ? values[intake.opensAt] : null;
    const closes = intake.closesAt ? values[intake.closesAt] : null;
    const now = Date.parse(at);
    if (typeof opens === "string" && Date.parse(opens) > now) return null;
    if (typeof closes === "string" && Date.parse(closes) <= now) return null;
    const open = options.byLink
      ? answeredBy === "public" || answeredBy === "customers" || answeredBy === "links"
      : answeredBy === "public" || (answeredBy === "customers" && asker === "customer");
    if (!open) return null;
  }
  const questions = published[intake.questions] as Questions | null | undefined;
  if (!questions || !Array.isArray(questions.items)) return null;
  const anonymous = intake.anonymous ? isTrue(published[intake.anonymous]) : false;
  if (options.byLink && anonymous) return null;
  const destination =
    !anonymous && intake.destination ? destinationObjectOf(published[intake.destination]) : null;
  // What a client draws: the published content without the host's own settings.
  const settings = new Set([intake.answeredBy, intake.anonymous, intake.destination]);
  const content = Object.fromEntries(
    Object.entries(published).filter(([key]) => !settings.has(key)),
  );
  return {
    object,
    submission,
    id,
    values,
    version: live.version,
    questions,
    content,
    anonymous,
    answeredBy,
    destination,
  };
}

/** The most forms a customer's Account lists. */
const ACCOUNT_FORMS = 20;

/**
 * The forms of one form object listed in a signed-in customer's Account (`intake.account`, ADR
 * 2476) that they may answer now, by title. The working record says it is listed; `openForms`
 * judges everything else.
 */
export async function accountForms(
  ctx: Pick<HandlerContext, "db" | "now">,
  objectName: string,
): Promise<OpenForm[]> {
  const object = formObjectOf(getObject(objectName));
  const field = object?.intake.account;
  if (!object || !field) return [];
  const listed = await listVisible(orgReader(ctx.db), object, {
    filter: { field, op: "eq", value: true },
    ...(object.titleField ? { sort: { field: object.titleField, direction: "asc" as const } } : {}),
    limit: 50,
  });
  const open = await openForms(
    ctx,
    objectName,
    listed.items.map((item) => item.id),
    "customer",
  );
  return listed.items.flatMap((item) => open.get(item.id) ?? []).slice(0, ACCOUNT_FORMS);
}

/**
 * Several forms of one form object at once, as `openForm` judges each (`openForm`'s answer, by
 * id, for those that take answers): two reads whatever the number of ids (at most 50), for a list
 * that must stay bounded ("Needs your attention").
 */
export async function openForms(
  ctx: Pick<HandlerContext, "db" | "now">,
  objectName: string,
  ids: readonly string[],
  asker: Asker,
  options: { byLink?: boolean } = {},
): Promise<Map<string, OpenForm>> {
  const out = new Map<string, OpenForm>();
  const object = formObjectOf(getObject(objectName));
  const submission = object ? submissionObjectOf(object) : null;
  const wanted = [...new Set(ids)].slice(0, 50);
  if (!object || !submission || !wanted.length) return out;
  const page = await listVisible(orgReader(ctx.db), object, {
    filter: { field: "id", op: "in", value: wanted },
    limit: wanted.length,
  });
  if (!page.items.length) return out;
  const versions = await ctx.db
    .selectFrom("core_publish_version")
    .select(["record_id", "version", "content"])
    .where("object_type", "=", object.name)
    .where("current", "=", 1)
    .where(
      "record_id",
      "in",
      page.items.map((item) => item.id),
    )
    .execute();
  const live = new Map(
    versions.map((v) => [
      v.record_id,
      { version: Number(v.version), content: jsonColumn(v.content) as Record<string, unknown> },
    ]),
  );
  for (const item of page.items) {
    const version = live.get(item.id);
    if (!version) continue;
    const open = formAsOpen(
      object,
      submission,
      item.id,
      item.values,
      version,
      asker,
      options,
      ctx.now,
    );
    if (open) out.set(item.id, open);
  }
  return out;
}

/**
 * Whether a form this caller may answer now shows the media item (a form's own picture, its
 * published version's): `public` when anyone may answer one that does, `customer` when only a
 * signed-in customer may, else null. A draft, a closed form, one out of its dates, one answered by
 * personal link or by staff: null, as the door gives nobody the form.
 */
export async function onAnOpenForm(
  ctx: Pick<HandlerContext, "db" | "now">,
  mediaId: string,
  signedIn: boolean,
): Promise<Exclude<Asker, "staff"> | null> {
  const shows = await ctx.db
    .selectFrom("core_published_media")
    .select(["object_type", "record_id"])
    .distinct()
    .where("media_id", "=", mediaId)
    .execute();
  const forms = new Map<string, string[]>();
  for (const { object_type, record_id } of shows) {
    if (!formObjectOf(getObject(object_type))) continue;
    forms.set(object_type, [...(forms.get(object_type) ?? []), record_id]);
  }
  for (const asker of signedIn ? (["public", "customer"] as const) : (["public"] as const)) {
    for (const [object, ids] of forms) {
      if ((await openForms(ctx, object, ids, asker)).size) return asker;
    }
  }
  return null;
}
