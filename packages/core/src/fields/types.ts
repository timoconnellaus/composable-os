// The field registry: per-object field definitions used to validate filters and sorts, compile
// them to SQL, and decide which changes are timeline-worthy (ADR 0016, ADR 0017).
//
// Registry entries are trusted code: `column`, `related.from`, `related.link` and
// `related.column` are spliced into SQL as identifiers. They never come from user input, and
// stage-3 extension fields must be generated from validated identifiers.
import type {
  AcknowledgeNotices,
  AgesManifest,
  AgesOfManifest,
  ArchetypeMark,
  BringManifest,
  BringOfManifest,
  CalendarWord,
  CancelRuleManifest,
  DocumentRuleSpec,
  FirstChoice,
  GearManifest,
  GivesManifest,
  LendsManifest,
  PersonRulesManifest,
  PlanLeavingSpec,
  PlanPausingSpec,
  StaffedHeldSpec,
  WorksAtManifest,
} from "@composable-os/sdk";

export type FieldType =
  | "text"
  | "number"
  | "boolean"
  | "date"
  | "datetime"
  | "id"
  | "enum"
  | "json";

/** How a multi-valued field (emails, domains, tags) is reached: an EXISTS subquery. */
export interface RelatedSource {
  /** FROM clause of the subquery, e.g. `core_person_emails r`. */
  from: string;
  /** Expression equal to the parent record's id inside the subquery, e.g. `r.person_id`. */
  link: string;
  /** The value compared by the filter, e.g. `r.email`. */
  column: string;
  /** Extra trusted condition, e.g. `rt.object_type = 'person'`. */
  where?: string;
  /**
   * A multi-valued extension field kept as a JSON array in `column` of the view `source` (both
   * trusted identifiers); the filter reads the array with `jsonb_array_elements_text` (filter.ts).
   */
  values?: { source: string; column: string };
}

export interface FieldDefinition {
  /** API name, camelCase: the key in operation input/output and in audit diffs. */
  name: string;
  label: string;
  type: FieldType;
  /** Allowed values for `enum` fields. */
  enumValues?: readonly string[];
  /** Column on the object's list source (its rec_* view), for single-valued fields. */
  column?: string;
  /** For multi-valued fields: how to reach the values. */
  related?: RelatedSource;
  filterable: boolean;
  sortable: boolean;
  /** `timeline`: changes to this field post a `system` activity on the record. */
  track?: "timeline";
  /** Extension fields: the extension that declared it (ADR 0023). */
  extension?: string;
  /** Extension fields: the SDK field type (text, currency, formula, …); see field-types.ts. */
  fieldType?: string;
  /** Extension fields: the type's settings (select choices, relation target, currency, …). */
  options?: ExtensionFieldOptions;
  /** Computed (formula) or system-maintained: never written by record operations. */
  readOnly?: boolean;
  /**
   * The host's own bookkeeping (a key, a hash, a position): never shown on the admin's generic
   * record pages, lists or forms (ADR 0023, amended 2026-11-30). Still read by operations.
   */
  internal?: boolean;
  /** Core fields: the operation that changes it, when not `<object>.update` (a birthday's). */
  setWith?: string;
  required?: boolean;
  description?: string;
}

/** Type-specific settings of an extension field, as validation and the UI need them. */
export interface ExtensionFieldOptions {
  /** Its records move through its values: a board groups by it (ADR 1051). */
  board?: boolean;
  choices?: readonly {
    value: string;
    label: string;
    color?: string;
    /** Fields a record must have a value in to hold this choice (ADR 0058). */
    requires?: string[];
    /** With editableOptions: admins cannot remove it. */
    fixed?: boolean;
  }[];
  /** Admins can edit the choices (ADR 0246); `choices` then holds the edited list. */
  editableOptions?: boolean;
  /** The value a new record gets when none is given (own fields of extension objects). */
  default?: string | number | boolean;
  /** The extension setting that holds the default, when admins choose it. */
  defaultSetting?: string;
  /** A person's to change: other actors' writes wait for a person (ADR 0507). */
  personApproves?: boolean;
  /** A location may have its own value of it (ADR 2280). */
  byLocation?: boolean;
  /** States in which it does not change but by its extension's own tools and the host (ADR 0865). */
  lockedIn?: readonly string[];
  to?: string;
  many?: boolean;
  currency?: string;
  /** How the value reads to a person (ADR 0023, amended 2026-11-30): a clock time, a weekday, an order. */
  format?: string;
  /**
   * A file field (ADR 0834, amended 2026-12-16): `testEnvironment` lets the assistant and an MCP
   * client read its file's bytes on a test environment only (`file.read`).
   */
  agentReads?: "testEnvironment";
  /** A file field holding a member's file (stage 150, ADR 2100), and who opens a private one. */
  members?: "shared" | "private";
  readers?: string;
  /** A `record` format: the objects its id may be of (ADR 0023, amended 2026-11-30). */
  refersTo?: readonly string[];
  /** A `region` or `postcode` format: the country field it is of (ADR 0023, amended 2026-12-01). */
  countryField?: string;
  /** An `address` format: the fields holding the address's other parts (ADR 1690). */
  addressFields?: Readonly<
    Partial<Record<"line2" | "city" | "region" | "postalCode" | "country", string>>
  >;
  /** A datetime field: the `timezone` field of its object its times are in (COS-59, ADR 0460). */
  zoneField?: string;
  /** A name kept as it was then: shown only in place of this field's value once it is gone. */
  snapshotOf?: string;
  /** The host numbers each new record in it (ADR 1870): written by no one. */
  numbered?: boolean;
  /** Formula source (shown in the UI tooltip) and its result type. */
  expression?: string;
  resultType?: string;
  /** Number, currency and percent fields: the bounds a value is checked against (stage 41). */
  min?: number;
  max?: number;
  step?: number;
  /** Document fields (ADR 0445): the schema its value is checked against, and its size limit. */
  document?: {
    schema: Record<string, unknown>;
    maxBytes?: number | undefined;
    /** Rules on its content the host checks on write or at publish (ADR 1340). */
    rules?: readonly DocumentRuleSpec[] | undefined;
  };
  /** A declared path of a document field (ADR 0445): the field and the path it reads. */
  documentPath?: { field: string; path: string; count?: boolean | undefined };
}

/** A restricted field (ADR 0811): its registry name, label and the permission that reads it. */
export interface RestrictedFieldDefinition {
  name: string;
  label: string;
  /** One of the pack's restricted permissions (ADR 0625), `<pack>:<word>`. */
  permission: string;
  fieldType: "text" | "longText";
}

/** A journey signal declared on an object (stage 53, ADR 0802), as the host records it. */
export interface ObjectSignal {
  /** `<extension>.<name>`. */
  id: string;
  /** The relation field naming the Person. */
  person: string;
  enters?: readonly string[];
  from?: readonly string[];
  created?: boolean;
  /** Counted per day as well (stage 82, ADR 1020: `core_person_tally`). */
  counted?: boolean;
  /** States whose entry from `enters` takes one off the tally. */
  leaves?: readonly string[];
  /** The date it is about: a field of the object, or `relation.field` one hop on. */
  day?: string;
  /** Base objects only: the field `enters` and `from` read, on an object with no `states`. */
  state?: string;
  /** Counts only while this field holds one of these (an invoice's kind, a form's). */
  only?: { field: string; in: readonly string[] };
  /** Not while this true or false field is true (a pass taken free). */
  unless?: string;
  /**
   * Base objects only: the field naming the record of the same object this one takes the place
   * of (a revised quote's old one), handed on with the signal.
   */
  replaces?: string;
  /** The text field saying what happened in the record's own words, handed on with the signal. */
  says?: string;
  /** Base objects only: its words, as a pack's manifest gives them for its own. */
  label?: string;
  description?: string;
}

/** What a line or two about a record says besides its title (ADR 1870; the SDK's `BriefSpec`). */
export interface BriefDefinition {
  number?: string | undefined;
  next?:
    | {
        object: string;
        by: string;
        starts: string;
        ends?: string | undefined;
        zone?: string | undefined;
        states?: readonly string[] | undefined;
        who?:
          | {
              object: string;
              by: string;
              user: string;
              lead?: string | undefined;
              states?: readonly string[] | undefined;
            }
          | undefined;
      }
    | undefined;
  about?: readonly string[] | undefined;
}

/** How a person makes a record by hand (ADR 1050; the SDK's `ByHandSpec`). */
export interface ByHandDefinition {
  label: string;
  help?: string | undefined;
  fields: readonly string[];
  narrow?: Readonly<Record<string, Readonly<Record<string, string>>>> | undefined;
  set?: Readonly<Record<string, string | number | boolean>> | undefined;
  /** Made by this extension's tool, not record.create (ADR 1052). */
  tool?: { name: string; input: Readonly<Record<string, string>>; made: string } | undefined;
  /** The fields asked as rows, one per weekly time; each row makes a record. */
  times?: { weekdays: string; time: string; length: string } | undefined;
}

export interface ObjectDefinition {
  /** Registry name, also the `object_type` in links, tags, audit and search. */
  name: string;
  label: string;
  /** The read view list operations select from. Must have an `id` column. */
  source: string;
  fields: readonly FieldDefinition[];
  /** Default sort for list operations. */
  defaultSort: { field: string; direction: "asc" | "desc" };
  /** Extension objects (ADR 0023): the declaring extension and display metadata. */
  extension?: string;
  plural?: string;
  icon?: string;
  /** Field shown as the record's title. */
  titleField?: string;
  description?: string;
  /**
   * Extension objects: `settings` for a set-up list (ADR 0100). `main`, which a definition stored
   * before ADR 1000 may hold, means nothing now: the menu reads `place`.
   */
  navigation?: "main" | "settings" | "none";
  /** Extension objects: the place the list is suggested for (ADR 1000). None: links and search only. */
  place?: { key: string; order?: number };
  /** Extension objects: relation fields whose records also get this object's timeline posts. */
  timelineLinks?: readonly string[];
  /** Extension objects: the stage behaviour (ADR 0100), with registry (local) field names. */
  stages?: StagesDefinition;
  /** Extension objects: a limited number of places (stage 26, ADR 0430). */
  capacity?: CapacityDefinition;
  /** Extension objects: something that can be bought (stage 27, ADR 0435). */
  sellable?: SellableDefinition;
  /** Extension objects: things counted on a shelf, kept from a ledger (stage 37, ADR 0680). */
  stock?: StockDefinition;
  /** Extension objects: a state whose entering moves stock (stage 37, ADR 0681). */
  stockMoves?: StockMovesDefinition;
  /** Extension objects: uses held (a pass) or spent (a booking) (stage 32b, ADR 0493). */
  allowance?: AllowanceDefinition;
  /** Extension objects: records that are discounts, priced by the host (stage 34, ADR 0693). */
  discount?: DiscountDefinition;
  /** Extension objects: who it is for by age (stage 144, ADR 2041), local field names. */
  ages?: AgesManifest;
  /** Extension objects: what a record is checked against by age (ADR 2041), as declared. */
  agesOf?: AgesOfManifest;
  /** Extension objects: a thing people need, and what a record asks for (stage 179, ADR 2390). */
  gear?: GearManifest;
  bring?: BringManifest;
  /** Extension objects: a record that keeps what its person said about the gear, as declared. */
  bringOf?: BringOfManifest;
  /** Extension objects: members may bring somebody to it (stage 181, ADR 2410), as declared. */
  guests?: import("@composable-os/sdk").GuestsManifest;
  /** Extension objects: a record that lends something brought back (ADR 2453), as declared. */
  lends?: LendsManifest;
  /** Extension objects: who can have it (stage 170, ADR 2300), local field names. */
  whoCan?: { who: string; away: string; postcodes: string; proofs: string; plans?: string };
  /** Extension objects: a record means its person has been here (ADR 2300), local field names. */
  joined?: {
    person: string;
    states?: readonly string[];
    unless?: string;
    live?: readonly string[];
    until?: string;
    plan?: string;
  };
  /** Extension objects: somebody new may book one free, once (stage 187, ADR 2470), as declared. */
  freeFirst?: import("@composable-os/sdk").FreeFirstManifest;
  /** Extension objects: a record is something its person did (stage 184, ADR 2440), as declared. */
  counted?: import("@composable-os/sdk").CountedManifest;
  /** Extension objects: a record puts its person in something counted (ADR 2440), as declared. */
  tally?: import("@composable-os/sdk").TallyManifest;
  /**
   * Extension objects: what someone must have first (stage 157, ADR 2170), its document field, and
   * its relation to a record whose needs are asked too (ADR 2350).
   */
  needs?: { field: string; via?: string | undefined };
  /** Extension objects: a record is something that can be needed (ADR 2170), as declared. */
  needed?: import("@composable-os/sdk").NeededManifest;
  /** Extension objects: a certificate its customer keeps (stage 175, ADR 2351), as declared. */
  certificate?: import("@composable-os/sdk").CertificateManifest;
  /**
   * Extension objects: an agreement point (stage 44, ADR 0641), as declared (it names no field the
   * registry renames; `person` and `enter` are local names, read only from step 3 on).
   */
  /** Extension objects: a health-note list (stage 44, ADR 0643), local field names. */
  healthNotes?: { list: string; person: string; states?: string[] | undefined };
  /** Extension objects of a shipped pack: records that book a Person (stage 146, ADR 2060). */
  personRules?: PersonRulesManifest;
  /** Extension objects: its records are the business's house rules (stage 180, ADR 2400). */
  houseRules?: true;
  /**
   * Extension objects: restricted fields (stage 54 step 2, ADR 0811). Never in `fields`: their
   * values are kept in core_restricted_value, in no view, list, filter, search or export. The
   * record's customer writes and reads their own (the seam); staff read them only through
   * `record.readRestricted`, from a tool of the pack that names `permission`.
   */
  restricted?: readonly RestrictedFieldDefinition[];
  agreements?: {
    point: string;
    label: string;
    suggests?: readonly string[];
    enter?: readonly string[];
    person?: string;
    /** States a record keeps its entry in (a ticket valid or used): a move between them is not asked. */
    keeps?: readonly string[];
    /** A record the record import makes is someone moving over, not asked (issue #281). */
    importMovesOver?: boolean;
    /** The pack's screens show what is due and let a person agree on the way (stage 44 step 5). */
    inlineStep?: boolean;
    /** A point asked every time, for one record (stage 39 step 4, ADR 0753), as declared. */
    record?: import("@composable-os/sdk").RecordPointSpec;
  };
  /**
   * Extension objects: the journey signals its shipped extension declares on it (stage 53, ADR
   * 0802), each with its id (`memberships.started`) and its Person field resolved. The host
   * records them in the write's batch (journeys/signals.ts). A base object may declare its own
   * (`quote.sent`), which no pack has to.
   */
  signals?: readonly ObjectSignal[];
  /**
   * A fixed state machine (ADR 0425), with registry field names. An object has stages or states,
   * never both.
   */
  states?: StatesDefinition;
  /**
   * Extension objects: a capacity claimant (stage 31, ADR 0501): the record's states hold, take
   * and give back one place on the record `on` points to.
   */
  claims?: ClaimsDefinition;
  /** Extension objects: uniqueness among live records in some states (ADR 0502). */
  unique?: readonly UniqueDefinition[];
  /** Limits on how many one Person holds (ADR 2131). */
  limits?: LimitsDefinition;
  /** What a late cancel and a no-show cost (ADR 2240). */
  cancelRule?: CancelRuleManifest;
  /** Extension objects: a place at one weekday and time every week, booked by the host (ADR 2260). */
  repeats?: RepeatsDefinition;
  /** Extension objects: a weekly schedule generating records of another object (ADR 0500). */
  recurring?: RecurringDefinition;
  /** Extension objects: a shift, who works it, when and on what (stage 45, ADR 0621). */
  staffed?: StaffedDefinition;
  /** Extension objects: time can be recorded against the record (stage 58, ADR 0850). */
  workedOn?: WorkedOnDefinition;
  /** Extension objects: its records are lines an invoice takes, once (stage 39, ADR 0757). */
  billable?: BillableDefinition;
  /**
   * Extension objects: what a customer accepting a quote about the record changes on it (stage
   * 104, ADR 1850), its lines' object by its registry name.
   */
  quoted?: import("@composable-os/sdk").QuotedSpec;
  /** Extension objects: a claim on a thing (a room) for the record's time (stage 49, ADR 0765). */
  occupies?: OccupiesDefinition;
  /** Extension objects: the select field saying when a record is open (stage 145, ADR 2051). */
  keepsHours?: { field: string };
  /**
   * Extension objects: which location each record is at (stage 64, ADR 0911): a relation field of
   * the record to one location, or (`via`) that field of the record a relation names.
   */
  located?: LocationPath & { copied?: boolean };
  /**
   * Extension objects: where each record works (stage 168, ADR 2281), by its own select and
   * relation fields, and the relation to the record it was made from.
   */
  worksAt?: WorksAtManifest;
  /** Extension objects: pairs of paths that must name the same location (ADR 0911). */
  agree?: readonly { a: LocationPath; b: LocationPath }[];
  /**
   * Extension objects of a shipped pack: records that are events in their customer's calendar
   * feed (stage 62, ADR 0891), as declared: paths from this object, read as the customer.
   */
  calendarEntry?: CalendarEntryDefinition;
  /** Extension objects of a shipped pack: values given to its customer while live (ADR 2141). */
  gives?: Readonly<Record<string, GivesManifest[string]>>;
  /**
   * Extension objects of a shipped pack: the object's part in its extension's circle, records
   * people make for each other to read (stage 149, ADR 2090), as declared.
   */
  circle?: import("@composable-os/sdk").CircleManifest;
  /**
   * Extension objects of a shipped pack: the public-write door (stage 29, ADR 0720), a form the
   * public answers, the submission the host makes, or a destination a form may also make.
   */
  intake?: IntakeDefinition;
  /** A checklist its person ticks off (stage 45 step 4b, ADR 0650), with registry names. */
  checklists?: ChecklistsDefinition;
  /**
   * The user field that holds the record's owner (ADR 0246): `ownerId` on people and
   * organisations, the declared `owner` of an extension object. Assignment rules set it.
   */
  ownerField?: string;
  /**
   * Extension objects: fields whose values are live topics (stage 83, ADR 1030): after each
   * commit the host announces `<object>.<field>=<value>` for the records it changed.
   */
  live?: readonly string[];
  /** Extension objects: groups of fields of which a record must have at least one. */
  requireOneOf?: readonly (readonly string[])[];
  /** Extension objects: pairs of fields that may not hold the same value (ADR 1270). */
  differ?: readonly (readonly [string, string])[];
  /** A relation to itself naming what takes a deleted record's place (ADR 1340). */
  replacedBy?: string;
  /** Extension objects: how a record created without a title is named (ADR 0246). */
  titleDefault?: { from: readonly string[]; suffix?: string | undefined };
  /**
   * How a person makes one by hand in the admin (ADR 1050): the New button's words, a line for
   * the person and the fields asked. Without it the object has no New button.
   */
  byHand?: ByHandDefinition;
  /** Extension objects: what a line or two about one says (`record.brief`, ADR 1870). */
  brief?: BriefDefinition;
  /** Extension objects: the archetype it took and its field map (stage 89, ADR 1140), a mark only. */
  archetype?: ArchetypeMark;
  /**
   * Extension objects: the roles a person or an organisation can have on its records (stage 89
   * step 5, ADR 1141). Only an object declaring them has parties (`party.*`).
   */
  parties?: { roles: readonly { value: string; label: string }[] };
  /** The date its records are about, which a calendar lays them out by (ADR 1051). */
  calendar?: { date: string; end?: string | undefined } | undefined;
  /**
   * The object's customer (ADR 0402): the field that says whose record it is and, field by
   * field, what that customer may read and write. Left out, the object does not exist for
   * customers. Enforced only at the visibility seam.
   */
  customer?: CustomerDeclaration;
  /** Who on the staff looks after the Person each record is about (ADR 0831), when it says so. */
  team?: TeamDeclaration;
  /**
   * What the public may read (ADR 0438): fields, of the records meeting a condition on a state.
   * Left out, the object does not exist for the public. Enforced only at the visibility seam.
   */
  public?: PublicDeclaration;
  /**
   * What every signed-in customer may read (ADR 0447): fields, of the records meeting a
   * condition, whoever's they are. Beside `customer` it shares those records; alone it opens
   * them to read. Enforced only at the visibility seam.
   */
  signedIn?: PublicDeclaration;
  /** Versions of the content fields (ADR 0446), with registry field names. */
  publishable?: PublishableDefinition;
  /**
   * What a customer may read of a record one of their own records points to (ADR 0439). Left
   * out, a customer reads nothing of the object that way. Enforced only at the visibility seam.
   */
  customerVia?: CustomerViaDeclaration;
  /**
   * Who holds access to a record (stage 42, ADR 0477): the sources the seam's one question
   * (`holdsAccess`) answers from. A document's `holders` parts are read only by a holder.
   */
  access?: AccessDeclaration;
}

/**
 * What a customer reads of a record their own record points to (ADR 0439): the fields in `read`
 * of the records that a record of `from` (an object that declares a customer) whose customer is
 * the caller points to through its single relation `field`. Names are registry names.
 */
export interface CustomerViaDeclaration {
  readonly from: string;
  readonly field: string;
  readonly read: readonly string[];
}

/** The publishable behaviour as the host enforces it (the SDK's PublishableSpec, validated). */
export interface PublishableDefinition {
  /** The fields a version keeps. */
  readonly content: readonly string[];
  /** The record's address: a slug field of the object's own, not content (ADR 0442). */
  readonly slug?: string;
  /** The date a reader is shown: a date or datetime content field, filled on publish (ADR 0441). */
  readonly date?: string;
  /** The states the record may be published in; left out, any (ADR 0810). */
  readonly publishIn?: readonly string[];
  /**
   * Read and understood (ADR 0702): `who`, the object's "must read" document field; `manage`, the
   * restricted, grantable permission whose holders (and admins) read who has confirmed.
   */
  readonly acknowledge?: {
    readonly who: string;
    readonly manage: string;
    /** More fields guarded as `who` is (ADR 0706). */
    readonly managed?: readonly string[];
    /** A user field: who is told each week who has not confirmed (ADR 0706). */
    readonly owner?: string;
    /** The pack's words for the notices the host sends (ADR 0706). */
    readonly notices?: AcknowledgeNotices;
  };
  /**
   * Staff read (ADR 0701): every staff account, pack roles included, reads the current published
   * version's content and slug through `content.staffGet`, `content.staffList` and `content.search`.
   */
  readonly staffRead?: boolean;
  /**
   * Staff read names (ADR 0708): single relation content fields to another object of the same
   * pack whose related record's title a staff reader is given beside the values (a procedure's
   * section), so a pack-role account need not read that object.
   */
  readonly staffNames?: readonly (string | { readonly field: string; readonly order: string })[];
  /**
   * The records that run its versions (ADR 1340, amended 2026-12-22): `object` (a registry name)
   * points here through `field` and names the version in `version` while `live.field` is one of
   * `live.in`. Those versions, and a live record's current one, are in use.
   */
  readonly pinnedBy?: {
    readonly object: string;
    readonly field: string;
    readonly version: string;
    readonly live: { readonly field: string; readonly in: readonly string[] };
  };
}

/**
 * What the public may read of an object (ADR 0438). Names are registry field names. `when`
 * tests a select field of the record or, with `via` (a relation to one record), of the record it
 * points to. Stage 28's `publishable` adds being published as another condition.
 */
/**
 * One condition of a read declaration's `when` (ADRs 0438 and 0689): a state of the record, or
 * with `via` of the record it points to; or `via` alone (public only), that the record it points
 * to is one the public reads.
 */
export interface PublicCondition {
  readonly via?: string | undefined;
  readonly field?: string | undefined;
  readonly in?: readonly string[] | undefined;
  /** A boolean field of the record itself: ticked (true) or not, empty included (false). */
  readonly is?: boolean | undefined;
  /** A select setting of the declaring extension (ADR 2140). */
  readonly setting?: string | undefined;
  /** Binds only those who are not signed in (public only, ADR 2140). */
  readonly visitorsOnly?: true | undefined;
}

export interface PublicDeclaration {
  readonly read: readonly string[];
  /** Left out, every live record is public. A list: every condition holds (ADR 0689). */
  readonly when?: PublicCondition | readonly PublicCondition[];
}

/**
 * Whose record it is, and what that customer may read and write (ADR 0402). Names are registry
 * field names. Fields not listed are invisible to customers.
 */
export interface CustomerDeclaration {
  /** The relation to one person that says whose record it is (`id` on a person). */
  readonly field: string;
  readonly read: readonly string[];
  readonly write: readonly string[];
  /**
   * Relations whose record the customer must hold access to for any write of theirs (stage 42,
   * ADR 0478), asked of the seam's one question (`holdsAccess`).
   */
  readonly requireAccess?: readonly string[] | undefined;
  /** Fields of `write` a customer sets only on create (ADR 0507). */
  readonly createOnly?: readonly string[] | undefined;
  /**
   * A customer may put their own records in the Trash through `my.delete` (ADR 0414, amended);
   * `"private"`: only those the object keeps private (ADR 2030).
   */
  readonly delete?: boolean | "private" | undefined;
  /**
   * The family link (ADR 0540): a customer's scope on this object is their own Person's records
   * or a live dependant's. Left out, a guardian reads nothing of a dependant's here.
   */
  readonly guardians?: GuardiansDeclaration | undefined;
  /**
   * Records only their customer and the staff who look after them now read (ADR 2030): every one
   * (`true`), every one and for no staff at all (`"alone"`), or those whose select field holds one of the values. visibility/private.ts.
   */
  readonly private?:
    | true
    | "alone"
    | { readonly field: string; readonly in: readonly string[] }
    | undefined;
  /** Beside `private`: a person who looks after the customer now writes them too (ADR 2320). */
  readonly teamWrites?: boolean | undefined;
  /** Beside `private`: none is made for a child (ADR 2320). */
  readonly adults?: boolean | undefined;
  /**
   * What the staff who look after them may do with a private record (ADR 2360): `named` are the
   * user fields one of which must name the account that reads it, `write` the fields it changes.
   */
  readonly carers?:
    | {
        readonly named?: readonly string[] | undefined;
        readonly write?: readonly string[] | undefined;
      }
    | undefined;
}

/** Who on the staff looks after the Person a record is about (`team`, ADR 0831). */
export interface TeamDeclaration {
  readonly person: string;
  readonly staff: readonly string[];
  readonly live?: { readonly field: string; readonly states: readonly string[] } | undefined;
}

/** What a guardian may do with a dependant's records of an object (ADR 0540). */
export interface GuardiansDeclaration {
  /**
   * The guardian also writes them, through the same `customer.write` fields as their own: makes
   * one for a dependant (`for`) and changes the dependant's. Left out or false: read only.
   */
  readonly write?: boolean | undefined;
  /**
   * A relation to one person the host sets, on every record a customer makes, to the Person who
   * made it (the guardian, for a dependant's). Never a customer's or a tool's to set.
   */
  readonly madeBy?: string | undefined;
  /**
   * Which of a dependant's records their guardian reads (ADR 2072): the shape `signedIn.when` has.
   * Never asked of a person's own records. Left out: every one. Not beside `write`.
   */
  readonly when?: PublicCondition | readonly PublicCondition[] | undefined;
}

/** One condition of a holder's `spendsOn` (the SDK's AllowanceCondition), validated. */
export interface AllowanceConditionDefinition {
  /** The spender's field compared, or `value`, a fixed word every record of it is (ADR 0764). */
  readonly field?: string | undefined;
  readonly value?: string | undefined;
  readonly in?: string | readonly string[] | undefined;
  readonly atLeast?: string | number | undefined;
  readonly below?: string | number | undefined;
  /** `"none"`: an empty holder field for `in` allows nothing (ADR 0764). */
  readonly empty?: "any" | "none" | undefined;
  /**
   * The spender's `field` is the location it is at, judged by the holder's own `worksAt`
   * declaration (ADR 2281): any, the person's home location, or one of those chosen.
   */
  readonly worksAt?: true | undefined;
}

/**
 * The discount behaviour as the host enforces it (the SDK's DiscountSpec, validated, ADR 0693):
 * an object's own fields are named as declared; `codes.object` is the registry name of the object
 * holding its codes.
 */
export interface DiscountDefinition {
  readonly kind: string;
  readonly percent?: string | undefined;
  readonly amount?: string | undefined;
  readonly live: readonly string[];
  readonly automatic?: string | undefined;
  readonly code?: string | undefined;
  readonly codes?:
    | {
        readonly object: string;
        readonly discount: string;
        readonly word: string;
        readonly uses?: string | undefined;
        readonly active?: string | undefined;
        /** Codes kept as their hash (`codeHash`), never the code: generated single-use codes. */
        readonly hashed?: boolean | undefined;
      }
    | undefined;
  readonly who?: string | undefined;
  readonly plans?: string | undefined;
  readonly organisations?: string | undefined;
  readonly tag?: string | undefined;
  readonly objects?: string | undefined;
  readonly records?: readonly string[] | undefined;
  readonly from?: string | undefined;
  readonly until?: string | undefined;
  readonly totalUses?: string | undefined;
  readonly perPerson?: string | undefined;
  readonly minSpend?: string | undefined;
  /** On a plan (stage 170, ADR 2302): how many first payments, and a family's steps. */
  readonly payments?: string | undefined;
  readonly steps?:
    | { readonly second: string; readonly third: string; readonly later: string }
    | undefined;
  /** What is given instead of money off: in words, and a record the host grants. */
  readonly gift?: string | undefined;
  readonly giftRecord?: string | undefined;
}

/**
 * The allowance behaviour as the host enforces it (the SDK's AllowanceSpec, validated), with
 * registry field names (an object's own fields are named as declared) and spenders' objects by
 * registry name. A path is a field of the record or `relation.field`, one relation away.
 */
export type AllowanceDefinition =
  | {
      readonly kind: "holder";
      readonly person: string;
      readonly uses: string;
      readonly per: { readonly fixed: "total" | "week" | "month" } | { readonly field: string };
      readonly spendsOn: readonly {
        readonly object: string;
        readonly when: readonly AllowanceConditionDefinition[];
        /** Counted on its own, against this number of the holder's (ADR 2182). */
        readonly apart?: { readonly uses: string; readonly per: "week" | "month" } | undefined;
        /** How many uses one takes, a number of the holder's (ADR 2421). */
        readonly takes?: string | undefined;
      }[];
      readonly from?: string | undefined;
      readonly until?: string | undefined;
      /** With states: the states it can be spent in. Null: no states, always. */
      readonly live: readonly string[] | null;
      readonly zone?: string | undefined;
      /** An empty `uses` is unlimited (declared); otherwise it is none. */
      readonly emptyIsUnlimited: boolean;
      /** Numbers it gives a window of what it pays for: a name and a path (ADR 2130). */
      readonly windows?: Readonly<Record<string, string>> | undefined;
      /** When its days begin, and how many there are (ADR 2420). */
      readonly starts?: { readonly on: string; readonly days: string } | undefined;
      /** Pays only for what starts within this many hours, a number of its own (ADR 2424). */
      readonly within?: string | undefined;
    }
  | {
      readonly kind: "spender";
      readonly person: string;
      readonly holder: string;
      readonly spendIn: readonly string[];
      readonly returnIn: readonly string[];
      readonly at?: string | undefined;
      readonly copy: Readonly<Record<string, string>>;
      readonly local: {
        readonly weekday?: string | undefined;
        readonly minute?: string | undefined;
        readonly zone?: string | undefined;
      };
      readonly movedFrom?:
        | {
            readonly field: string;
            readonly state: string;
            /** Fields changed only by a move, never by an update (ADR 0764). */
            readonly fixed?: readonly string[] | undefined;
            /** The moment its windows count from, kept from the record it moved (ADR 0764). */
            readonly anchor?: { readonly field: string; readonly from: string } | undefined;
          }
        | undefined;
      /** Holders of other extensions that may pay for it (objects or extension ids). */
      readonly paidBy: readonly string[];
      /** A boolean field: while true, entering a spend state spends nothing (ADR 0506). */
      readonly waived?: string | undefined;
      /** How many uses it spends, kept on it when it is made (ADR 2120). Left out: one. */
      readonly units?: { readonly field: string; readonly from: readonly string[] } | undefined;
      /** Paid for when they come, where `when` allows it: spends nothing (ADR 2120). */
      readonly owed?:
        | { readonly field: string; readonly when: string | readonly string[] }
        | undefined;
      /** The return state the host moves it into when its holder is cooled off (ADR 0647). */
      readonly released?: string | undefined;
      /** States that mean its Person came (ADR 2420). */
      readonly came: readonly string[];
      /** What saying in time that they can't come gives (ADR 2422), with registry object names. */
      readonly makeUp?: import("@composable-os/sdk").MakeUpSpec | undefined;
    };

/** The capacity behaviour as the host enforces it (the SDK's CapacitySpec, validated). */
export interface CapacityDefinition {
  /** The number field holding the places. Empty: unlimited. */
  places: string;
  /** The relation field to the pool record, and the pool's object. */
  pool?: { field: string; object: string } | undefined;
  show: "exact" | "low" | "availability";
  /** `low`'s threshold. */
  lowAt?: number | undefined;
  /** The extension's select setting that chooses `show`; `show` while it is empty (ADR 2140). */
  showSetting?: string | undefined;
  /**
   * Who is going is shown, of those who said yes (ADR 2160): while the extension's boolean
   * `setting` is on, the record is in one of the states of `when`, and until its `until`.
   */
  going?:
    | {
        setting: string;
        until: string;
        when: { field: string; in: readonly string[] };
      }
    | undefined;
  releaseOnRefund: boolean;
  /** Places not given out for now: so many for each person giving it, some for staff (ADR 2333). */
  keeps?: CapacityKeepsDefinition | undefined;
}

/** The SDK's CapacityKeepsSpec, as declared (an object's own fields have their local names). */
export interface CapacityKeepsDefinition {
  each?:
    | {
        number: NumberFromDefinition;
        first: string;
        also?: { object: string; on: string; in: readonly string[] } | undefined;
        young?: { under: NumberFromDefinition; number: NumberFromDefinition } | undefined;
      }
    | undefined;
  staff?: { number: NumberFromDefinition; until: WindowBoundDefinition; made: string } | undefined;
}

/** The stock behaviour as the host enforces it (the SDK's StockSpec, validated), registry names. */
export interface StockDefinition {
  /** The number field holding the reorder level, and the one holding how many to order then. */
  reorderAt?: string | undefined;
  reorderQty?: string | undefined;
  show: "exact" | "low" | "availability";
  /** `low`'s threshold. */
  lowAt?: number | undefined;
  /** The extension's tool permission whose holders are told of low stock (ADR 0681); else admins. */
  notify?: string | undefined;
  /** The object whose records are its places (stage 105); undefined: the one default place. */
  places?: string | undefined;
  /** The places object's field that says which location a place is at (ADR 2452). */
  placesAt?: string | undefined;
  /** A new record is not counted until somebody starts (ADR 2451). */
  startsOff?: boolean | undefined;
}

/** The stockMoves declaration as the host enforces it (the SDK's StockMovesSpec), registry names. */
export interface StockMovesDefinition {
  move: "add" | "remove" | "set";
  /** The relation field to the record whose stock moves, and that record's object. */
  on: string;
  object: string;
  quantity: string;
  /** The state entered: this object's, or with `through`, the state of `throughObject`'s record. */
  when: string;
  through?: string | undefined;
  throughObject?: string | undefined;
  kind: "received" | "returned" | "moved_in" | "written_off" | "used" | "moved_out" | "counted";
  unitCost?: string | undefined;
  note?: string | undefined;
  /** The relation field to the place, on the record whose state moves the stock (stage 105). */
  place?: string | undefined;
}

/**
 * The sellable behaviour as the host enforces it (the SDK's SellableSpec, validated), with
 * registry field names and the granted object's registry name.
 */
export interface SellableDefinition {
  /** The number (or currency) field holding the price of one, in the currency's major unit. */
  price: string;
  /** What the price is in, when declared or the price field says; else the deployment's. */
  currency?: string | undefined;
  /** Date or datetime fields: on sale from `from` and until `until`. Either may be left out. */
  saleWindow?:
    | {
        from?: string | undefined;
        until?: string | undefined;
        /** When people on a plan may buy, ahead of `from` (ADR 2433). */
        membersFrom?: string | undefined;
      }
    | undefined;
  /** A number field: the most of one record one order may hold. */
  maxPerOrder?: string | undefined;
  /** The deposit for one and the date the balance is due; offered when both have a value. */
  deposit?: { amount: string; balanceDue: string } | undefined;
  /** What a paid line grants: one record of `object` per unit, made by the host. */
  grants?: GrantDefinition | undefined;
  /** Tax at checkout (ADR 0479): the provider's product tax code, and an event's place. */
  tax?: TaxDefinition | undefined;
  /** A plan paid for every period (ADR 0485): subscribed to, never put on an order. */
  recurring?:
    | {
        interval: "week" | "month" | "year";
        /** A number field: the days of a free first period. */
        trialDays?: string | undefined;
        /** What a subscription to it grants, kept in step with it (ADR 0510). */
        grants?: RecurringGrantDefinition | undefined;
        /** Staff may pause one, within these number fields' days (ADR 0531). */
        pause?: { minDays?: string | undefined; maxDays?: string | undefined } | undefined;
        /** The extension's number setting holding the cooling-off days (ADR 0647). */
        coolingOff?: { setting: string } | undefined;
        /** The object holding the plan's prices (ADR 2110), by registry name, and its fields. */
        prices?: PlanPricesDefinition | undefined;
        /** The object holding what someone pays once on joining (ADR 2200), and its fields. */
        joiningFees?: JoiningFeesDefinition | undefined;
        /** What leaving takes (ADR 2210): the settings and the plan's own fields. */
        leaving?: PlanLeavingSpec | undefined;
        /** What pausing takes (ADR 2220): the plan's own fields, and `reasons.object` as above. */
        pausing?: PlanPausingSpec | undefined;
        /** One payment day for everybody (ADR 2112): the settings and the plan's own fields. */
        payDay?:
          | { settings: PayDayFieldsDefinition; plan?: PayDayFieldsDefinition | undefined }
          | undefined;
        /** When its holder gets too old for it (ADR 2233): the plan's own fields. */
        tooOld?: { what: string; plan: string; price?: string | undefined } | undefined;
      }
    | undefined;
  /** A boolean field: while true, a Person buys the record once across the object (ADR 0512). */
  onePerPerson?: string | undefined;
  /** Beside it, a number field: they may have another after so many months (ADR 2471). */
  onceEvery?: string | undefined;
  /** A paid line moves the record it was started for (ADR 0560): the SDK's MovesSpec. */
  moves?: MovesDefinition | undefined;
  /** Used in person or online; left out of a manifest, online (stage 171, ADR 2310). */
  usedIn: UsedInDefinition;
  /**
   * What kind of sale it is in the finance reports and when its money is earned (ADR 0792), with
   * the defaults filled (category `other`, `at_sale`). `at` is a path as declared.
   */
  finance: {
    category: { key: string; label: string };
    earned: "at_sale" | "over_period" | "per_use" | "at_date";
    at?: string | undefined;
  };
  /** What members pay (ADR 2430): the SDK's MemberPriceSpec. Paths, for an object with `moves`. */
  memberPrice?: { price: string; plans?: string | undefined } | undefined;
  /** One may cost nothing (ADR 2431): any of them, or only at the member price. */
  mayBeFree?: true | "members" | undefined;
  /** The buyer says what they pay (ADR 2432); `cause` is a path as declared. */
  payWhatYouLike?:
    | {
        on: string;
        least?: string | undefined;
        suggested?: string | undefined;
        cause?: string | undefined;
      }
    | undefined;
  /** Who each one is for (ADR 2433): `of` a relation field, the limits paths as declared. */
  people?:
    | {
        of?: string | undefined;
        each?: string | undefined;
        family?: string | undefined;
        others?: string | undefined;
      }
    | undefined;
  /** What giving one up gives back (ADR 2434): paths as declared. */
  pullOut?:
    | {
        at: string;
        moneyDays: string;
        moneyPart?: string | undefined;
        creditHours: string;
        creditPart?: string | undefined;
      }
    | undefined;
  /** Goods (ADR 0682): `soldIn` a path to a select of online, in_person, both, as declared. */
  goods?: { soldIn?: string | undefined } | undefined;
  /** A delivery option (ADR 0682): its kind, free over, countries and active fields. */
  delivery?:
    | {
        kind: string;
        freeOver?: string | undefined;
        countries?: string | undefined;
        active?: string | undefined;
      }
    | undefined;
}

/** Where a plan's prices are (ADR 2110): the SDK's PlanPricesSpec, `object` a registry name. */
export interface PlanPricesDefinition {
  object: string;
  plan: string;
  amount: string;
  unit: string;
  count: string;
  lengthUnit: string;
  length: string;
  next?: string | undefined;
  /** The price somebody moves to when they stop being who this one is for (stage 170, ADR 2302). */
  after?: string | undefined;
  shown?: string | undefined;
  order?: string | undefined;
  saleWindow?: { from?: string | undefined; until?: string | undefined } | undefined;
  contract?: string | undefined;
  stops?: string | undefined;
  leaveAmount?: string | undefined;
  /** This price's own pausing (ADR 2220). */
  pause?: { rule: string; max: string; most: string; amount: string } | undefined;
}

/** Where a plan's joining fees are (ADR 2200): the SDK's JoiningFeesSpec, `object` as above. */
export interface JoiningFeesDefinition {
  object: string;
  plan: string;
  price?: string | undefined;
  name: string;
  amount: string;
  order?: string | undefined;
  kept?: string | undefined;
}

export interface PayDayFieldsDefinition {
  day: string;
  weekday: string;
  date: string;
  first: string;
}

/** What an order does to the record it was started for (ADR 0560), with registry names. */
export interface MovesDefinition {
  held: string;
  paid: string;
  expired: string;
  refund: readonly string[];
  /** A number path (up to two relations) and the extension's setting when it is empty. */
  price?: { field?: string | undefined; setting?: string | undefined } | undefined;
  /** A text path: the order line's title. */
  title?: string | undefined;
  /** A read-only text field: the order's id. */
  order?: string | undefined;
  /** A guest's record is held with no Person until its order is paid (ADR 0560). */
  guest?: boolean | undefined;
  /** The extension's number setting: the percent of the claimed record's places guests may hold. */
  holdCap?: { setting: string } | undefined;
  /** The extension's number setting: the minutes it is held while it is paid for (stage 171). */
  hold?: { setting: string } | undefined;
  /** A read-only datetime field: when it was paid. */
  paidAt?: string | undefined;
  /** What the extension's own tool may send besides what a customer writes (stage 171). */
  tool?: { price: boolean; sets: readonly string[] } | undefined;
}

/** What is used in person, so paid for by card in the phone app (ADR 2310): the SDK's UsedInSpec. */
export type UsedInDefinition =
  | "in_person"
  | "online"
  | { online: readonly { first: readonly string[]; in: readonly (string | boolean)[] }[] };

/** The SDK's RecurringGrantSpec with the granted object's registry name (ADR 0510). */
export interface RecurringGrantDefinition {
  object: string;
  set: Readonly<Record<string, string>>;
  from?: string | undefined;
  until?: string | undefined;
  states: Readonly<
    Record<"trialing" | "active" | "past_due" | "unpaid" | "paused" | "ended", string>
  >;
  /** The plan's relation to what is given free with it, once a person (ADR 2474). */
  also?: string | undefined;
}

/** The SDK's TaxSpec with registry field names. */
export interface TaxDefinition {
  code: string;
  place?:
    | {
        /** A relation of the sellable object; the address fields are on the record it names. */
        via?: string | undefined;
        country: string;
        region?: string | undefined;
        postcode?: string | undefined;
        city?: string | undefined;
        line1?: string | undefined;
      }
    | undefined;
}

/** Where a granted record's field gets its value (the SDK's GrantSource). */
export type GrantSource = string;

export interface GrantDefinition {
  /** The granted object's registry name (`<extension>.<object>`). */
  object: string;
  /** Registry field name of the granted object → where its value comes from. */
  set: Readonly<Record<string, GrantSource>>;
  /** The state what was granted moves to when the order is refunded in full or cancelled. */
  void: string;
  /** The granted object's from and until fields the host writes, and its days (ADR 0511). */
  valid?:
    | {
        from?: string | undefined;
        until?: string | undefined;
        days?: string | undefined;
        /** When its days begin, how long it can wait to, and how far ahead a first day (ADR 2420). */
        starts?: string | undefined;
        startWithin?: string | undefined;
        firstDay?: string | undefined;
      }
    | undefined;
}

/** A stage behaviour as the host enforces it (the SDK's StagesSpec, validated). */
export interface StagesDefinition {
  field: string;
  stage: {
    type: string;
    order: string;
    requiredFields?: string | undefined;
    probability?: string | undefined;
    group?: string | undefined;
  };
  group?: string | undefined;
  probability?: { field: string; overridden: string } | undefined;
  closedDate?: string | undefined;
  status?: string | undefined;
  requiredByType?: Partial<Record<"open" | "won" | "lost", readonly string[]>> | undefined;
  defaultGroupSetting?: string | undefined;
}

/** A state machine as the host enforces it (the SDK's StatesSpec, validated). */
export interface StatesDefinition {
  /** The select field holding the state. */
  field: string;
  initial: string;
  moves: readonly {
    from: string | readonly string[];
    to: string;
    by: readonly ("staff" | "customer" | "host")[];
    requires?: readonly string[] | undefined;
    final?: boolean | undefined;
    window?: WindowDefinition | undefined;
    staffOnly?: string | readonly string[] | undefined;
    /** This extension's tools that may also make it, for the person who called them (ADR 0513). */
    tools?: readonly string[] | undefined;
    /** Its window binds staff too (ADR 0507). */
    bindsStaff?: boolean | undefined;
    /** A customer's own window, in place of `window` (ADR 2121). */
    customerWindow?: WindowDefinition | undefined;
    /** A boolean setting: off, a customer may not make it (ADR 2262). */
    customerIf?: string | undefined;
  }[];
  /** Rules on every create (ADR 0503). */
  create?:
    | {
        in?: Readonly<Record<string, readonly ("staff" | "customer" | "host")[]>> | undefined;
        window?: WindowDefinition | undefined;
        staffOnly?: string | readonly string[] | undefined;
        /** While any is true nobody but the host creates one (ADR 0507). */
        closed?: string | readonly string[] | undefined;
        /** Fields every create gives a value, emptied later only by erase (ADR 0764). */
        requires?: readonly string[] | undefined;
        /** At least one of these is given while a flag of what it is for is true (ADR 2342). */
        requiresOne?: { when: string; fields: readonly string[] } | undefined;
      }
    | undefined;
  /** Moves asked for by name, resolved by the host (ADR 0503). */
  requests?: Readonly<Record<string, readonly string[]>> | undefined;
  /**
   * A relation (one record) to another object of this extension whose record this one keeps out
   * of the Trash while it is in a guarded state (ADR 0863, amended): an open fault holds its item.
   */
  holds?: string | undefined;
  /** A cascade from the record a relation points to (ADR 0507). */
  follows?:
    | {
        relation: string;
        when: Readonly<Record<string, string>>;
        from: readonly string[];
      }
    | undefined;
  /** Moves the host makes once a moment has passed (ADR 0550). */
  after?:
    | readonly {
        from: string | readonly string[];
        to: string;
        at?: string | undefined;
        minutesAfter?: number | undefined;
        ifAnyIn?: readonly string[] | undefined;
        /** Only while each of these fields has a value (ADR 0764). */
        ifSet?: readonly string[] | undefined;
        /** Due so long before `at`, and made no later than `lateBy` minutes after (ADR 2330). */
        minutesBefore?: NumberFromDefinition | undefined;
        lateBy?: number | undefined;
        /** Only a record in its state since before the moment (ADR 2331). */
        sinceBefore?: boolean | undefined;
        when?:
          | readonly {
              field?: string | undefined;
              setting?: string | undefined;
              in: readonly (string | boolean)[];
            }[]
          | undefined;
        unless?: readonly string[] | undefined;
        ifFewer?:
          | { object: string; on: string; states: readonly string[]; than: NumberFromDefinition }
          | undefined;
        sets?: Readonly<Record<string, string>> | undefined;
        /** Only while what this relation names has one to be had (ADR 2450). */
        ifFree?: { of: string; in?: readonly string[] | undefined } | undefined;
      }[]
    | undefined;
}

/** A number read from the record's own field, else the extension's setting. */
export interface NumberFromDefinition {
  field?: string | undefined;
  setting?: string | undefined;
}

/** A number a window is worked out from (the SDK's WindowNumber, ADR 0505). */
export type WindowNumberDefinition =
  | number
  | string
  | {
      /** Read before `field`: while it has a value, that is the number. */
      first?: string | undefined;
      field?: string | undefined;
      setting?: string | undefined;
      /** A number the Person's holders give (`allowance.holds.windows`, ADR 2130). */
      held?: string | undefined;
      /** The setting for someone holding nothing that covers it. */
      unheld?: string | undefined;
      /** Never more than this other number, less so many (the SDK's WindowNumberFrom). */
      within?:
        | { field?: string | undefined; setting?: string | undefined; less: number }
        | undefined;
    };

/** One end of a window (the SDK's WindowBound): field paths, numbers in days and minutes. */
export type WindowBoundDefinition =
  | string
  | {
      at: string;
      daysBefore?: WindowNumberDefinition | undefined;
      /** The local time of that day, minutes from midnight; empty, the same time (ADR 2130). */
      atMinute?: WindowNumberDefinition | undefined;
      minutesBefore?: WindowNumberDefinition | undefined;
      minutesAfter?: WindowNumberDefinition | undefined;
      /** Something early in the day has its moment the evening before (ADR 2241). */
      nightBefore?:
        | {
            startsBefore: NightNumberDefinition;
            at: NightNumberDefinition;
            unless?: string | undefined;
          }
        | undefined;
      zone?: string | undefined;
      /** A datetime that is the moment when it is later than the one worked out (ADR 2253). */
      orLater?: string | undefined;
    };

export interface NightNumberDefinition {
  field?: string | undefined;
  setting?: string | undefined;
}

/** When a customer may make a move or a create (the SDK's MoveWindow). */
export interface WindowDefinition {
  from?: WindowBoundDefinition | undefined;
  until?: WindowBoundDefinition | undefined;
}

/** The SDK's ClaimsSpec with the registry names of the relation and the object it points to. */
export interface ClaimsDefinition {
  /** The relation field (one record) to the record whose places are claimed. */
  on: string;
  /** That record's object, which declares a capacity. */
  object: string;
  held: readonly string[];
  confirmed: readonly string[];
  /** A waitlist on the claimed record's places (ADR 0520). */
  waitlist?: WaitlistDefinition | undefined;
  /** A tick box that has the record hold no place (ADR 2142), and when it may be ticked. */
  unless?: { field: string; allowed: FirstChoice } | undefined;
}

/** The SDK's WaitlistSpec, with registry field names. */
export interface WaitlistDefinition {
  state: string;
  promote: string;
  until: WindowBoundDefinition;
  promotedAt?: string | undefined;
  passedOverAt?: string | undefined;
  passedOverReason?: string | undefined;
  /** The datetime that says who is next where it is set, else when each was made (ADR 2252). */
  order?: string | undefined;
  /** The most who may wait, by a customer's own join; no number, no limit (ADR 2252). */
  most?: WindowNumberDefinition | undefined;
  drop?:
    | { until: string; minutes: WindowNumberDefinition; late: WindowBoundDefinition }
    | undefined;
  offers?: WaitlistOffersDefinition | undefined;
}

/** The SDK's WaitlistOffers, with registry names. */
export interface WaitlistOffersDefinition {
  way: { field?: string | undefined; setting: string };
  minutes: WindowNumberDefinition;
  quiet?: { from: string; until: string; zone?: string | undefined } | undefined;
  askedAt: string;
  answerBy: string;
  answer: string;
  answeredAt: string;
  toldAt: string;
  watch?:
    | { object: string; on: string; person: string; active: string; toldAt: string }
    | undefined;
}

/** The limits behaviour as the host enforces it (the SDK's LimitsSpec, validated, ADR 2131). */
export interface LimitsDefinition {
  person: string;
  states: readonly string[];
  starts: string;
  ends: string;
  zone?: string | undefined;
  atOnce?: string | undefined;
  inDay?: string | undefined;
  inRow?: string | undefined;
  overlap?: string | undefined;
}

/** The SDK's RepeatsSpec as the host reads it: names are the declaring extension's own. */
export type RepeatsDefinition = import("@composable-os/sdk").RepeatsManifest;

/** The SDK's UniqueSpec: fields and states by name. */
export interface UniqueDefinition {
  fields: readonly string[];
  states?: readonly string[] | undefined;
  /** Its text fields kept trimmed and in upper case by the host: case and spaces never count (ADR 0864). */
  fold?: boolean | undefined;
  /** Counts only records where this field is empty (ADR 0502, amended 2026-12-24). */
  whenEmpty?: string | undefined;
}

/**
 * The SDK's StaffedSpec (ADR 0621) with registry names: fields are the object's own (local names
 * are registry names), and `who.object` is the registry name of the record holding the account
 * when the person is a relation (a class's coach profile).
 */
export interface StaffedDefinition {
  who: { field: string; account?: string | undefined; object?: string | undefined };
  starts: string;
  ends: string;
  zone?: string | undefined;
  kind: string;
  live: readonly string[];
  place?: string | undefined;
  pattern?: { link: string; who: string } | undefined;
  payBefore?: { field: string } | undefined;
  payAfter?: { field: string } | undefined;
  /** Minutes kept free before and after, in the claim (ADR 0760): `kind.field` number paths. */
  claimBefore?: { field: string } | undefined;
  claimAfter?: { field: string } | undefined;
  /** A live shift with a person must have an account (ADR 0760). */
  account?: "required" | undefined;
  /** Its title may name a client: off the roster for others, never offered (ADR 0761). */
  private?: boolean | undefined;
  /**
   * Booked at free times (ADRs 0762 and 0763): `length`, `step` and `rooms` are `kind.field`
   * paths, `client` a field of the object, `closedBy.object` the closures' registry name.
   */
  open?: StaffedOpenDefinition | undefined;
  /** What shows a shift was worked (ADR 0627): `object` is the evidence object's registry name. */
  evidence?: { object: string; link: string; by: string } | undefined;
  /**
   * The relation whose record's time this shift is (ADR 0751: a crew place's visit), and that
   * record's object (registry name): the host copies its starts, ends, zone and kind.
   */
  timesFrom?: string | undefined;
  timesFromObject?: string | undefined;
}

/** The SDK's StaffedOpenSpec with the closures' registry name (ADRs 0762 and 0763). */
export interface StaffedOpenDefinition {
  length: {
    field: string;
    /** A length of the kind a shift may name instead of the kind's own (ADR 2120). */
    choice?: { by: string; field: string; of: string } | undefined;
  };
  step?: { field: string } | undefined;
  rooms?: { field: string } | undefined;
  client?: string | undefined;
  closedBy?: { object: string; from: string; until: string; at?: string | undefined } | undefined;
  /** The SDK's StaffedHeldSpec (ADR 2341), `object` a registry name. */
  held?: StaffedHeldSpec | undefined;
  customer?: true | undefined;
}

/** The SDK's OccupiesOpenSpec (ADR 2181), with the registry name of what `length.by` names. */
export interface OccupiesOpenDefinition {
  person: string;
  /** Fields of the thing, but for `length`: this record's relation to one of its lengths. */
  when: string;
  length: { by: string; field: string; of: string; object: string };
  step?: string | undefined;
  ahead?: string | undefined;
  inDay?: string | undefined;
  inWeek?: string | undefined;
  inRow?: string | undefined;
}

/**
 * The SDK's OccupiesSpec (ADR 0765) with registry names: fields are the object's own, `thingObject`
 * is the registry name of what `thing` names, and a margin read through a relation (`via`) names
 * its object (`viaObject`) and that object's number field (`field`).
 */
export interface OccupiesDefinition {
  thing: string;
  thingObject: string;
  starts: string;
  ends: string;
  live: readonly string[];
  before?: OccupiesMargin | undefined;
  after?: OccupiesMargin | undefined;
  /** Boolean fields of the thing: it is claimed while one of them is on; left out, always. */
  only?: readonly string[] | undefined;
  /** How many people a record brings, the most that fit, and whether they share it (ADR 2180). */
  people?: { field: string; most: string; shared: string } | undefined;
  /** The thing's free times are customers' to book (ADR 2181). */
  open?: OccupiesOpenDefinition | undefined;
  /** Live states the room calendar shows as provisional (ADR 0844); the claim is the same. */
  provisional?: readonly string[] | undefined;
  /**
   * What the room calendar shows for a record (ADR 0844): a field of the record, or of what `via`
   * names (`viaObject`). Left out, the object's label.
   */
  title?: { field: string; via?: string | undefined; viaObject?: string | undefined } | undefined;
}

/** The SDK's CalendarEntrySpec (ADR 0891): paths of field names from the object, as declared. */
export interface CalendarEntryDefinition {
  starts: string;
  ends: string;
  title: string;
  place?: string | undefined;
  live: readonly string[];
  zone?: string | undefined;
  who?: string | undefined;
  /** Who comes with them, the adult with a child, and that person (stage 167). */
  with?: string | undefined;
  withPerson?: string | undefined;
  /** What each state is called in the customer's own list (ADR 2020). */
  says?: Readonly<Record<string, CalendarWord>> | undefined;
}

/**
 * A path from a record to a location (ADR 0911): `field`, a relation to one location, of the
 * record itself, or with `via` (a relation of the record to one record of `viaObject`, registry
 * names) of the record it names.
 */
export interface LocationPath {
  field: string;
  via?: string | undefined;
  viaObject?: string | undefined;
}

/** A margin of a claim on a thing, in minutes: a field of the record, or of what `via` names. */
export interface OccupiesMargin {
  field: string;
  via?: string | undefined;
  viaObject?: string | undefined;
}

/**
 * The SDK's ChecklistsSpec (ADR 0650): `template` is the checklist field, on this object or (with
 * `via`, a relation field of this object) on `viaObject`, the registry name of what it names.
 */
export interface ChecklistsDefinition {
  template: { field: string; via?: string | undefined; viaObject?: string | undefined };
  who: string;
  opens: string;
  closes: string;
  live: readonly string[];
  /** Who oversees its runs (ADR 0861): a restricted permission of the pack; absent, who rosters. */
  oversees?: string | undefined;
  /** States a record enters only once its run is done (ADR 0861). */
  requiredFor?: readonly string[] | undefined;
  /** The state the host moves a live record to when its run is closed missed (ADR 0861). */
  onMissed?: string | undefined;
}

/**
 * The SDK's WorkedOnSpec (ADR 0850): field names are local (as `staffed`'s are); `partOfObject` is
 * the registry name of the record a staffed visit's time also counts to, when declared.
 */
/**
 * The SDK's BillableSpec (ADR 0757), with the registry name of the object its records belong to
 * (`ofObject`: a job). Field names are this object's, and `billTo`, `invoicedAt` and `takes.by`
 * that object's.
 */
export interface BillableDefinition {
  of: string;
  ofObject: string;
  billTo: { person: string; organisation?: string | undefined };
  invoicedAt?: string | undefined;
  description: string;
  quantity: string;
  unit?: string | undefined;
  unitPrice: string;
  taxCode?: string | undefined;
  claimable: string;
  billed: string;
  invoice: string;
  takes?:
    | { by: string; field: string; when: Readonly<Record<string, readonly string[]>> }
    | undefined;
  permission: string;
}

export interface WorkedOnDefinition {
  live: readonly string[];
  title: string;
  kind?: string | undefined;
  place?: string | undefined;
  readers: string;
  partOf?: string | undefined;
  partOfObject?: string | undefined;
}

/** The SDK's RecurringScheduleSpec with the objects' registry names (ADR 0500). */
export interface RecurringDefinition {
  /** The generated object's registry name. */
  generates: string;
  link: string;
  rule: {
    weekdays?: string | undefined;
    time: string;
    length?: string | undefined;
    from: string;
    until?: string | undefined;
    zone?: string | undefined;
    /** The interval rule (ADR 0860): a select of week, month, year; every N; the day and month. */
    unit?: string | undefined;
    every?: string | undefined;
    day?: string | undefined;
    month?: string | undefined;
    /** The length in whole days instead of minutes. */
    lengthDays?: string | undefined;
  };
  into: {
    starts: string;
    ends?: string | undefined;
    zone?: string | undefined;
    changed?: string | undefined;
  };
  copy: Readonly<Record<string, string>>;
  cancel: string;
  ended?: { field: string; in: readonly string[] } | undefined;
  /** The closure object's registry name and its date fields. */
  closures?:
    | {
        object: string;
        from: string;
        until: string;
        at?: string | undefined;
        /** Fields of each record a closure cancels, by the closure's field each is filled from. */
        copy?: Readonly<Record<string, string>> | undefined;
      }
    | undefined;
  /** Whoever else goes with each made record, every time (stage 173, ADR 2334). */
  also?: { object: string; on: string; every: string } | undefined;
  horizonDays: number;
  /** The horizon is never less than the largest value of this object's number field (days). */
  horizonAtLeast?: { object: string; field: string } | undefined;
  /** The extension's number setting (days) that sets the horizon when it holds a value (ADR 0626). */
  horizonSetting?: { extension: string; name: string } | undefined;
}

export function defineObject<const O extends ObjectDefinition>(object: O): O {
  const names = new Set<string>();
  for (const field of object.fields) {
    if (names.has(field.name)) throw new Error(`${object.name}: duplicate field ${field.name}`);
    names.add(field.name);
    if ((field.filterable || field.sortable) && !field.column && !field.related) {
      throw new Error(`${object.name}.${field.name}: filterable fields need a column or related`);
    }
    if (field.sortable && !field.column) {
      throw new Error(`${object.name}.${field.name}: only single-valued fields can be sortable`);
    }
    if (field.type === "enum" && !field.enumValues?.length) {
      throw new Error(`${object.name}.${field.name}: enum fields need enumValues`);
    }
  }
  if (!names.has(object.defaultSort.field)) {
    throw new Error(`${object.name}: default sort field ${object.defaultSort.field} is unknown`);
  }
  return object;
}

export function getField(object: ObjectDefinition, name: string): FieldDefinition | undefined {
  return object.fields.find((field) => field.name === name);
}

/** Names of the fields flagged `track: "timeline"`. */
export function timelineFields(object: ObjectDefinition): string[] {
  return object.fields.filter((field) => field.track === "timeline").map((field) => field.name);
}

// Access (stage 42, ADR 0477): its rules are visibility/access.ts's.
/** A source of kind `record`: the caller's own record of `via` (see the header). */
export interface RecordAccessSource {
  readonly kind?: "record" | undefined;
  readonly via: string;
  readonly field: string;
  readonly through?: string | undefined;
  readonly states?: readonly string[] | undefined;
  readonly until?: string | undefined;
}

/** A source of a kind the host provides (`registerAccessSource`). */
export interface KindAccessSource {
  readonly kind: string;
  readonly options?: Readonly<Record<string, unknown>> | undefined;
  readonly via?: undefined;
}

export type AccessSource = RecordAccessSource | KindAccessSource;

/** Who holds access to an object's records (ADR 0477), as declared. */
export interface AccessDeclaration {
  readonly sources: readonly AccessSource[];
}

/**
 * The SDK's IntakeSpec (ADR 0720): field names are the object's own; a submission's `formObject`
 * is the registry name of the form object its `form` relation names.
 */
export type IntakeDefinition =
  | import("@composable-os/sdk").IntakeFormSpec
  | (import("@composable-os/sdk").IntakeSubmissionSpec & { formObject: string })
  | import("@composable-os/sdk").IntakeDestinationSpec;
