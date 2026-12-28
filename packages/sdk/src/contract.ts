// The extension contract (ADR 0005, ADR 0023): one entry file whose default export is
// `defineExtension({...})`. Everything here is plain data plus tool/automation handlers, so the host
// can turn it into a JSON manifest, validate it, diff it and reconcile it to tables.
import type { z } from "zod";
import type { AcknowledgeSpec } from "./acknowledge.ts";
import type { AgesOfSpec, AgesSpec } from "./ages.ts";
import type { AgreementsSpec, HealthNotesSpec } from "./agreements.ts";
import type { AllowanceSpec } from "./allowance.ts";
import type { AutomationSpec } from "./automation.ts";
import type { BillableSpec } from "./billable.ts";
import type { BringOfSpec, BringSpec, GearSpec } from "./bring.ts";
import type { WorksAtSpec } from "./by-location.ts";
import type { CalendarEntrySpec } from "./calendar-entry.ts";
import type { CancelRuleSpec } from "./cancel-rule.ts";
import type { CapacitySpec, ClaimsSpec } from "./capacity.ts";
import type { CertificateSpec } from "./certificate.ts";
import type { ChecklistsSpec } from "./checklists.ts";
import type { CircleSpec } from "./circle.ts";
import type { DiscountSpec } from "./discount.ts";
import type { DocumentObjectNode, DocumentPathSpec, DocumentSchema } from "./document.ts";
import type { DocumentRuleSpec } from "./document-rules.ts";
import type { FieldTypeName } from "./field-types.ts";
import type { FreeFirstSpec } from "./free-first.ts";
import type { GivesSpec } from "./gives.ts";
import type { GuestsSpec } from "./guests.ts";
import type { IntakeSpec } from "./intake.ts";
import type { JourneySignalSpec } from "./journey-signals.ts";
import type { KeepsHoursSpec } from "./keeps-hours.ts";
import type { LendsSpec } from "./lends.ts";
import type { LimitsSpec } from "./limits.ts";
import type { AgreeSpec, LocatedSpec } from "./located.ts";
import type { FieldFormat } from "./manifest.ts";
import type { MeasureSpec } from "./measures.ts";
import type { MessageBlanksObjectSpec } from "./message-blanks.ts";
import type { MineSpec } from "./mine.ts";
import type { NeededSpec, NeedsSpec } from "./needs.ts";
import type { OccupiesSpec } from "./occupies.ts";
import type { PartiesSpec } from "./parties.ts";
import type { PersonRulesSpec } from "./person-rules.ts";
import type { QuotedSpec } from "./quoted.ts";
import type { RecurringScheduleSpec } from "./recurring.ts";
import type { RepeatsSpec } from "./repeats.ts";
import type { RoutineMailModule, RoutineMailSpec } from "./routine-mail.ts";
import type { SellableSpec } from "./sellable.ts";
import type { StaffedSpec } from "./staffed.ts";
import type { StatesSpec } from "./states.ts";
import type { StockMovesSpec, StockSpec } from "./stock.ts";
import type { CountedSpec, TallySpec } from "./tally.ts";
import type { TeamSpec } from "./team.ts";
import type { PackTier } from "./tier.ts";
import type { UniqueSpec } from "./unique.ts";
import type { JoinedSpec, WhoCanSpec } from "./who-can.ts";
import type { WorkedOnSpec } from "./worked-on.ts";

/** The contract version this SDK writes. The host accepts this and the previous version. */
export const CONTRACT_VERSION = 1;
/** Contract versions a host built with this SDK runs (current and previous, ADR 0005). */
export const SUPPORTED_CONTRACT_VERSIONS: readonly number[] = [CONTRACT_VERSION];

/**
 * Gatekeepers code can reach as `codemode:<gatekeeper>` host modules (stage 6a, ADR 0050): the
 * only way out to an external service. Calls go through the connections process as the caller
 * (stage 73), reads are observations and side effects are outbound actions under the approval
 * gate. A module is usable only where the host offers its gatekeeper. Slack, Slack posting, MCP,
 * ZoomInfo and web search were removed with their gatekeepers in stage 73 step 9 (ADR 1310
 * decision 29).
 */
export const GATEKEEPER_MODULES = [
  "google",
  "microsoft",
  "email",
  "email-send",
  "webhook",
  // The fake provider: development and tests only (it answers only when turned on).
  "fake",
] as const;
export type GatekeeperModuleName = (typeof GATEKEEPER_MODULES)[number];

/** Host modules an extension can ask for (ADR 0025). There is no HTTP module. */
export const HOST_MODULES = [
  "ops",
  "storage",
  "log",
  "ai",
  // Routine mail (ADR 0590): a shipped pack's declared emails, in its automations only.
  "routine-mail",
  ...GATEKEEPER_MODULES,
] as const;
export type HostModuleName = (typeof HOST_MODULES)[number];

/** Risk classes an extension tool may declare (schema and extension risks are host-only). */
export const TOOL_RISKS = ["read", "write", "bulk-write", "destructive"] as const;
export type ToolRisk = (typeof TOOL_RISKS)[number];

// ---------------------------------------------------------------------------------------------
// Fields

interface FieldBase {
  /** Label shown in the UI. */
  label: string;
  /** Help text for people and models. */
  description?: string;
  /** `timeline`: changes post a system activity on the record (ADR 0017). */
  track?: "timeline";
  /** The field's previous name. Without it a missing field is a removal (hidden, kept 30 days). */
  renamedFrom?: string;
  /** Refuse records without a value. */
  required?: boolean;
  /**
   * Maintained by the host (for example a stage behaviour's won/lost date) or by this
   * extension's own tools and automations, never written by other callers of record operations.
   * Shown, filtered and sorted like any field.
   */
  readOnly?: boolean;
  /**
   * A number people call the record by (ADR 1870): "J-1001", "J-1002". On a read-only `text` field
   * of your own object. The host gives each new record the next one, however it is made, and
   * numbers the records that are there when the field is added. Never written, by anyone. A number
   * may be left out where making a record failed. `from` is the first (1001 without one).
   */
  numbered?: { prefix?: string; from?: number };
  /**
   * The value a new record gets when none is given (ADR 0246): a text, number, boolean, date or
   * select value of the field's type. Fields of your own objects only.
   */
  default?: string | number | boolean;
  /**
   * Like `default`, but read from one of this extension's settings when the record is created,
   * so admins choose it (a lead's source). Wins over `default` when the setting has a value.
   */
  defaultSetting?: string;
  /**
   * A person's to change (ADR 0507): a write that sets it, made by the assistant, an MCP client,
   * an automation or extension code, always waits for a person's approval, as publishing does
   * (ADR 0480). A gym's booking rules.
   */
  personApproves?: boolean;
  /**
   * Its value can differ at a location (ADR 2280): the record's is the usual one, and a person may
   * give any location its own (`location.values.set`). The host reads the location's wherever a
   * rule reads this field for something held there: a class type's late cancel for a class at
   * Harbour Road. One plain value of your own object: a number, currency, boolean, select or text.
   */
  byLocation?: boolean;
  /**
   * States of the object's `states` in which the field does not change (stage 59, ADR 0865): a
   * write that changes it while the record is in one of them is refused, for every caller but the
   * extension's own tools and the host. An item's tag while it is out of service.
   */
  lockedIn?: readonly string[];
  /**
   * Words only some staff may read (stage 54, ADR 0811): on a `text` or `longText` field of an
   * object whose customer reads and writes it, one of this extension's restricted permissions
   * (`"reviews:feedback"`). The host keeps the value apart from the record, in no view, search or
   * export; staff read it only from a `humanOnly` tool naming that permission.
   */
  restricted?: string;
  /**
   * Its records move through its values, so a board groups by it (ADR 1051): a lead's status, a
   * person's lifecycle stage. A select, or a relation to one record. A state or stage field needs
   * none; a category is not one.
   */
  board?: boolean;
  /**
   * How a value reads to a person (ADR 0023, amended 2026-11-30): `timeOfDay` or `weekday` on a
   * number (`timeOfDay` also on a text holding `HH:MM`, which the host checks), `order` or
   * `record` (with `refersTo`) on a text holding an id, `region` or `postcode` (with
   * `countryField`), `address` (with `addressFields`), `web` on a url people are sent to, which
   * the host then takes only as http or https. Storage, validation and filters are the
   * type's.
   */
  format?: FieldFormat;
  /** With `format: "record"`: the objects whose record the id names. */
  refersTo?: readonly string[];
  /** With a `region` or `postcode` format: this object's `country` field. */
  countryField?: string;
  /**
   * With `format: "address"` (ADR 1690): this object's fields that hold the address's other
   * parts. The field itself is the first line, and the staff app draws them all as one address.
   */
  addressFields?: {
    line2?: string;
    city?: string;
    region?: string;
    postalCode?: string;
    country?: string;
  };
  /**
   * A datetime field: the `timezone` field of this object its times are entered and shown in
   * (ADR 0460, amended 2026-12-08). Needed only when the object has two or more; with one, its
   * datetimes are in it.
   */
  zoneField?: string;
  /** A text that keeps a user's or a related record's name as it was then (ADR 0023). */
  snapshotOf?: string;
  /** The host's own bookkeeping, never shown on the generic pages (ADR 0023). */
  internal?: boolean;
  /**
   * A field added to another extension's object (`fields`): customers read it with that object's
   * own declaration named here, `signedIn` or `customerVia`, of exactly the records it lets them
   * read (ADR 0402, amended 2026-12-22). The object's owner says which records; this field joins
   * the fields. Nothing when the object declares no such declaration. Never the public's. Only
   * shipped extensions and an org's own may declare it. A part's field on the pack's own object
   * takes it too, since the object's declaration cannot list a field that is there only while the
   * part is on: the object must then have the declaration (amended 2026-12-25).
   */
  readWith?: readonly ("signedIn" | "customerVia")[];
}

export type SelectOption =
  | string
  | {
      value: string;
      label?: string;
      color?: string;
      /**
       * Fields that must have a value for a record to hold this choice (a stage rule, ADR 0058).
       * Moving a record to it without them is refused by the update operation, naming the field,
       * so a board drag asks for it.
       */
      requires?: string[];
      /**
       * With `editableOptions`: admins can relabel, recolour and reorder this option but not
       * remove it (the extension's code relies on it).
       */
      fixed?: boolean;
    };

export type FieldSpec =
  | (FieldBase & {
      type:
        | "text"
        | "longText"
        | "date"
        | "datetime"
        | "boolean"
        | "user"
        | "email"
        | "phone"
        | "url"
        | "timezone"
        | "country";
    })
  | (FieldBase &
      NumberBounds & {
        type: "number" | "percent";
      })
  | (FieldBase &
      NumberBounds & {
        type: "currency";
        /** ISO 4217 code shown with the value. Default USD. */
        currency?: string;
      })
  | (FieldBase & {
      type: "select" | "multiSelect";
      options: readonly SelectOption[];
      /**
       * Admins can edit the options in Settings → Platform → Installed features (ADR 0246): add, relabel, recolour,
       * reorder, and remove options not marked `fixed`. The declared options are the defaults.
       */
      editableOptions?: boolean;
    })
  | (FieldBase & {
      type: "relation";
      /** Target object: `person`, `organisation`, `task`, `location`, or `<extension>.<object>`. */
      to: string;
      /** Many records (stored as a JSON array of ids). Default one. */
      many?: boolean;
    })
  | (Omit<FieldBase, "default" | "defaultSetting" | "track"> & {
      /**
       * One JSON document checked against `schema` on every write, by every actor (ADR 0445).
       * A fault is refused with its path. `maxBytes` (default 65,536, at most 524,288) limits
       * its JSON. `paths` show values inside it as read-only columns of the object's rec_* view,
       * to list, filter, sort and chart by. A `private` object node is removed from what a
       * customer or the public reads.
       */
      type: "document";
      schema: DocumentSchema;
      maxBytes?: number;
      paths?: Record<string, DocumentPathSpec>;
      /**
       * Rules on its content the host checks itself (ADR 1340): each over every value of one of
       * the schema's definitions (`at`), one check (`absent` a key, or `notEmpty` a list), on
       * every write or only at publish, and, with `when`, only for records whose select field
       * holds one of the values. Refused as `invalid_input`, `details.reason` "document_rule",
       * naming the rule and the path.
       */
      rules?: readonly DocumentRuleSpec[];
    })
  | (Omit<FieldBase, "default" | "defaultSetting" | "track"> & {
      /**
       * Structured prose (stage 28, ADR 0440): a document with the platform's one schema,
       * `RICH_TEXT_SCHEMA` (paragraphs, headings, lists, quotes, pictures, dividers, embeds,
       * callouts and buttons; bold, italic, code and links). HTML, script and anything the
       * schema does not name are refused on every write. `maxBytes` defaults to 131,072.
       */
      type: "richText";
      maxBytes?: number;
    })
  | (Omit<FieldBase, "default" | "defaultSetting"> & {
      /**
       * A checklist (stage 45 step 4b, ADR 0650): one of the business's checklist templates
       * (Settings → Checklists), by id; only an active one may be picked. Named by an object's
       * `checklists.template`, it gives each record a run of it to tick off.
       */
      type: "checklist";
    })
  | (Omit<FieldBase, "default" | "defaultSetting"> & {
      /**
       * A record's address (stage 28, ADR 0442): lowercase letters and digits in words joined
       * by hyphens, at most 120 characters, unique among the object's live records. Left empty
       * on a new record, the host makes one from the title. Name it as `publishable.slug`.
       */
      type: "slug";
    })
  | (Omit<FieldBase, "default" | "defaultSetting" | "track"> & {
      /**
       * A picture from the media library (stage 28, ADR 0444): `{ media, alt, focal? }`, the
       * media item's id (a live one, checked on write), its alt text and the point to keep in
       * view when a client crops it. Published content's pictures are served to the public.
       */
      type: "image";
    })
  | (Omit<FieldBase, "default" | "defaultSetting" | "track"> & {
      /**
       * A video from the media library (stage 42, ADR 0475): `{ media, poster? }`, a video held in
       * Cloudflare Stream (a ready one, checked on write) and a picture to show before it plays.
       * Every video needs a token the host signs to play (`media.play`); the id alone plays
       * nothing.
       */
      type: "video";
    })
  | (Omit<FieldBase, "default" | "defaultSetting" | "track" | "personApproves"> & {
      /**
       * A record file (ADR 0834, amended 2026-12-16): the id (`fil_…`) of a JPEG, PNG, WebP or PDF
       * a person uploaded to `POST /api/files`. Written into the field, the host attaches the
       * caller's own waiting upload to the record in the same batch, and refuses one the caller did
       * not upload, one already attached elsewhere, or one past its day; a new value replaces the
       * old file, which is deleted. The file is served (`/api/files/<id>`) only to staff who may
       * read the record, at that moment; it goes with the record (the erase, a dropped object or
       * field). Fields of this extension's own objects only. No AI reads its bytes, unless
       * `agentReads` says otherwise.
       */
      type: "file";
      /**
       * `testEnvironment`: on a test environment only (local development, a staging client: ADR
       * 1332), the assistant and an MCP client may read this file's bytes (`file.read`), when they
       * may read the record. Never on a live host. For a picture that is about building the
       * product (a review comment's screenshot), never about a client.
       */
      agentReads?: "testEnvironment";
      /**
       * The field holds a member's file (stage 150, ADR 2100): the id (`mfl_…`) of a picture (JPEG,
       * PNG, WebP or HEIC, at most 15 MB) sent to `POST /api/v1/photos` by a customer or by staff.
       * `shared`: whoever may read the record at that moment is shown it, until someone in it asks
       * for it to be taken down. `private`: a picture or a PDF, for the person whose record it is
       * (and their parent or guardian) and staff who hold `readers`; every opening is recorded, and
       * it is never shared. A customer may write the field (`customer.write`) and must read it. No
       * AI ever reads the file, and it has no public address.
       */
      members?: "shared" | "private";
      /**
       * A private file only, and then required: one of this extension's `restricted` permissions.
       * Staff who may read the record but do not hold it are not shown the file. Left out on an
       * object whose every record is private (`customer.private: true`, ADR 2320): the record's
       * readers, its customer and who looks after them now, are the file's.
       */
      readers?: string;
    })
  | (Omit<FieldBase, "required"> & {
      type: "formula";
      /** An expression over fields of the same record. See the SDK README for the grammar. */
      expression: string;
    });

/**
 * Bounds of a number field (stage 41): the host refuses a value below `min`, above `max`, or not
 * a multiple of `step` from `min` (or from 0), for every actor, in imports and in the dry run.
 * An RPE is `{ min: 1, max: 10, step: 0.5 }`; a count of reps `{ min: 0, step: 1 }`.
 */
export interface NumberBounds {
  min?: number;
  max?: number;
  step?: number;
}

export type FieldSpecs = Record<string, FieldSpec>;

// ---------------------------------------------------------------------------------------------
// Objects, views

export interface ObjectSpec {
  label: string;
  plural: string;
  /** A lucide icon name, e.g. `folder-kanban`. */
  icon?: string;
  /** The field used as the record's title (a text-like field). */
  titleField: string;
  description?: string;
  /** The object's previous name, when renaming. */
  renamedFrom?: string;
  fields: FieldSpecs;
  /**
   * The place this object's list is suggested for (ADR 1000): a neutral key a business's preset
   * maps to its own place (`bookings` is "Classes" in a gym), and the list's position among what
   * else suggests that place. Left out, the object is in no menu: it is reached by links and by
   * search only. On a set-up object (`navigation: "settings"`) it is the place its set-up list
   * sits under in Settings.
   */
  place?: PlaceSuggestion;
  /**
   * `settings` for set-up records such as pipelines: listed in Settings, never in the menu.
   * `none` (the default) for everything else: in the menu only when it suggests a `place`.
   */
  navigation?: "settings" | "none";
  /**
   * Indexes on the object's table, each a list of up to 4 own, single-valued, non-formula fields
   * (or `createdAt` / `updatedAt`). They cover live rows only. Declare one for every field the
   * object's hot lists filter or sort by.
   */
  indexes?: readonly (readonly string[])[];
  /**
   * Relation fields (one record each) whose records also get this object's timeline posts, e.g.
   * `["organisation"]` posts a deal's stage moves on its organisation's timeline too.
   */
  timelineLinks?: readonly string[];
  /**
   * Fields whose values are live topics (ADR 1030): a relation (one record) or user field of this
   * object. After every commit the host tells whoever read a record by one of these values that
   * something changed, never what (`programs.session` declares `["person"]`: a change to a
   * person's session reaches whoever read that person's sessions). A read tool declaring
   * `live: true` names the topics it read with `ctx.live.watch`. Only a shipped pack and an org's
   * own extension may declare it.
   */
  live?: readonly string[];
  /** A pipeline-like stage behaviour (see StagesSpec). */
  stages?: StagesSpec;
  /** A limited number of places, never given out twice (see CapacitySpec, ADR 0430). */
  capacity?: CapacitySpec;
  /** Something that can be bought, and what a paid line grants (see SellableSpec, ADR 0435). */
  sellable?: SellableSpec;
  /** Things counted on a shelf, sold from a ledger the host keeps (see StockSpec, ADR 0680). */
  stock?: StockSpec;
  /** A record's state moves stock: received adds, a write-off removes, a count sets (see StockMovesSpec, ADR 0681). */
  stockMoves?: StockMovesSpec;
  /**
   * Uses a record holds (a pass, a membership), or a record that spends one (a booking): see
   * AllowanceSpec, ADRs 0493 and 0494. The host counts and refuses a spend past the limit.
   */
  allowance?: AllowanceSpec;
  /**
   * Records that are discounts (see DiscountSpec, ADR 0693): a code or a member's price, worked out
   * by the host when it prices an order, one deal per order, limits kept by the database.
   */
  discount?: DiscountSpec;
  /**
   * An agreement point (see AgreementsSpec, ADR 0641): where a business may need a person to have
   * agreed to its documents first. The business attaches the documents; the pack names the place.
   * With `record` (ADR 0753), a record point asked for each record: its customer accepts exactly
   * what they were shown, which is then held.
   */
  agreements?: AgreementsSpec;
  /**
   * Who it is for by age (see AgesSpec, ADR 2041): the fields that hold its youngest and oldest
   * age. Checked when someone buys it, and on the records that name it with `agesOf`.
   */
  ages?: AgesSpec;
  /**
   * A record checked against the ages of what it is for (see AgesOfSpec, ADR 2041): a booking
   * against its class's type, on the day of the class. The host refuses it for every caller.
   */
  agesOf?: AgesOfSpec;
  /** A thing people need (see GearSpec, ADR 2390): must have or nice to have; own, borrow or buy. */
  gear?: GearSpec;
  /** What people should bring and know before it (see BringSpec, ADR 2390). */
  bring?: BringSpec;
  /**
   * A record that keeps what its person said about the gear (see BringOfSpec, ADR 2390). The host
   * asks before a customer books, works out every price and writes them.
   */
  bringOf?: BringOfSpec;
  /** Members may bring somebody to it (see GuestsSpec, ADR 2410). Shipped extensions only. */
  guests?: GuestsSpec;
  /**
   * Who can have it (see WhoCanSpec, ADR 2300): new people, people coming back, locals, people with
   * proof, families, people on a plan. Asked by the host when someone buys it.
   */
  whoCan?: WhoCanSpec;
  /**
   * A record of it means its person has been here (see JoinedSpec, ADR 2300): a membership, a pass,
   * a class attended. New and coming back are read from it.
   */
  joined?: JoinedSpec;
  /**
   * Somebody new may book one free, once (see FreeFirstSpec, ADR 2470). Shipped extensions only.
   */
  freeFirst?: FreeFirstSpec;
  /**
   * A record of it is something its person did (see CountedSpec, ADR 2440): a class attended, a
   * workout done, a test's result. A `tally`, of any extension, may count it.
   */
  counted?: CountedSpec;
  /**
   * A record of it puts its person in something with a start and an end (see TallySpec, ADR 2440):
   * a place in a challenge. The host counts what they did and says who sees whose. Only shipped
   * extensions and an org's own may declare it.
   */
  tally?: TallySpec;
  /**
   * What someone must have first (see NeedsSpec, ADR 2170): the field that holds it. Checked when
   * someone buys it, and on the records that name it with `agesOf`.
   */
  needs?: NeedsSpec;
  /**
   * A record of it is something a person can have and something else can need (see NeededSpec, ADR
   * 2170): a level, a skill. Names the records that say who has it.
   */
  needed?: NeededSpec;
  /**
   * A record of it is a certificate its customer can open and save (see CertificateSpec, ADR
   * 2351): a level reached. Drawn from the record each time, and never stored.
   */
  certificate?: CertificateSpec;
  /**
   * A health-note list (see HealthNotesSpec, ADR 0643): this object's records make a list staff
   * read (a class's bookings), on which the host may mark a yes on someone's health form.
   */
  healthNotes?: HealthNotesSpec;
  /**
   * Records that book a Person (see PersonRulesSpec, ADR 2060): the host asks whether they may
   * book now (on hold, or limited) before one is made, whoever makes it. Shipped extensions only.
   */
  personRules?: PersonRulesSpec;
  /**
   * The object's records are the business's house rules (stage 180, ADR 2400): staff pick one when
   * they give somebody a warning, and its title is copied to it.
   */
  houseRules?: true;
  /** A fixed state machine (see StatesSpec, ADR 0425). An object has stages or states, not both. */
  states?: StatesSpec;
  /**
   * A capacity claimant (see ClaimsSpec, ADR 0501): the record's own states hold, take and give
   * back one place on the record its relation `on` points to (a booking on its class).
   */
  claims?: ClaimsSpec;
  /**
   * Uniqueness among live records in some states (see UniqueSpec, ADR 0502): one active booking
   * per Person per class. Refused by the database for every actor.
   */
  unique?: readonly UniqueSpec[];
  /**
   * Limits on how many of these one Person holds at once, in a day, at the same time and in a row
   * (see LimitsSpec, ADR 2131). Bind customers, in the database; staff and the host are not bound.
   */
  limits?: LimitsSpec;
  /**
   * What a late cancel and a no-show cost (see CancelRuleSpec, ADR 2240): from which moment, a fee,
   * free ones a year and too many. The host works it out, settles it once and undoes it when staff
   * let someone off. Shipped extensions only.
   */
  cancelRule?: CancelRuleSpec;
  /**
   * Repeats of a capacity claimant (see RepeatsSpec, ADR 2260): each record of this object is one
   * Person's place at one weekday and time every week, which the host books as booking opens.
   */
  repeats?: RepeatsSpec;
  /**
   * A weekly schedule that generates dated records of another object (see RecurringScheduleSpec,
   * ADR 0500): a timetable's series and its classes.
   */
  recurring?: RecurringScheduleSpec;
  /**
   * A shift (see StaffedSpec, ADR 0621): who works the record, when, and on what kind of work.
   * The host refuses, in the database, one account on two overlapping shifts, and answers each
   * write with its warnings (away, not qualified, no one on it).
   */
  staffed?: StaffedSpec;
  /**
   * Time can be recorded against the record (see WorkedOnSpec, ADR 0850): a job. Its time is the
   * staff's time entries against it, read through the host; it keeps no hours of its own.
   */
  workedOn?: WorkedOnSpec;
  /**
   * Its records are lines an invoice can take, once (see BillableSpec, ADR 0757): a job's lines.
   * The host claims a record when it is put on a draft invoice, bills it when the invoice is
   * issued and gives it back when the invoice is voided.
   */
  billable?: BillableSpec;
  /**
   * A quote about the record changes it when the customer accepts (see QuotedSpec, ADR 1850): a
   * job. The host sets the accepted fact and approves the lines the quote carried, in the
   * acceptance's own batch.
   */
  quoted?: QuotedSpec;
  /**
   * Who on the staff looks after the Person a record is about (see TeamSpec, ADR 0831): the
   * accounts in its user fields while it is live. A pack role's `looksAfter` reaches records
   * only for those People (ADR 0889). Only shipped extensions and an org's own may declare it.
   */
  team?: TeamSpec;
  /**
   * A claim on a thing (see OccupiesSpec, ADR 0765): while live, the record takes the room (or
   * chair, or hall) it names for its time. The host refuses, in the database, a second live
   * record on the same thing at an overlapping time, whatever object it is.
   */
  occupies?: OccupiesSpec;
  /**
   * A record that lends one of something people bring back (see LendsSpec, ADR 2453): the host
   * picks a free one, says when it is due and what it costs, and charges it.
   */
  lends?: LendsSpec;
  /**
   * When a record is open (see KeepsHoursSpec, ADR 2051): a select field saying whether a room
   * keeps the business's hours, only its staffed hours, or its own. The host answers whether it
   * is open now (`openingHours.now`).
   */
  keepsHours?: KeepsHoursSpec;
  /**
   * Which location each record is at (see LocatedSpec, ADR 0911): a required relation to one
   * location, or `relation.field` reaching one. The host fills it while there is one open
   * location, gives an empty zone the location's, and refuses a new record at a closed one.
   */
  located?: LocatedSpec;
  /**
   * Where each record works (see WorksAtSpec, ADR 2281): every location, its person's home
   * location, or chosen ones. A new location asks about each record that is sold.
   */
  worksAt?: WorksAtSpec;
  /**
   * Relations that must name the same location (see AgreeSpec, ADR 0911): a class's location and
   * its room's. Refused in the database for every writer (`location_mismatch`).
   */
  agree?: readonly AgreeSpec[];
  /**
   * Events in the customer's private calendar feed (see CalendarEntrySpec, ADR 0891): the record's
   * start, end, public title and place as paths the customer may read, and the states in which it
   * shows. The host reads them as the customer, through the visibility seam, and shows a live
   * dependant's to their guardian. Only shipped extensions may declare it.
   */
  calendarEntry?: CalendarEntrySpec;
  /**
   * Records people make for each other to read (see CircleSpec, ADR 2090): this object's part in
   * the extension's circle, a post, a reply to it, a report, a block, a pause, a group or who is
   * in one. The host decides at the visibility seam who reads and makes each, whoever asks. Only
   * shipped extensions and an org's own may declare it.
   */
  circle?: CircleSpec;
  /**
   * Values its customer is given only while the record is live and only between two moments (see
   * GivesSpec, ADR 2141), by a key: a booked class's online link. Answered by `my.given` alone.
   * Only shipped extensions and an org's own may declare it.
   */
  gives?: GivesSpec;
  /**
   * The public-write door (see IntakeSpec, ADR 0720): a form the public answers, the submission
   * the host makes from the answers, or another pack's record a form may also make. Only the
   * host's `intake.submit` creates a submission; nothing else opens a write to the public.
   */
  intake?: IntakeSpec;
  /**
   * A checklist the record's person ticks off (see ChecklistsSpec, ADRs 0650 and 0861): a run of
   * the template its `template` field names, made by the host, ticked by the person (or by whoever
   * oversees it, for them), never changed once done, read only by the person and whoever oversees
   * it (its `oversees` permission's holders, else those who roster). It may hold the record out of
   * some states until the run is done (`requiredFor`) and move it on when the run is missed
   * (`onMissed`).
   */
  checklists?: ChecklistsSpec;
  /**
   * The roles a person or an organisation can have on this object's records (see PartiesSpec,
   * ADR 1141): a job's tenant, a deal's decision maker. Parties are a core record, read the same
   * way on every object; `party.add`, `party.remove` and `party.list` run on an object that
   * declares them, with its own read and write permissions. Being a party gives no access.
   */
  parties?: PartiesSpec;
  /**
   * The record's owner: a `user` field of this object (ADR 0246, stage 14). Assignment rules set
   * it when a record is created without one, and stage 14's visibility policies read it.
   */
  owner?: string;
  /**
   * The object's customer (ADR 0402): whose record it is, and what that customer may read and
   * write, field by field. `field` is a relation to one person. A signed-in customer sees only
   * records where it is their own Person, and of those only the fields in `read`; `read` may also
   * name the record's own `createdAt` and `updatedAt`, which the host sets (ADR 0862). Fields in
   * `write` (a subset of `read`) are the ones they may set. Left out, the object does not exist
   * for customers. Only shipped extensions and an org's own may declare it; a runtime extension
   * fails `check`.
   */
  customer?: CustomerSpec;
  /**
   * What the public may read of this object (ADR 0438): the fields in `read`, of the records that
   * meet `when`. Deny by default: left out, the public sees nothing of it, and a record that does
   * not meet `when` is not found. A signed-in customer reads it too, unless the object declares a
   * `customer` (an object declares one or the other, except a publishable object with an author:
   * see `publishable`). The public reaches it only through a pack's tool open to them
   * (`public.list`, `public.get`). Only shipped extensions and an org's own may declare it.
   */
  public?: PublicSpec;
  /**
   * What every signed-in customer may read of this object (ADR 0447), whoever's record it is:
   * the fields in `read`, of the records that meet `when` (the shape of `public.when`), or of
   * every live record without it. Beside a `customer` declaration it shares those records with
   * every signed-in customer while each still reads and writes their own as before (a class's
   * sessions beside a client's own); on its own it opens the records to read only (an exercise
   * bank). An empty `read` opens the records' identity alone, which the fields other extensions
   * add join with `readWith` (Bookings' weekly class, ADR 0402 amended 2026-12-22). Never read by
   * the public. Only shipped extensions and an org's own may declare it.
   */
  signedIn?: SignedInSpec;
  /**
   * What a customer may read of a record that one of their own records points to (ADR 0439):
   * the fields in `read`, of the records that a record of `from` (an object of this extension
   * that declares a `customer`) whose customer is the caller points to through its relation
   * `field`. A ticket's holder reads its event's name, times and venue whatever the event's
   * state. Deny by default: left out, a customer reads nothing of this object through their own
   * records. An object that declares a `customer` cannot declare it; one that declares `public`
   * or `signedIn` can, and a customer then reads both. Only shipped extensions and an org's own
   * may declare it.
   */
  customerVia?: CustomerViaSpec;
  /**
   * Who holds access to a record (stage 42, ADR 0477): a customer for whom one of `sources` is
   * live (an enrolment of theirs pointing at it, or at a bundle that lists it). The parts of a
   * document field this object's schema marks `holders` are read only by a holder; everyone
   * else who may read the record reads it without them. The host asks one question for every
   * read and for `media.play`; a block, a hook or a client app is only told the answer. Only
   * shipped extensions and an org's own may declare it.
   */
  access?: AccessSpec;
  /**
   * A working copy staff edit and published versions (ADR 0446): `content` names the fields a
   * version keeps. `record.publish` snapshots them as the next version (a person with the
   * publish permission, never an AI actor); `record.versions` and `record.version` read them;
   * `record.restoreVersion` copies one back into the working copy. Editing the working copy
   * never changes a version. Records get read-only `publishedVersion` and `publishedAt`.
   *
   * With an author (ADR 0810): a publishable object may declare a `customer`, the record's author
   * (a review's writer). The author reads and writes their working copy through `customer`; the
   * public reads only the published version through `public` (which may then be declared too),
   * listed by `content.list` and never by an address (no `slug`). The fields in `customer.write`
   * are the author's alone: staff, the assistant, MCP clients, automations and the extension's own
   * code are refused them on every path, so a published version is always the author's words.
   * Staff still publish, unpublish and move the record's states.
   */
  publishable?: PublishableSpec;
  /**
   * Groups of fields of which a record must have at least one (ADR 0246): `[["person",
   * "organisation"]]` refuses a lead with neither. Checked by the host on every create and update.
   */
  requireOneOf?: readonly (readonly string[])[];
  /**
   * Pairs of fields that may not hold the same value (ADR 1270): `[["type", "secondType"]]`
   * refuses an exercise whose second type is its main one. Checked by the host on every create
   * and update, when both have a value.
   */
  differ?: readonly (readonly [string, string])[];
  /**
   * A relation of this object to itself that names the record taking a deleted one's place (ADR
   * 1340): set before the delete, it stays on the record in the Trash, and record.restoreVersion
   * writes it (following its own replacement, if deleted too) where a restored document's ref
   * names the deleted record.
   */
  replacedBy?: string;
  /**
   * Names a record created without a title (ADR 0246): the title of the first of these relation
   * fields that has a value, then `suffix` (a lead is "Ada Lovelace lead"). The title field can
   * then be left blank in the create form.
   */
  titleDefault?: { from: readonly string[]; suffix?: string };
  /**
   * How a person makes one by hand in the admin (ADR 1050): its list's New button and the dialog
   * it opens. An object without it has no New button: its records are made by the host, a tool or
   * a pack's own screen. Ask the few fields a person knows when making one; the rest is filled on
   * its page, by the host or by its moves. `cos ext check` refuses a field a person cannot set
   * here (the state field, a stage, a read-only, formula or snapshot field, a field a move fills)
   * and a required field left out that nothing else fills.
   */
  byHand?: ByHandSpec;
  /**
   * What a screen that did not make one of its records says about it in a line or two, besides its
   * title and where it stands (`record.brief`, ADR 1870): a card on a board about a quote says the
   * job's number and its next visit, naming no pack.
   */
  brief?: BriefSpec;
  /**
   * How its record page is laid out (ADR 1880): its tabs in order, which of them the host's own
   * sections go in, the field shown beside its name and the pack's screen its list link opens.
   * Without it the page has the tabs its sections name, in the order packs share.
   */
  recordPage?: RecordPageSpec;
  /**
   * The date its records are about, which a calendar lays them out by (ADR 1051): a class's
   * start, an event's, a shift's, with where each ends. Without it the object has no calendar:
   * a created date or any other date field never makes one.
   */
  calendar?: { date: string; end?: string };
  /**
   * Records created once, when the object is first installed (default pipelines and stages).
   * Keyed by a seed key (camelCase); a relation value `{ seed: "<key>" }` points at another seed
   * record of the relation's target (one of this extension's objects). Later releases never
   * re-apply seeds, so people can edit or delete seeded records.
   */
  seed?: Record<string, Record<string, unknown>>;
  /**
   * The archetype the object took (stage 89, ADR 1140), set by `adopt`, never written by hand:
   * its name, and which of the object's fields plays each of the archetype's parts where the names
   * differ (a membership's `person` is a held object's `holder`). A part not in `fields` is the
   * field of its own name, or one the object left out where the archetype lets it (a staged
   * record's `lostReason`); `states` does the same for the archetype's states (a states map). The
   * host reads it only as a mark: nothing is inherited at run time.
   */
  archetype?: ArchetypeMark;
}

/** How an object's record page is laid out (`ObjectSpec.recordPage`, ADR 1880). */
export interface RecordPageSpec {
  /**
   * The page's tabs, in order. A tab with nothing to show the person reading is left out, and a
   * tab another pack brings follows these. A product's preset still orders and names them first.
   */
  tabs: readonly {
    /** The tab's key, as `recordTabs` and record screens name it. */
    key: string;
    /** Its name; the key's own words when left out. */
    label?: string;
    /**
     * The host's own sections drawn in it, each with its heading there: the record's fields, what
     * has happened (its timeline), and who changed what. One left out keeps its own tab.
     */
    holds?: { fields?: string; timeline?: string; history?: string };
  }[];
  /** A field of the object shown as a badge beside its name: its stage or its state. */
  badge?: string;
  /**
   * A screen of this extension that lists the object's records: the page's link back opens it,
   * with its label, for whoever may open it.
   */
  list?: string;
}

/** What a line or two about a record says besides its title (`record.brief`, ADR 1870). */
export interface BriefSpec {
  /** The text field people call it by ("J-1884"). */
  number?: string;
  /**
   * Its next appointment: of the records of `object` whose relation `by` is it, in one of `states`
   * and not over yet (by `ends`, else `starts`), the soonest. `zone` is the field with the
   * time zone its times are said in; the organisation's when it is empty.
   */
  next?: {
    object: string;
    by: string;
    starts: string;
    ends?: string;
    zone?: string;
    states?: readonly string[];
    /** Who goes: the records of `object` whose `by` is the appointment, `lead`'s first. */
    who?: {
      object: string;
      by: string;
      user: string;
      lead?: string;
      states?: readonly string[];
    };
  };
  /**
   * Relations to the record it is really about, the first that has one: work that is due says the
   * next job, else the last. It is called by the field's own label.
   */
  about?: readonly string[];
}

/** Which archetype an object took, and the object's own name for each part it renamed (ADR 1140). */
export interface ArchetypeMark {
  name: string;
  /** The archetype's part → the object's field playing it, only where the two names differ. */
  fields?: Readonly<Record<string, string>>;
  /**
   * Each of the object's own states → the archetype's state it plays, only where the two differ
   * (an appointment's `booked`, `pending` and `unpaid` each play a scheduled object's
   * `scheduled`). Set by a states map: the object keeps its own state machine, every one of its
   * states plays one of the archetype's, and a state not listed plays the one of its own name.
   */
  states?: Readonly<Record<string, string>>;
}

/** How a person makes a record by hand (ADR 1050). */
export interface ByHandSpec {
  /** The button's and the dialog's words, the job a person is doing: "Give a ticket". */
  label: string;
  /**
   * A line under the dialog's title for that person (never the model-facing description): "A
   * complimentary ticket. Its holder is asked to agree to the event's terms as a buyer is."
   */
  help?: string;
  /** The fields asked, in order. */
  fields: readonly string[];
  /**
   * Relation fields whose choices another field of the form narrows: `{ tickettype: { event:
   * "event" } }` lists only the ticket types whose `event` is the one picked in the form.
   */
  narrow?: Readonly<Record<string, Readonly<Record<string, string>>>>;
  /**
   * Values the form writes without asking, which say how it was made: an enrolment given by hand
   * is `{ source: "staff" }`. Never a field the form asks or one a person cannot set.
   */
  set?: Readonly<Record<string, string | number | boolean>>;
  /**
   * A record made by one of this extension's tools, not by `record.create` (ADR 1052): the form
   * asks its fields with their widgets and calls the tool, whose rules then hold (an appointment
   * spends what the client holds). `input` maps each field asked to the tool's input
   * (`{ service: "serviceId" }`), and `made` names the output holding the new record's id. An
   * output with `result: "refused"` shows its `message`; `warnings` show as they are.
   */
  tool?: { name: string; input: Readonly<Record<string, string>>; made: string };
  /**
   * The fields that say when a weekly record is on, asked together as rows: one row per time, with
   * the days it is on as buttons, as a repeating event in a calendar app. Each row makes a record
   * of its own, with the form's other answers, all of them or none: a class at 6 am and 6 pm is
   * two rows with their own days. `weekdays` is a required multiSelect of the seven days (`mon`
   * to `sun`), `time` a `timeOfDay` text and `length` a number of minutes. Not with `tool`.
   */
  times?: { weekdays: string; time: string; length: string };
}

/** Stage types every stage object distinguishes. */
export const STAGE_TYPES = ["open", "won", "lost"] as const;
export type StageType = (typeof STAGE_TYPES)[number];

/**
 * A stage behaviour (ADR 0100): the object moves through ordered stages (records of another of the
 * extension's objects), optionally grouped (pipelines). The host enforces it in the record
 * operations, so it applies to every actor: people, MCP clients, Code Mode, extensions.
 *
 * - Entering a stage needs the stage's required fields and `requiredByType[type]` to have values;
 *   otherwise the write is refused with a structured error naming the missing fields. A read-only
 *   field may be required: a fact the host sets, which no caller can supply (ADR 0750).
 * - `group` must match the stage's group; a record given only a group starts in its first stage.
 * - `probability.field` follows the stage's default probability unless it was set by hand
 *   (`probability.overridden` is then true; clearing that flag resets it).
 * - `closedDate` is set on entering a won or lost stage and cleared on reopening; `status` mirrors
 *   the stage type.
 * - Every stage change is recorded in stage history (entered and left times) and, when the field
 *   is tracked, posted on the timeline as "Moved to <stage>".
 */
export interface StagesSpec {
  /** This object's relation field (one) holding its stage. */
  field: string;
  /** Fields of the stage object (the relation's target). */
  stage: {
    /** A select whose option values include `open`, `won` and `lost`. */
    type: string;
    /** A number field ordering stages within their group. */
    order: string;
    /** A multiSelect whose option values are this object's field names. */
    requiredFields?: string;
    /** A number or percent field: the default probability of records in the stage. */
    probability?: string;
    /** A relation field to the group object (e.g. the stage's pipeline). */
    group?: string;
  };
  /** This object's relation field to the group object (e.g. the deal's pipeline). */
  group?: string;
  /** This object's probability (number or percent) and the boolean flag set when it is overridden. */
  probability?: { field: string; overridden: string };
  /** This object's date field set on entering a won or lost stage, cleared on reopening. */
  closedDate?: string;
  /** This object's select field mirroring the stage type (options open, won, lost). */
  status?: string;
  /** Fields required in every stage of a type, on top of each stage's own required fields. */
  requiredByType?: Partial<Record<StageType, readonly string[]>>;
  /**
   * A text setting of this extension (`settings`) naming the group (by id or title) a record
   * created without a group or stage goes in, e.g. the default pipeline.
   */
  defaultGroupSetting?: string;
}

export type FilterOp =
  | "eq"
  | "neq"
  | "lt"
  | "lte"
  | "gt"
  | "gte"
  | "between"
  | "in"
  | "not_in"
  | "contains"
  | "not_contains"
  | "starts_with"
  | "ends_with"
  | "is_null"
  | "is_not_null";
export type ViewFilter =
  | { field: string; op: FilterOp; value?: unknown }
  | { and: ViewFilter[] }
  | { or: ViewFilter[] };

/**
 * A saved view shipped with the extension: shared with everyone, read-only, listed in the
 * object's views menu (ADR 0103). A table by default, or a board, calendar or gallery (ADR 0056).
 * Filter values may be relative: `{ $relative: "me" | "today" | "startOfMonth" | … }`.
 */
export interface ViewSpec {
  label: string;
  /** Object the view lists: core or `<extension>.<object>`. */
  object: string;
  type?: "table" | "board" | "calendar" | "gallery";
  filter?: ViewFilter;
  sort?: { field: string; direction?: "asc" | "desc" };
  columns?: string[];
  /** board: the single-select or stage relation to group by, and a number field to sum. */
  groupBy?: string;
  sumField?: string;
  /** calendar */
  dateField?: string;
  mode?: "month" | "week" | "agenda";
  /** gallery */
  imageField?: string;
  /** board, calendar, gallery: fields on each card. */
  cardFields?: string[];
}

/**
 * A view on another object's record page (ADR 0058): a tab, or a side panel, listing records of
 * `view.object` whose `view.relation` field points at the record being shown, e.g. the projects
 * of an organisation. The host renders it with its own components; extensions ship no UI.
 */
export interface RecordViewSpec {
  /** The heading of this section inside its tab. */
  label: string;
  /** The record page it appears on: `person`, `organisation`, `task` or `<extension>.<object>`. */
  on: string;
  /**
   * The tab of that page it is a section of (ADR 1000, U26): a tab key packs share, so packs
   * naming the same key add sections to one tab, as packs add parts to one role (ADR 0990). A tab
   * is a question about the record: on a person, `overview` (what they hold, what needs sorting),
   * `bookings`, `training`, `payments`, `messages` or `paperwork`. Join one of those; bring a new
   * key only for a new question, and a preset must then place it. A preset orders and labels the
   * keys; with none, a tab is labelled by its key's words. One camelCase word.
   *
   */
  tab: string;
  view: {
    type: "table" | "board" | "calendar" | "gallery";
    /** The object listed. */
    object: string;
    /** The field of `object` that holds the current record's id (a relation, or `linkedRecordId`). */
    relation: string;
    filter?: ViewFilter;
    sort?: { field: string; direction?: "asc" | "desc" };
    /** table: fields shown. */
    columns?: string[];
    /** board: the single-select field to group by, and an optional number field to sum. */
    groupBy?: string;
    sumField?: string;
    /** calendar: the date field, and the starting mode. */
    dateField?: string;
    mode?: "month" | "week" | "agenda";
    /** gallery: an image URL field. */
    imageField?: string;
    /** board, calendar, gallery: fields shown on each card. */
    cardFields?: string[];
  };
  /**
   * table: offer "Link a <record>" on the section, to point one of `object`'s existing records
   * at this one (its `relation` set to this record, for a person who may change it). Only for a
   * single relation a record may move along, such as a variant's usual supplier; never for one
   * that owns its records (a deal's participants), which would move a record off another.
   */
  link?: boolean;
  /** Order among the sections of its tab, or among the side panels (lower first). Default 100. */
  order?: number;
}

/**
 * A side panel on another object's record page (ADR 0058). With `tab`, it is a section of that
 * tab instead of a card beside the page (U26: what answers a tab's question sits in the tab).
 */
export type RecordPanelSpec = Omit<RecordViewSpec, "tab"> & { tab?: string };

/** A typed extension setting, edited by admins in Settings → Your business (ADR 0058, ADR 1000). */
export interface SettingSaysSpec {
  name: string;
  as: "minutes" | "days" | "number";
  fields?: readonly string[];
}

export type SettingSpec = {
  label: string;
  description?: string;
  required?: boolean;
  /** A person's to change (ADR 0507): changed by anyone else, it waits for a person. */
  personApproves?: boolean;
  /** Its value can differ at a location (ADR 2280): this is the usual one. */
  byLocation?: boolean;
  /**
   * A name a business's own words may state it by (ADR 2392): with `name: "free cancel time"`, the
   * gym's rules and terms write `{free cancel time}` and always say the number set here. `as` is
   * what it counts; `fields` are the fields of this extension that hold a record's own number in
   * its place (`classtype.lateMinutes`). Only a number setting with a default.
   */
  says?: SettingSaysSpec;
} & (
  | { type: "text"; default?: string }
  | { type: "number"; default?: number; min?: number; max?: number }
  | { type: "boolean"; default?: boolean }
  | { type: "select"; options: readonly SelectOption[]; default?: string }
);

// ---------------------------------------------------------------------------------------------
// Host modules, as seen by tools through `ctx`

export interface OpsModule {
  /** Calls an operation (e.g. `organisation.get`) as this extension, through the gate. */
  call<T = unknown>(operation: string, input?: unknown): Promise<T>;
}

export interface StorageModule {
  get<T = unknown>(key: string): Promise<T | null>;
  set(key: string, value: unknown): Promise<void>;
  delete(key: string): Promise<void>;
  list(prefix?: string): Promise<{ key: string; value: unknown }[]>;
}

export interface LogModule {
  info(message: string, data?: unknown): void;
  warn(message: string, data?: unknown): void;
  error(message: string, data?: unknown): void;
}

export interface AiModule {
  /** Model role `summarise`. */
  summarise(text: string, options?: { maxWords?: number }): Promise<string>;
  /** Model role `extract`: fills `fields` (name → description) from text. */
  extract(text: string, fields: Record<string, string>): Promise<Record<string, unknown>>;
  /** Model role `classify`: picks one of `labels`. */
  classify(text: string, labels: string[]): Promise<{ label: string }>;
}

/** A connected gatekeeper (`codemode:<gatekeeper>`), reached through its connections. */
export interface GatekeeperModule {
  /** Connections of this gatekeeper the caller may use, with their bound resources. */
  connections(): Promise<
    {
      id: string;
      title: string;
      resources: { key: string; bindingName: string; tsType: string }[];
    }[]
  >;
  /**
   * Calls a top-level session method of a bound resource. Side effects come back as pending
   * outbound actions (in `pending`) until a person approves them.
   */
  call(
    connectionId: string,
    resource: string,
    method: string,
    ...args: unknown[]
  ): Promise<{ value: unknown; pending: unknown[]; applied: unknown[] }>;
  /** The session's TypeScript declarations. */
  types(connectionId: string, resource: string): Promise<string>;
}

export interface ExtensionContext {
  extension: { id: string; version: string };
  ops: OpsModule;
  storage: StorageModule;
  log: LogModule;
  ai: AiModule;
  /** A gatekeeper declared in permissions.modules, e.g. `ctx.gatekeeper("email-send")`. */
  gatekeeper(name: GatekeeperModuleName): GatekeeperModule;
  /**
   * Sends a routine email this extension declares (ADR 0590): in an automation of a shipped
   * extension only. Declare the "routine-mail" module.
   */
  routineMail: RoutineMailModule;
  /** Who started this tool, from the host (ADR 0436). Absent in automations. */
  caller?: StartedBy;
  /**
   * Live topics (ADR 1030): in a tool declaring `live: true`, `watch` names what its answer read,
   * a field the object declares in `live` and its value (`watch("programs.session", "person",
   * personId)`). Anywhere else the host refuses the call's answer.
   */
  live: LiveModule;
  /**
   * Saves several things as one unit (ADR 2601): everything called through the `ops` it gives is
   * kept when `work` finishes, and none of it when `work` throws or any save in it fails.
   *
   *   const order = await ctx.together(async (ops) => {
   *     const made = await ops.call<{ id: string }>("record.create", { object, values });
   *     await ops.call("record.update", { object: stock, id, values: { left } });
   *     return made.id;
   *   });
   *
   * Each call is checked, and recorded, as `ctx.ops.call` is, and a read in it sees the saves
   * before it. The business's other saves wait while it runs, so work out what to save first: at
   * most 20 calls and 5 seconds, of the record, task and activity operations only. A call that
   * would wait for a person's approval undoes it all. While it is open, `ctx.ops`, `ctx.storage`
   * and the rest are refused.
   *
   * Only for a pack this release runs in the host process, and not in a tool a customer called;
   * anywhere else it throws and saves nothing.
   */
  together<T>(work: (ops: OpsModule) => Promise<T>): Promise<T>;
}

/** `ctx.live` (ADR 1030). */
export interface LiveModule {
  watch(object: string, field: string, value: string): void;
}

// ---------------------------------------------------------------------------------------------
// Tools (automations are in automation.ts)

export interface ToolSpec<In extends z.ZodType = z.ZodType, Out extends z.ZodType = z.ZodType> {
  /** For a model: what it does, when to use it, side effects. At least 20 characters. */
  description: string;
  input: In;
  output: Out;
  /** Default `write`. */
  risk?: ToolRisk;
  /**
   * Shows the tool as a button on the record page of `object` (ADR 0246). The host calls it with
   * the record's id in the `idInput` field. If the output has `open: { object, id }`, the app
   * opens that record afterwards.
   */
  recordAction?: RecordActionSpec;
  /**
   * Who may call the tool: a non-empty subset of `staff`, `customer`, `public`, or `device` alone
   * (an enrolled device whose device role holds the tool's `permission`, ADR 0781). Left out, staff
   * only. A tool open to `customer` or `public` must have risk `read` or `write`. Called by a
   * customer, the tool runs as that customer: `ctx.ops` reaches only their own records, through
   * `my.list`, `my.get`, `my.create` and `my.update`. Only shipped extensions and an org's own
   * may open a tool; a runtime extension fails `check` (ADR 0402, ADR 0414).
   */
  audiences?: readonly ToolAudience[];
  /**
   * Fields this tool may set on a customer's own records beyond the object's `customer.write`,
   * by object: a cancel tool lists `{ "shop.order": ["status"] }`. Never the customer field and
   * never `id`. The host allows exactly these, for calls made by this tool (ADR 0414). A
   * read-only field listed here the tool sets only when it makes the record, never on a change
   * (but for a record the object keeps private, ADR 2030, which nobody else writes),
   * and never a holder's term or a fact a stage waits on (ADR 0862).
   */
  customerFields?: Readonly<Record<string, readonly string[]>>;
  /**
   * The permission a staff caller needs, named `<extension id>:<word>` (`ticketing:checkin`), for
   * a role of this extension to hold (`roles`, ADR 0436). Admins and members hold it as they hold
   * any tool (a viewer only when the tool's risk is `read`); a staff account given one of this
   * extension's roles holds it only when the role lists it. Only shipped extensions and an org's
   * own may declare it. A tool open to `device` names the permission a device role holds
   * (`deviceRoles`, ADR 0781), and no staff role, grant or restriction names it.
   *
   * Or a list: any one of them opens the tool (ADR 0600). Bookings' day view is the coach's and
   * the desk's (`["bookings:staffmember", "bookings:desk"]`): a coach reaches it through the role, held
   * to the role's limits, and a coach granted the desk's permission reaches it through the grant.
   */
  permission?: string | readonly string[];
  /**
   * Only a person may call it (ADR 0512): the assistant, an MCP client, an automation and other
   * extensions' code are refused by the host, as a core operation with `actors: ["human"]` is.
   * For what a person on the staff decides themselves (giving a pass by hand). Staff only: not
   * with `audiences` that open it to customers or the public. It only narrows who may call, so
   * any extension may declare it.
   */
  humanOnly?: boolean;
  /**
   * A person approves it (ADR 0552): a person on the staff calls it as any tool, and anyone else's
   * call (the assistant, an MCP client, an automation) always waits in the approval queue for a
   * person, whatever the approval policy or preset says, and runs when a person approves it. For
   * what an AI may propose but a person decides (cancelling a class). Staff only, and not a read.
   */
  personApproves?: boolean;
  /**
   * A tool naming both a permission one of this extension's roles holds and a grantable one
   * (ADR 0600) says so on purpose: an account given the grant calls it without the role's limits
   * (Bookings' `day`, the desk's any day). Without it, such a tool is refused by the check, so a
   * grantable permission added to a role's own tool never lifts the role's limits by accident.
   */
  grantLiftsRoleLimits?: boolean;
  /**
   * Every staff account may call it, pack roles included (ADR 0652): a cleaner's `rostering.team`,
   * a coach, the door, as well as admins and members. For a tool whose host operation decides
   * who may do what by a rule of its own (Daily checklists' `today` and `tick`: the checklist's
   * own "who may do it"), so no role or grant has to name it. A person's own act (`humanOnly`),
   * for staff only, with no `permission` or `corePermission`. Only shipped extensions and an
   * org's own may declare it.
   */
  anyStaff?: boolean;
  /**
   * A core permission a staff caller needs instead of `records:read` or `records:write` (ADR
   * 0652): one an admin may grant one by one (`checklists:write`). Admins and those granted it
   * call the tool; nobody else does, and no pack role reaches it (a pack role holds no core
   * permission). For staff only, with no `permission`. Only shipped extensions and an org's own
   * may declare it.
   */
  corePermission?: string;
  /**
   * Fields of the input the audit log never keeps (ADR 0626): a note about someone's leave. The
   * call is still audited, with those fields shown as redacted. It only hides more, so any
   * extension may declare it.
   */
  redact?: readonly string[];
  /**
   * Keys of the tool's answer the host never keeps (ADR 0628): a secret shown once, such as a
   * calendar feed's address. Never in the audit log, an approval's stored result or a stored
   * reply an HTTP retry replays. It only hides more, so any extension may declare it.
   */
  redactResult?: readonly string[];
  /**
   * A read whose answer may go stale while it is on someone's screen (ADR 1030): its handler names
   * what it read with `ctx.live.watch(object, field, value)` (a field the object declares in
   * `live`), and the host answers with a short-lived ticket an app sends to its live socket, which
   * then says "changed" when a commit touches one of those. Risk `read` only.
   */
  live?: true;
  /**
   * Every successful call of this read tool writes an audit row, a person's included (ADR 0756):
   * a download of what customers owe. The row holds the input (less `redact`) and names no value
   * read. Reads are otherwise counted, not audited one by one (ADR 0017). Only on a `read` tool;
   * it only adds to the audit trail, so any extension may declare it.
   */
  auditReads?: boolean;
  /**
   * Only on a test environment (stage 105, ADR 1332): local development or a staging client, never
   * a live one. Everywhere else the host refuses every call, whoever makes it, before the tool
   * runs. For what exists to build and review the product (Feedback's review comments). It only
   * narrows who may call, so any extension may declare it.
   */
  testOnly?: boolean;
  /**
   * A read the host waits on (stage 105, ADR 1332): while the answer's `until` key is empty (an
   * empty list, `false`, `null`), the host runs the tool again every `everySeconds` until it is
   * not, or until `maxSeconds` (at most 60) have passed since the call, and answers the last run.
   * The caller may shorten the wait with the input key `waitSeconds` (0: answer at once). Each run
   * is an ordinary short run of the tool: the waiting is the host's, never the sandbox's. Risk
   * `read` only.
   */
  waits?: ToolWaits;
  handler(input: z.output<In>, ctx: ExtensionContext): Promise<z.input<Out>> | z.input<Out>;
}

/** How the host waits on a read tool (`ToolSpec.waits`, ADR 1332). */
export interface ToolWaits {
  /** A key of the answer: the host answers once it is not empty. */
  until: string;
  /** The longest wait, in seconds: 1 to 60. */
  maxSeconds: number;
  /** How often the host runs the tool again, in seconds: 0.25 to 10. */
  everySeconds: number;
}

/**
 * A fixed staff role an extension declares (ADR 0436): a named set of the permissions its tools
 * declare, and the objects of its own whose records the role may read (`record.get` and
 * `record.list`). A human admin gives it to a staff account, which then may do exactly this and
 * nothing else: no other records, no settings, no other operation. The door role of Ticketing:
 * `{ permissions: ["ticketing:checkin"], read: ["ticketing.event", ...] }`. Only shipped
 * extensions and an org's own may declare one.
 *
 * Its key in `roles` names it (ADR 0990): extensions declaring a role under the same key declare
 * parts of one role (Bookings' and Programs' `staffmember`), whose holder gets every installed part, each
 * part's limits holding on its own extension's tools. They must give it the same label, and two
 * different keys never share a label (the release's test).
 */
export interface RoleSpec {
  label: string;
  /**
   * What the role is for, shown to the admin who gives it. With other packs declaring the same
   * key, the parts' descriptions are shown together in pack order: word it as a part ("Classes:
   * …").
   */
  description: string;
  /** Permissions of this extension's tools (`<id>:<word>`) the role holds. */
  permissions: readonly string[];
  /** Objects of this extension (`<id>.<object>`) whose records the role may read. */
  read: readonly string[];
  /**
   * Objects whose records the role reaches only when a datetime on them falls on the
   * day it is on (ADR 0553), by object: the moment, and optionally its end and zone, read through
   * one relation at most: `{ "bookings.class": { at: "startsAt", until: "endsAt", zone:
   * "timezone" } }`. A record is today's when its start falls on today's date in its zone (the
   * organisation's when empty), or it has started and not yet ended. The host holds it on every
   * call the account makes and every call of a tool run it started. Other staff are not limited.
   *
   * With `only: "changes"` (stage 79) the limit holds a change to a record and nothing else: the
   * role reads every day's records and makes new ones, and changes only today's (Bookings' coach
   * reads the whole timetable and books anyone in, and ticks names on today's classes only).
   */
  today?: Readonly<
    Record<string, string | { at: string; until?: string; zone?: string; only?: "changes" }>
  >;
  /**
   * The role finds anyone on file by name or email and reads their basics (stage 79, ADR 1000
   * note): their name, email and primary phone (the owner, 2026-12-01), what they hold (each
   * pass or membership with its state and the uses left, never a price) and their bookings,
   * through the host's `person.find` and `person.basics`. Their notes come with them only for the
   * People the holder looks after (a part's `looksAfter`). Never their address, birthday, payments,
   * orders, agreements, history or other fields.
   */
  people?: "basics";
  /**
   * The role's holders upload a photo or PDF for one of this extension's tools to attach to a
   * record through a file field (ADR 0834, amended 2026-12-23). Nothing else of files: never onto
   * a note, no serve (what they uploaded they do not read back) and no delete. Only a pack with
   * an object that has a file field declares it.
   */
  uploads?: true;
  /**
   * Objects whose records the role reaches only for the People its holder looks after (ADR
   * 0889), by object: its relation (one record) to `person`. Its holder looks after a Person
   * when a live record of one of this extension's objects that declares a `team` names them in
   * its staff fields (a client's assignment naming the coach). The host holds it on every call
   * the account makes and every call of a tool run it started: a list holds only those People's
   * records, a read or a change of another's is not found, a new record must be about one of
   * them, and any other operation naming the object is refused. Other staff are not limited.
   */
  looksAfter?: Readonly<Record<string, string>>;
  /**
   * Objects whose records the role reaches only through a live record of this extension naming
   * its holder (ADR 0755), by object: that record's object (`through`), its user field naming the
   * holder (`who`), the relations from it to the object reached (`path`), the states in which it
   * counts (`live`) and a window around its datetimes (`within`). Jobs' crew reaches the jobs on
   * which it has a crew place, from a week before the visit to a week after. The host holds it on
   * every call the account makes and every call of a tool run it started: a list holds only those
   * records, a read or a change of another is not found, and so is a write naming another in a
   * relation, a new record is refused, a change to a field that decides the reach is refused, and
   * so is any other operation. Every field deciding it is `personApproves`. Other staff are not
   * limited.
   */
  mine?: Readonly<Record<string, MineSpec>>;
  /**
   * Objects of this extension whose records the role may make or change itself, through the
   * host's record operations (ADR 1001), by object. Everything else a pack role reaches is read
   * only. The host holds it on every call the account makes and every call of a tool run it
   * started:
   *   - `where`: values every record it makes or changes must hold, by select field
   *     (`{ kind: ["client"] }`): a record holding another is neither made nor changed by it;
   *   - `create`: it may make new records (holding `where`);
   *   - `change`: which existing records it may change, publish or restore, and read beyond its
   *     `read` (a record it may not change is not found): `any`, every record holding `where`
   *     (shared templates, ADR 1001 as amended 2026-12-01); `made`, those its holder made, and
   *     `through`, those a live record of another of this extension's objects points at (its
   *     relation `field`) while that record is about a Person the holder looks after (the object
   *     must be in the role's `looksAfter`). Left out: none, create only;
   *   - it never deletes, archives or moves one to the Trash.
   * Programs' coach: `{ "programs.program": { where: { kind: ["client"] }, create: true, change:
   * { any: true } }, "programs.exercise": { create: true } }`: every client program, never a class
   * or course one, and only adding to the bank. Other staff are not limited.
   */
  writes?: Readonly<Record<string, WriteSpec>>;
}

/** One object a pack role may make or change (ADR 1001): see `RoleSpec.writes`. */
export interface WriteSpec {
  where?: Readonly<Record<string, readonly string[]>>;
  create?: boolean;
  change?: { any?: boolean; made?: boolean; through?: { object: string; field: string } };
}

/**
 * A device role an extension declares (ADR 0781): what an enrolled device given it may do, with
 * no person signed in. A human admin enrols a device for the role (`device.enrol { use: "role",
 * role: "<id>.<name>" }`); its credential then calls exactly the tools whose permission the role
 * lists (each open to `device` only) and `device.heartbeat`, and nothing else. It reads no
 * record: its tools return only what their outputs declare. Bookings' check-in tablet:
 * `{ permissions: ["bookings:checkin"], screen: { block: "bookings-checkin-tablet", export:
 * "CheckInTablet" } }`. Only a shipped pack may declare one: a runtime extension's fails `cos ext
 * check` and install, and is ignored at run time.
 */
export interface DeviceRoleSpec {
  label: string;
  /** What the device is for, shown to the admin who enrols it. */
  description: string;
  /** Permissions of this extension's device tools (`<id>:<word>`) the role holds. */
  permissions: readonly string[];
  /** The device's screen: a web block of this pack and the component it exports. */
  screen: { block: string; export: string };
}

/**
 * A view a screen (an enrolled device of use `screen`, the TV on a wall; ADRs 1030 and 1032) can
 * show, declared by a shipped pack in `screenViews`. Staff put a view on a screen with
 * `screen.show { deviceId, view: "<id>.<name>", args }`; the screen's page renders `block` and
 * reads it through `read`, called with exactly `args`. The view's arguments are its read tool's
 * input (the host parses them with it). `read` is a tool of this pack open to `device` only, a
 * read, waiting for no person.
 *
 * `selfSelect: true` lets the screen choose the view itself (`screen.select`, the TV's remote;
 * ADR 0781's note of 2026-12-09): only for a view about no one person. The contract check refuses
 * it on a view whose read tool's input or output names a person (a key such as `personId`,
 * `client` or `members`). Only a shipped pack may declare views.
 *
 * `over: true` lets the view also run over whatever the screen shows (a timer over a class's
 * program), drawn small at its edge: the screen's second slot (`screen.select { over }`, ADR 1032's
 * note of 2026-12-09). Only beside `selfSelect`.
 */
export interface ScreenViewSpec {
  label: string;
  /** What it shows, for the staff who put it on a screen. */
  description?: string;
  /** The web block that draws it: a web block of this pack (`<id>-<name>`). */
  block: string;
  /**
   * The component the block exports (PascalCase), as a staff screen names one. The screen's page
   * draws it with the read's answer (stage 83 step 5).
   */
  export: string;
  /** The tool of this pack the screen reads it through (open to `device` only, a read). */
  read: string;
  /** The screen may choose it itself (its remote): a view about no one person only. */
  selfSelect?: true;
  /** It may run over the view the screen shows (a timer): only with `selfSelect`. */
  over?: true;
}

/**
 * Who started a tool (ADR 0436), set by the host from the session it verified and never from the
 * input: a staff user, a signed-in customer, the public, or an enrolled device holding one of
 * this extension's device roles (ADR 0781: the device's id and the name an admin gave it, "Front
 * door tablet"). A tool's own operation calls run as the extension (or as the customer, ADR
 * 0414); this is for recording who asked, such as who checked a ticket in, or that a booking was
 * ticked at the door. Absent in automations and in a manifest evaluation.
 */
export type StartedBy =
  | {
      readonly kind: "staff";
      readonly userId: string;
      readonly name: string;
      /**
       * Who at that account asked (stage 105, ADR 1332): the person (`human`), the assistant or an
       * MCP client acting for them. For recording who said something (an agent's reply on a
       * review comment), never for deciding who may: that is `humanOnly` and the declared moves.
       * Absent from a host older than it.
       */
      readonly actor?: "human" | "assistant" | "mcp";
    }
  | { readonly kind: "customer" }
  | { readonly kind: "public" }
  | { readonly kind: "device"; readonly deviceId: string; readonly name: string };

/**
 * Who may call a tool. `staff` when nothing is declared (ADR 0402). `device` (ADR 0781): an
 * enrolled device whose device role holds the tool's permission, on the desk origin only; a tool
 * open to `device` is open to nobody else.
 */
export const TOOL_AUDIENCES = ["staff", "customer", "public", "device"] as const;
export type ToolAudience = (typeof TOOL_AUDIENCES)[number];

/**
 * One condition of a `public` or `signedIn` declaration's `when` (ADRs 0438 and 0689): a state (a
 * select field) of the record itself, or, with `via`, of the record one of its relations points
 * to; or, `via` alone (in `public` only), that the record it points to is one the public reads
 * (published, if its object is publishable, and meeting its own `when`): a variant while its item
 * is published; or, with `is`, a tick box of the record itself (stage 102) or of the one `via`
 * points to (ADR 2140): a class type while it is not booked by staff only,
 * a room's length while customers can book the room (stage 158); or, with `setting`, a
 * choice the business made in this extension's settings (ADR 2140): a timetable for everyone.
 *
 * `visitorsOnly` (in `public` only, ADR 2140) binds people who are not signed in: a signed-in
 * customer reads the record whatever it says. A class type kept off the public website.
 */
export type PublicCondition = { visitorsOnly?: true } & (
  | {
      /** A relation of this object, to another object of this extension: test that record. */
      via?: string;
      /** A select field (of this record, or of the one `via` points to). */
      field: string;
      /** The values for which the record is public. */
      in: readonly string[];
    }
  | {
      /** A relation of this object, to another object of this extension that declares `public`. */
      via: string;
      field?: undefined;
      in?: undefined;
    }
  | {
      /** A boolean field (a tick box) of this record, or of the one `via` points to. */
      field: string;
      /** True: while it is ticked. False: while it is not, an empty one included. */
      is: boolean;
      via?: string;
      in?: undefined;
    }
  | {
      /** A select setting of this extension: its value, else its default. */
      setting: string;
      in: readonly string[];
      via?: undefined;
      field?: undefined;
    }
);

/**
 * What the public may read of an object (ADR 0438). `when` is a condition, or a list of up to
 * three that must all hold (ADR 0689): an event while it is `on_sale`; a ticket type while its
 * event is; a variant while it is `active` and its item is published.
 */
export interface PublicSpec {
  read: readonly string[];
  /** Left out, every live record is public (a catalogue item). */
  when?: PublicCondition | readonly PublicCondition[];
}

/**
 * What a customer reads of a record their own record points to (ADR 0439): see
 * `ObjectSpec.customerVia`. `from` is `<extension>.<object>`, as a relation's `to` is.
 */
export interface CustomerViaSpec {
  /** An object of this extension that declares a `customer` (a ticket). */
  from: string;
  /** A relation of `from` to one record of this object (the ticket's `event`). */
  field: string;
  /** Fields of this object its customer may read. */
  read: readonly string[];
}

/** Who holds access to a record: see `ObjectSpec.access` (ADR 0477). */
export interface AccessSpec {
  /** Where access comes from. Any one live source is enough. */
  sources: readonly AccessSourceSpec[];
}

/**
 * One source of access. A record source (`via`) is a record of another of this extension's
 * objects that declares a customer: the caller's own, in one of `states`, before its `until`,
 * pointing at the record through `field` (an enrolment's `course`) or, with `through`, at a
 * record whose field `through` lists it (an enrolment's `bundle`, whose `courses` name the
 * course). A source of another `kind` is one the host provides (a subscription, stage 32).
 */
export type AccessSourceSpec =
  | {
      /** `<extension>.<object>`: an object of this extension that declares a customer. */
      via: string;
      /** A relation of `via` to one record of this object, or of the object `through` is on. */
      field: string;
      /**
       * A field of the record `field` points to that lists this object's records: a many
       * relation, or a document whose refs name them. Read from its published version when the
       * public reads it.
       */
      through?: string;
      /** The states of `via` (its `states` behaviour) in which it gives access. */
      states?: readonly string[];
      /** A date or datetime field of `via`: access ends then. Empty is no end. */
      until?: string;
      kind?: undefined;
    }
  | {
      /**
       * A kind of source the host provides. `subscription` (stage 32a, ADR 0488): the caller
       * holds a running subscription to a plan of `options.plans` (`<extension>.<object>`, an
       * object of this extension whose `sellable` declares `recurring`), and `options.covers`
       * is `"all"`: every live record. Access follows the subscription's holder.
       */
      kind: string;
      options?: Readonly<Record<string, string | number | boolean | readonly string[]>>;
      via?: undefined;
    };

/** What every signed-in customer may read: see `ObjectSpec.signedIn` (ADR 0447). */
export interface SignedInSpec {
  read: readonly string[];
  /** Left out, every live record. */
  when?: PublicSpec["when"];
}

/** Versions of an object's content: see `ObjectSpec.publishable` (ADR 0446). */
export interface PublishableSpec {
  /** The fields a version keeps: the content staff edit in the working copy. */
  content: readonly string[];
  /**
   * The record's address (stage 28, ADR 0442): a `slug` field of the object's own, not in
   * `content`. The public reads a record by it (`content.get`); a published record whose slug
   * changes keeps the old one as a redirect. Left out on an object the public reads, its records
   * are listed only (`content.list`) and `content.get` finds none (ADR 0810). An object with an
   * author (a `customer`) has none.
   */
  slug?: string;
  /**
   * The date a reader is shown (stage 28, ADR 0441): a date or datetime field in `content`. Left
   * empty, publishing fills it with the time it goes live, in the working copy and the version.
   * Set, it is kept: an imported post keeps its date.
   */
  date?: string;
  /**
   * The states in which the record may be published (ADR 0810): values of the object's `states`
   * field. A publish (or a scheduled one coming due) of a record in any other state is refused,
   * and a record that moves out of them is unpublished in the same batch. A review without its
   * author's consent is never published. Left out, any state.
   */
  publishIn?: readonly string[];
  /**
   * Read and understood (stage 38, ADR 0702): the staff who must read a record confirm its
   * current version with one tap, and a person publishing a later version says whether it asks
   * them again (`readAgain`) or is a small fix. `who` names a `document` field of the object's
   * own, outside `content`, with the schema `MUST_READ_SCHEMA`. `manage` names a permission of
   * this extension's tools that is restricted and grantable: who holds it, and admins, read who
   * has confirmed and change who must read a published record. Not on an object the public or a
   * customer reads. `managed`, `owner` and `notices` (ADR 0706): more fields guarded as who
   * must read is, the user field told weekly who has not confirmed, and the pack's words for the
   * notices the host sends (`AcknowledgeSpec` in `acknowledge.ts`).
   */
  acknowledge?: AcknowledgeSpec;
  /**
   * Staff read (stage 38, ADR 0701): every staff account reads the current published version,
   * never the working copy, through `content.staffGet`, `content.staffList` and `content.search`,
   * pack-role accounts (a coach, a cleaner, the door) included, which read nothing else outside
   * their own pack. What they read is the `content` fields and the slug. Editors still edit the
   * working copy on the record's page.
   */
  staffRead?: boolean;
  /**
   * Staff read names (stage 38 step 6, ADR 0708): content fields, each a single relation to
   * another object of this pack (a procedure's section), whose related record's id and title (and,
   * given `{ field, order }`, its value of that number field) a staff reader is given beside the
   * values (`names` in `content.staffGet` and `content.staffList`), so a pack-role account shows
   * a procedure's section without reading sections. Needs `staffRead`. The related object must
   * declare no row rules of its own (not publishable, no customer, customerVia or access), and
   * its title field must be plain text.
   */
  staffNames?: readonly (string | { field: string; order: string })[];
  /**
   * Which published versions live records still run (ADR 1340, amended 2026-12-22): a version
   * named by a record of `object` (this extension's) that points to this one through `field` and
   * names the version in `version` (a number field), while its `live.field` is one of `live.in`.
   * With the current version of a live record, those versions are in use: a record a
   * `refuseDelete` ref names in one of them is not put in the Trash. Older versions are history.
   */
  pinnedBy?: PinnedBySpec;
}

/** The records that run a publishable object's versions: see `PublishableSpec.pinnedBy`. */
export interface PinnedBySpec {
  object: string;
  field: string;
  version: string;
  live: { field: string; in: readonly string[] };
}

/** An object's customer: see `ObjectSpec.customer`. */
export interface CustomerSpec {
  field: string;
  read: readonly string[];
  write: readonly string[];
  /**
   * Relations whose record the customer must hold access to for any write of theirs (stage 42,
   * ADR 0478): a lesson's progress is written only while its course is theirs. Checked by the host
   * on create and on every update, against the record the row points to.
   */
  requireAccess?: readonly string[];
  /**
   * Fields of `write` a customer sets only when they make the record, never after (ADR 0507): a
   * booking's class and the holder it spends from. Refused on any later write of theirs, through
   * any tool.
   */
  createOnly?: readonly string[];
  /**
   * Whether a customer may put one of their own records in the Trash, through a pack tool's
   * `my.delete` (ADR 0414, amended 2026-11-24): a logged set ticked by mistake. Left out, they
   * cannot. `"private"`: only one the object keeps private (`private`, below), which nobody else
   * wrote. A reviewed change, as `customer` is.
   */
  delete?: boolean | "private";
  /**
   * The family link (ADR 0540): a signed-in guardian also reads their live dependants' records of
   * this object (a child's bookings), with the same `read` fields. With `write: true` they also
   * make records for a dependant (`my.create`'s `forPersonId`) and change the dependant's, with
   * the same `write` fields. `madeBy` names a relation to one person the host sets, on every
   * record a customer makes, to the Person who made it. Staff link guardians to dependants; the
   * seam checks the link in every read and write. A reviewed change, as `customer` is. `when`
   * (ADR 2072) limits which of a dependant's records their guardian reads, in the shape
   * `signedIn.when` has (parents see a child's level only where the business says so); the
   * person's own records are never limited by it, and it is not declared beside `write`.
   */
  guardians?: { write?: boolean; madeBy?: string; when?: PublicSpec["when"] };
  /**
   * Records only their customer and the staff who look after that customer now read (ADR 2030):
   * a workout a member recorded themselves. `true`: every record of the object; `"alone"`: every
   * record, and its customer's alone, not even those staff's (a workout kept to do again);
   * `{ field, in }`: those whose select field `field` holds one of the values. Who looks after them is what this
   * extension's `team` declarations say, read at each call. To everyone else on the staff, an
   * admin included, such a record does not exist: it is in no list, search, dashboard, export,
   * automation or history. Its customer alone changes it. `field` is set when the record is made
   * and never after, so list it in `createOnly` or keep it out of `write`. Not beside
   * `guardians`, `public` or `publishable`.
   */
  private?: true | "alone" | { field: string; in: readonly string[] };
  /**
   * Beside `private`, never `"alone"`: a person on the staff who looks after the customer now may
   * also add, change and remove one (ADR 2320): a body scan their coach types in. No other staff
   * account, assistant or automation can. A reviewed change, as `private` is.
   */
  teamWrites?: boolean;
  /**
   * Beside `private`: none is made for a child, whoever asks (ADR 2320). Who is a child is the
   * host's one answer (`isMinor`): marked by staff, by date of birth, or somebody's dependant.
   */
  adults?: boolean;
  /**
   * What the staff who look after the customer may do with a private record (ADR 2360): a weekly
   * update sent to a coach, who answers it. `named`: user fields of the object; only an account one
   * of them names reads the record, and only while it looks after the customer too, so a new coach
   * does not read what was sent to the last one. `write`: the fields such a person may change
   * (`reply`); they make and delete none. Only beside `private: true` or `{ field, in }`; a `write`
   * field is not one the customer writes.
   */
  carers?: { named?: readonly string[]; write?: readonly string[] };
}

/** A tool shown as a button on a record page. */
export interface RecordActionSpec {
  /** The object whose record pages show the button (`leads.lead`). */
  object: string;
  label: string;
  /** The input field that receives the record id. */
  idInput: string;
  /** A confirmation question shown before running it. */
  confirm?: string;
  /** One choice to ask for first, passed in the `input` field (a disqualify reason). */
  ask?: { input: string; label: string; options: readonly { value: string; label: string }[] };
  /** Hides the button while the record's `field` holds one of `values` (a converted lead). */
  hideWhen?: { field: string; values: readonly string[] };
}

export function defineTool<In extends z.ZodType, Out extends z.ZodType>(
  tool: ToolSpec<In, Out>,
): ToolSpec<In, Out> {
  return tool;
}

// ---------------------------------------------------------------------------------------------
// Permissions and the extension

/**
 * What the extension may do, approved like OAuth scopes. Its own objects are always readable and
 * writable. `read`/`write` name objects (`organisation`, `other.object`); `write` implies `read`.
 * `operations` lists further operations by exact name (e.g. `task.create`, `search.global`).
 */
export interface PermissionsSpec {
  read?: string[];
  write?: string[];
  operations?: string[];
  modules?: HostModuleName[];
}

/**
 * A dashboard the extension ships (ADR 0103): the same filters and widgets as a dashboard spec
 * (ADR 0057; SQL over rec_* views with named params, a chart mapping, a click-through). It is
 * read-only, listed while the extension is active and copyable; `home: true` makes it everyone's
 * default Home.
 */
export interface DashboardDeclaration {
  title: string;
  description?: string;
  home?: boolean;
  filters?: readonly Record<string, unknown>[];
  widgets: readonly WidgetDeclaration[];
}

/** A widget of a shipped dashboard; see the host's dashboard spec for every option. */
export interface WidgetDeclaration {
  id: string;
  type: "kpi" | "bar" | "line" | "donut" | "funnel" | "table" | "leaderboard" | "markdown";
  title: string;
  description?: string;
  sql?: string;
  markdown?: string;
  mapping?: Record<string, unknown>;
  options?: Record<string, unknown>;
  clickThrough?: { object: string; objectColumn?: string; filter?: unknown };
  layout?: { w?: number; h?: number };
}

export interface ExtensionSpec {
  /** Lowercase letters and digits, starting with a letter: `deals`, `example`. */
  id: string;
  /** Semver, e.g. `1.0.0`. */
  version: string;
  contractVersion: number;
  label?: string;
  description?: string;
  /**
   * General or domain (ADR 0980, stage 78 step 4): would a business of a different kind install
   * it unchanged? Every shipped pack declares one (the lint refuses one without). A general pack
   * never requires a domain pack, nor names a domain pack's object outside a part that needs it.
   */
  tier?: PackTier;
  /**
   * Extensions this one needs installed first, by id (stage 42, ADR 0478): Memberships requires
   * Bookings. The host refuses to install it while one is missing, and installs shipped ones in
   * that order.
   */
  requires?: readonly string[];
  permissions?: PermissionsSpec;
  objects?: Record<string, ObjectSpec>;
  /** Fields added to other objects, keyed by target object (`organisation`, `other.object`). */
  fields?: Record<string, FieldSpecs>;
  views?: Record<string, ViewSpec>;
  /** Dashboards shipped with the extension (ADR 0103). */
  dashboards?: Record<string, DashboardDeclaration>;
  /**
   * Sections of other objects' record pages (ADR 0058), each in the tab its `tab` key names (ADR
   * 1000): packs naming the same key share one tab.
   */
  recordTabs?: Record<string, RecordViewSpec>;
  /** Side panels on other objects' record pages (ADR 0058), or sections of a tab (`tab`). */
  recordPanels?: Record<string, RecordPanelSpec>;
  /** Typed settings, edited in Settings (ADR 0058). */
  settings?: Record<string, SettingSpec>;
  /**
   * The place this extension's settings are about (ADR 1000): a place key, as an object's or a
   * screen's `place.key`. Settings shows the settings under that place. Only with `settings`.
   */
  settingsPlace?: string;
  // biome-ignore lint/suspicious/noExplicitAny: tools of any input/output schema.
  tools?: Record<string, ToolSpec<any, any>>;
  // biome-ignore lint/suspicious/noExplicitAny: automations of any trigger type.
  automations?: Record<string, AutomationSpec<any>>;
  /** Fixed staff roles an admin can give to a staff account (ADR 0436). */
  roles?: Record<string, RoleSpec>;
  /**
   * Device roles an admin can enrol a device for (ADR 0781): the business's own tablet, signed in
   * as nobody, calling only the tools the role holds (`audiences: ["device"]`).
   */
  deviceRoles?: Record<string, DeviceRoleSpec>;
  /**
   * Views a screen can show (ADRs 1030 and 1032): each a block of this pack and the device read
   * it shows through.
   */
  screenViews?: Record<string, ScreenViewSpec>;
  /**
   * The page a paired screen draws (the desk origin's `/screen`, stage 83 step 5): a web block of
   * this pack that pairs the TV, draws whatever it shows with that view's block, follows its live
   * topic and answers its remote. The app finds it in the build, naming no pack; one shipped pack
   * of a build declares it.
   */
  screenPage?: { block: string; export: string };
  /**
   * Permissions of this extension's tools (`<id>:<word>`) a human admin may grant to a staff
   * account one by one (ADR 0449), on top of its role: a coach who is a member granted the
   * permission of a tool a member could not otherwise call. Only shipped extensions and an org's
   * own may declare them. An account holding one of the installed packs' roles may be granted
   * them too: what it holds is the role and its grants, added up (ADR 0600). A permission one of
   * this extension's roles holds cannot be grantable (a grant never lifts a role's limits).
   */
  grantable?: readonly string[];
  /**
   * Routine mail (ADR 0590): fixed emails about this extension's records that the host sends
   * without a person's approval, each a kind an admin can turn off. Only shipped extensions may
   * declare it, and only their automations send it (`ctx.routineMail.send`).
   */
  routineMail?: Record<string, RoutineMailSpec>;
  /**
   * Journey signals (stage 53, ADR 0802): moments about a Person that a journey can start or stop
   * on, each a record of this extension's objects created or entering a state, and the field
   * naming its Person (`started: { label: "Membership started", object: "membership" }`). The
   * host records the last time each Person had each one, in the write's own batch. Only shipped
   * extensions may declare them.
   */
  journeySignals?: Record<string, JourneySignalSpec>;
  /**
   * Message blanks (stage 104 piece S3, ADR 1471): the places in a message a person writes that
   * the host fills from a record of this extension's objects, each a field and the words a person
   * picks it by (`visit: { blanks: { day: { label: "Day of the visit", field: "startsAt",
   * format: "date" } } }`). The host reads the value as the person writing and refuses a message
   * with a blank it cannot fill. Only shipped extensions may declare them.
   */
  messageBlanks?: Record<string, MessageBlanksObjectSpec>;
  /**
   * Measures (stage 82, ADR 1020): figures about a Person a business's rules are built from, each
   * one of six shapes over what the host keeps (`daysSince`, `countIn`, `usualRate`, `state`,
   * `figure`, `answer`), never SQL. Only shipped extensions may declare them.
   */
  measures?: Record<string, MeasureSpec>;
  /**
   * What each grantable permission gives, in plain words, shown to the admin who ticks it
   * (`{ "bookings:desk": "Works the front desk: ..." }`). Absent: the tools it opens are listed.
   */
  grantableLabels?: Readonly<Record<string, string>>;
  /**
   * Permissions of this extension's tools (`<id>:<word>`) that are **restricted** (stage 45, ADR
   * 0625): a tool naming one is held by admins, and by a staff account a human admin granted it
   * (declare it `grantable` too), and by nobody else. Without it, every member holds every tool
   * (a tool's own permission only adds a way in). For pay totals and rostering other people. A
   * tool naming a restricted permission names only restricted ones; no role holds one; it is
   * never called by an automation or another extension's code. Only shipped extensions and an
   * org's own may declare them.
   */
  restricted?: readonly string[];
  /**
   * The roster's rules this extension sets for the host (stage 45, ADR 0626): `rosters`, the
   * restricted permission whose holders roster other people's shifts (with admins: they are the
   * rosterers the host tells and lets roster), and the number settings of this extension the
   * host's rules read (the offer cut-off in minutes, the uncovered window in days). Only a
   * shipped extension or an org's own may declare it.
   */
  staffing?: StaffingRulesSpec;
  /**
   * The staff screens of a shipped pack (stage 47, ADR 0660), by key: each a web block of this
   * pack that the product's admin builds in and shows to whoever could call every tool in its
   * `opens`. Only a shipped pack may declare them: its blocks are code in the repository,
   * reviewed like the rest of it. A runtime extension declaring `screens` fails `cos ext check`
   * and install, and the key is ignored at run time.
   */
  screens?: Record<string, ScreenSpec>;
  /**
   * The numbers a shipped pack adds to the owner's Today (stage 60, ADR 0870), by key: each a
   * read-only query over `rec_*` views that the host runs for the business's local day and shows
   * to whoever could call every tool in its `opens`. Not `today`: that names a pack role's limit
   * (ADR 0553). Only a shipped pack may declare them, at most 8; a runtime extension declaring
   * `todayItems` fails `cos ext check` and install, and the key is ignored at run time.
   */
  todayItems?: Record<string, TodayItemSpec>;
  /**
   * The pack's sections of My account (stage 48, ADR 0710), by key: the customer's own area on
   * the business's website and in its app. Each names a web and a native block of this pack, the
   * objects whose records mean "this customer has some" (`has`), and where it sits. The host lists
   * a section to a customer only when they, or a child linked to them where the object opens to
   * guardians, have one of those records (`me.portal`); `cos add web-account` copies the blocks and
   * writes the wiring. Only a shipped pack may declare sections: a runtime extension declaring
   * `portal` fails `cos ext check` and install, and the key is ignored at run time.
   */
  portal?: Record<string, PortalSectionSpec>;
  /**
   * Declared parts (stage 78 step 5, ADR 1130), by name: groups of what this pack declares that
   * exist only sometimes. A part is on while every pack it `needs` is installed and on, and, when
   * it is `switchable`, while the product lists it in `Product.features[<this pack>]` (stage 91).
   * Off, its tools, views, screens, record tabs, permissions and automations are gone and its
   * fields are neither read nor written; their data is kept, and turning it on again shows it.
   * Never whole objects: an object a business may not want is a reason for a separate pack.
   */
  parts?: Record<string, PartSpec>;
}

/**
 * One declared part (stage 78 step 5, ADR 1130): see `ExtensionSpec.parts`. Its name matches
 * `^[a-z][a-zA-Z0-9]*$` and is stable once released (a retired part's name is never reused). It
 * names other packs' objects freely when it `needs` them; outside a part, an object of a pack
 * the extension does not `require` is refused, as before.
 *
 *   parts: {
 *     sessionLesson: {
 *       label: "Training sessions as lessons",
 *       description: "A lesson that is a training session, assigned to the student.",
 *       needs: ["programs"],
 *       permissions: { read: ["programs.program"], operations: ["x.programs.assign"] },
 *     },
 *   }
 */
export interface PartSpec {
  /** What the part is, for the admin and the product's author: "Waiting lists". */
  label: string;
  /** What it adds, in a sentence. */
  description: string;
  /**
   * Other packs, by id, this part is on beside: on whenever every one is installed and on, with no
   * choice by anyone. At most five; not this pack, and not one it `requires` (always there).
   */
  needs?: readonly string[];
  /** Off unless the product lists it in `Product.features[<this pack>]` (stage 91). */
  switchable?: boolean;
  /**
   * Fields the part adds, keyed by object: one of this pack's own (`course` or `courses.course`)
   * or another's (`programs.program`, `person`), as `fields` and an object's `fields` declare them.
   */
  fields?: Record<string, FieldSpecs>;
  /** Objects it reads and writes, and operations it calls, beside the pack's own permissions. */
  permissions?: {
    read?: readonly string[];
    write?: readonly string[];
    operations?: readonly string[];
  };
  /** Grantable tool permissions it adds (ADR 0449), with their words. */
  grantable?: readonly string[];
  grantableLabels?: Readonly<Record<string, string>>;
  /** Restricted tool permissions it adds (ADR 0625). */
  restricted?: readonly string[];
  /**
   * Roles it adds, or what it adds to a role of this pack: on a role the pack declares, only
   * `permissions` and `read`, which join the role's while the part is on.
   */
  roles?: Record<string, Partial<RoleSpec>>;
  views?: Record<string, ViewSpec>;
  dashboards?: Record<string, DashboardDeclaration>;
  recordTabs?: Record<string, RecordViewSpec>;
  recordPanels?: Record<string, RecordPanelSpec>;
  // biome-ignore lint/suspicious/noExplicitAny: tools of any input/output schema.
  tools?: Record<string, ToolSpec<any, any>>;
  // biome-ignore lint/suspicious/noExplicitAny: automations of any trigger type.
  automations?: Record<string, AutomationSpec<any>>;
  screens?: Record<string, ScreenSpec>;
  todayItems?: Record<string, TodayItemSpec>;
  portal?: Record<string, PortalSectionSpec>;
  /**
   * Variants it adds to a union of one of this pack's document fields, by `<object>.<field>`
   * (the object's local name) and then the union's path from the document's root: its field
   * names, through arrays (`sections.lessons`). The host checks a document against the schema
   * with the variants of the parts that are on.
   */
  documentVariants?: Record<string, Record<string, Record<string, DocumentObjectNode>>>;
}

/**
 * One section of My account a shipped pack adds (stage 48, ADR 0710). The client app's shell
 * renders `export` of the block, giving it the pack's hooks under the pack's id (`bookings`,
 * `memberships`) and the page's `returnUrl`: every other prop of the component is optional.
 */
export interface PortalSectionSpec {
  /** The section's heading: "Memberships and passes". */
  label: string;
  /** The website's block: a web block of this pack, and the component it exports. */
  web?: { block: string; export: string };
  /** The app's block: a native block of this pack (`<id>-native-<name>`), and its component. */
  native?: { block: string; export: string };
  /**
   * Where it sits among the sections, lower first: 1 to 59, so a pack's come after Calendar
   * and before the other base sections (Orders at 60 onward).
   */
  order: number;
  /**
   * This pack's objects (`<id>.<object>`) that declare a customer, whose records mean the
   * customer has something here: the section shows only then. Never empty: a page anyone may
   * open ("Buy a pass") is a page the client links to, not a section. A form object that lists
   * its forms in Account (`intake.account`) may be named too: the section shows while there is one
   * the customer may answer.
   */
  has: readonly string[];
}

/** How a Today item's value is shown. Money is never a pack's: it is the host's (stage 52). */
export const TODAY_ITEM_FORMATS = ["count", "percent"] as const;
export type TodayItemFormat = (typeof TODAY_ITEM_FORMATS)[number];

/** What a Today item's value is compared with: the same time yesterday or a week ago, or nothing. */
export const TODAY_ITEM_COMPARES = ["yesterday", "lastWeek", "none"] as const;
export type TodayItemCompare = (typeof TODAY_ITEM_COMPARES)[number];

/** The parameters the host binds into a Today item's SQL: the local day `[from, to)` and now. */
export const TODAY_ITEM_PARAMS = ["today_from", "today_to", "now"] as const;

/**
 * One number a shipped pack adds to Today (stage 60, ADR 0870). The host binds `:today_from`,
 * `:today_to` (the business's local day, as instants) and `:now`, runs `sql` under the widget
 * rules (one `SELECT` or `WITH` over `rec_*` views, bound parameters, row and time limits) and
 * shows its one column, `value`. For the comparison it binds the earlier day's window instead.
 */
export interface TodayItemSpec {
  /** The card's label: "Came today". */
  label: string;
  /** Where it sits among every item on Today (lower first). Default 100. */
  order?: number;
  /** `count` or `percent`. No money format: a money number is a Finance reports figure. */
  format: TodayItemFormat;
  /** Read-only SQL returning one row with one column, `value`. */
  sql: string;
  /** Default `yesterday`. */
  compare?: TodayItemCompare;
  /** When the card needs attention: its value above or below a number. Left out, never. */
  attention?: { above: number } | { below: number };
  /**
   * The rows behind the number, at most 50: read-only SQL with the same parameters returning a
   * display column (`label`), optionally a secondary line (`detail`) and the id of a record of
   * `record.object` (one of this pack's objects, `person` or `organisation`) in column
   * `record.id`. Names and record ids only: never notes, health answers, pay or leave.
   */
  rows?: {
    sql: string;
    label: string;
    detail?: string;
    record: { object: string; id: string };
  };
  /**
   * This pack's own tools, every one of which the viewer must be able to call to see the item,
   * as a screen's `opens` (ADR 0660). At least one is for staff only.
   */
  opens: readonly string[];
  /** On the web, a card opens this screen of the pack (stage 47) rather than its rows. */
  web?: { screen: string };
}

/**
 * Where a pack suggests a screen or a list goes (stage 79, ADR 1000). A pack offers and suggests;
 * the business's preset decides. `key` is a place key: a neutral camelCase word (`bookings`,
 * `people`, `team`), never a word of one kind of business, and never a section of the pack's own.
 * Packs suggesting the same key land in the same place. `order` is the position among what
 * suggests that place (lower first, default 100).
 */
export interface PlaceSuggestion {
  key: string;
  order?: number;
}

/**
 * Where on Today's page a pack suggests one of its screens goes (ADR 1410). `lead` puts it above
 * the day's numbers (what is on today: the gym's classes), else it follows what waits for the
 * person. `order` is its position among the other packs' parts in the same half (lower first,
 * default 100).
 */
export interface TodayPartSuggestion {
  lead?: boolean;
  order?: number;
}

/**
 * The three page widths (docs/screen-standards.md, "Page widths"; ADR 1316). A page's kind decides
 * which: `wide` fills the window (tables and lists, boards, timetables, rosters, builders and
 * editors); `standard` is centred, at most 1280 px (record pages, dashboards, detail pages);
 * `narrow` is centred, at most 768 px (settings and set-up pages, forms, wizards, feeds). On a
 * phone all three are the full width.
 */
export const PAGE_WIDTHS = ["wide", "standard", "narrow"] as const;
export type PageWidth = (typeof PAGE_WIDTHS)[number];

/**
 * What a screen looks like while it loads (ADR 2900), by its kind: `board` columns of cards; `table`
 * rows under a head; `calendar` a timetable, a roster or days of a plan; `form` fields or settings;
 * `record` one record's summary and sections; `cards` a dashboard or a grid;
 * `stack` cards one under another; `list` lines or a feed.
 */
export const SKELETON_SHAPES = [
  "board",
  "table",
  "calendar",
  "form",
  "record",
  "cards",
  "stack",
  "list",
] as const;
export type SkeletonShape = (typeof SKELETON_SHAPES)[number];

/**
 * One staff screen of a shipped pack (stage 47, ADR 0660). The admin renders `export` of the web
 * block `block` with the pack's hooks, inside its shell; the host lists the screen for a viewer
 * only when they could call every tool in `opens` (`screens.mine`).
 */
export interface ScreenSpec {
  /** The screen's name in the navigation and on its page: "Front desk". */
  label: string;
  /** A web block of this pack (`packs/<id>/blocks/<block>/`), never a native one. */
  block: string;
  /** The component the block exports that renders the screen: "Desk". */
  export: string;
  /**
   * The width of the screen's page in the admin, by the screen's kind (`PAGE_WIDTHS`): the page's
   * header and body both take it, whether the page or the screen draws the header. Every screen
   * says which; a block never sets a page width of its own.
   */
  width: PageWidth;
  /**
   * The shape the page shows until the screen can be drawn (`SKELETON_SHAPES`), nearest to what the
   * screen is. Every screen says which. The host fetches what the screen reads before it opens, so
   * a screen draws no waiting words of its own: a later read of its own uses `PageSkeleton` too.
   */
  skeleton: SkeletonShape;
  /**
   * The place this screen is suggested for (ADR 1000), as an object's `place`. Left out, the
   * screen is reached only from a record (`record`) or a link.
   */
  place?: PlaceSuggestion;
  /**
   * The screen is a part of Today's page (ADR 1410): the host lists it there, for whoever may open
   * it, so the app names no pack. A suggestion, as `place` is: a product's menu that names the
   * screen decides where it goes instead. With `place` too, the screen also has its own page.
   */
  onToday?: TodayPartSuggestion;
  /**
   * The screen is the pack's own settings page (ADR 2132): the pack's part of Settings shows it to
   * whoever may change the pack's settings, in place of the list of every setting the host draws.
   * It covers all of them. One of a pack's screens at most.
   */
  onSettings?: boolean;
  /**
   * The tools that decide who may open the screen: this pack's own, every one of which the viewer
   * must be able to call. Name those that decide (the screen's main read and the write its main
   * action makes), not every tool it calls: the host refuses the rest, and the block shows its own
   * state for that. "Could call these tools" is the gate, not a separate permission. At least one
   * is for staff only (never a customer's or the public's tool as the only gate), unless `writes`
   * gates the screen.
   */
  opens?: readonly string[];
  /**
   * Objects of this pack the screen writes through the host's record operations rather than a
   * tool (a builder saving a course): the viewer must be able to write them (`record.update`), so
   * a viewer or a pack role never gets the screen. Gates beside `opens`; one of the two names
   * something.
   */
  writes?: readonly string[];
  /**
   * Other packs whose hooks the screen is given, each as the prop named for the pack (Jobs'
   * schedule reads the roster: `uses: ["rostering"]`), over the same client as its own. Nothing
   * is opened by it: the host decides every call as it does any other, and `opens` and `writes`
   * stay this pack's. The screen is listed only where every pack named is installed (ADR 1385).
   */
  uses?: readonly string[];
  /**
   * Other packs whose hooks the screen is given only where they are installed, as `uses` gives
   * them: the screen is listed without them, and leaves out what it would show of them (the Rooms
   * set-up asks Memberships which plans include a room). ADR 1385, amended in stage 158.
   */
  usesIfInstalled?: readonly string[];
  /**
   * A record screen: a tab on this object's record page (one of this pack's objects, one of a pack
   * named in `uses` (ADR 2071), `person` or `organisation`), given the record's id as the prop `as`. With `place` too, it is also listed
   * in the menu, opened without a record: its block then chooses one itself.
   */
  record?: {
    object: string;
    as: string;
    /**
     * The tab of the record page it is a section of: a tab key, as `RecordViewSpec.tab`. Every
     * record screen names one, unless it is `at: "header"`.
     */
    tab?: string;
    /**
     * The screen is what can be done with the record now, in the page's header beside its name
     * (ADR 1880): a button or two, and nothing when there is nothing to do. It is in no tab.
     */
    at?: "header";
    /**
     * Its place among the tab's sections, lower first (1 when left out, after the host's own
     * summary or details at 0). Below 0 (to -100) it stands above them: what the person came to
     * the record for.
     */
    order?: number;
    /**
     * Fields of the object (one of this pack's) the screen shows and changes itself (ADR 2132):
     * the page's Details leaves them out for whoever is given the screen, so each is in one place.
     */
    covers?: readonly string[];
  };
  /**
   * The screen is the page of this object's records (ADR 1260): a link to one of them, from
   * search, a relation or another record, opens the screen on it (`?record=<id>`, its `recordId`
   * prop) for whoever may open the screen, with no generic record page in between. One of the
   * objects the screen `writes`, so the page a person lands on is the one they change it in; an
   * object has at most one such screen.
   */
  page?: { object: string };
}

/** The roster's rules an extension sets for the host (ADR 0626): see `ExtensionSpec.staffing`. */
export interface StaffingRulesSpec {
  /** A restricted permission of this extension's tools: who holds it (and admins) roster. */
  rosters: string;
  /**
   * A restricted, grantable permission of this extension's tools: who holds it (and admins) read
   * who is counted for pay, the pay periods' totals, and lock, reopen and export them (ADR 0627).
   */
  pays?: string;
  /**
   * Settings of this extension the host reads, each `personApproves`; the host's defaults when
   * left out.
   */
  settings?: {
    /** Minutes before a shift starts that offers close (default 60). A number setting. */
    offerCutoffMinutes?: string;
    /** Days ahead a shift with nobody on it is warned about and told (default 14). A number. */
    uncoveredDays?: string;
    /** The pay period: a select of `weekly`, `fortnightly`, `monthly` (ADR 0627). */
    payPeriod?: string;
    /** The local date (YYYY-MM-DD) one weekly or fortnightly period starts: a text setting. */
    payPeriodStart?: string;
    /** The day of the month (1 to 28) a monthly period starts: a number setting. */
    payPeriodDay?: string;
    /** What a certificate that has run out does (ADR 2460): a select of `warn` and `block`. */
    certificateRule?: string;
    /** Days before a certificate ends its first reminder goes (0: none). A number setting. */
    certificateRemindFirst?: string;
    /** Days before a certificate ends its last reminder goes (0: none). A number setting. */
    certificateRemindLast?: string;
  };
}

const EXTENSION = Symbol.for("ops.extension");

export type Extension<E extends ExtensionSpec = ExtensionSpec> = E & { readonly [EXTENSION]: true };

/** The entry point of every extension: `export default defineExtension({ ... })`. */
export function defineExtension<const E extends ExtensionSpec>(extension: E): Extension<E> {
  return { ...extension, [EXTENSION]: true } as Extension<E>;
}

export function isExtension(value: unknown): value is Extension {
  return typeof value === "object" && value !== null && EXTENSION in value;
}

export type { FieldTypeName };
