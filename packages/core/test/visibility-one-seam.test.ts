// Stage 22, acceptance criterion 3 (ADR 0244, ADR 0410): records are read through the visibility
// seam and nowhere else. This test reads the source of packages/core and fails when a file
// outside `src/visibility/` reads a `rec_*` view or a core record table, unless the read is on
// the list below of reads still to be moved, with the reason it has not moved yet.
//
// The list is a ratchet. A new read in a listed file changes its count and fails; so does a file
// that is not listed. When you move a read onto the seam, lower the count (or delete the line).
// Never raise a count to make this pass: read through `visibleSource(ctx, object)` instead, or
// `orgReader(db)` for work that has no caller.
import { describe, expect, it } from "vitest";

const sources = import.meta.glob("../src/**/*.ts", {
  query: "?raw",
  import: "default",
  eager: true,
}) as Record<string, string>;

/** Tables that hold records or parts of records. `rec_*` views and `x_*` tables are matched by prefix. */
const RECORD_TABLES = [
  "core_person",
  "core_person_emails",
  "core_person_phones",
  "core_organisation",
  "core_organisation_domains",
  "core_organisation_addresses",
  "core_affiliation",
  "core_activity",
  "core_activity_links",
  "core_task",
  "core_task_links",
  "core_record_tags",
  "core_base_people",
  "core_base_organisations",
  "core_base_activities",
  "core_base_tasks",
  // Stage 25 (ADR 0427): orders and their lines are records.
  "core_order",
  "core_order_line",
  // Stage 28 (ADR 0444): media items are records.
  "core_media",
  // Stage 35 (ADR 0730): quotes, invoices and credit notes, and their lines.
  "core_quote",
  "core_quote_line",
  "core_invoice",
  "core_invoice_line",
  "core_credit_note",
  "core_credit_note_line",
];

// `rec_user` is the staff directory, not a record: no object declares it, and it is read by
// staff-only operations (user.list, owner pickers).
const NAMED = `(?:rec_(?!user\\b)[a-z0-9_]+|x_[a-z0-9_]+|(?:${RECORD_TABLES.join("|")})(?![a-z0-9_]))`;
const READS = [
  // Kysely: selectFrom("rec_person"), leftJoin("core_person as p", …)
  new RegExp(`\\b(?:selectFrom|innerJoin|leftJoin|rightJoin|fullJoin)\\(\\s*["'\`]${NAMED}`, "g"),
  // SQL text: FROM rec_person, JOIN core_task t
  new RegExp(`\\b(?:FROM|JOIN)\\s+${NAMED}`, "g"),
  // An object's view or table named through the registry: object.source, viewOf(…), objectTableOf(…)
  /\b(?:selectFrom|innerJoin|leftJoin)\(\s*[A-Za-z_.]+\.source\b/g,
  /\bsql\.table\(\s*[A-Za-z_.]+\.source\b/g,
  /\b(?:FROM|JOIN)\s+\$\{\s*sql\.(?:table|ref|raw)\(/g,
  // The same in SQL text put together by hand: FROM ${ident(object.source)}
  /\b(?:FROM|JOIN)\s+\$\{\s*ident\(\s*[A-Za-z_.]+\.source\b/g,
];

/** Reads of a record view or table in `text`, comments ignored. */
function recordReads(text: string): string[] {
  const code = text
    .split("\n")
    .filter((line) => !/^\s*(\/\/|\*|\/\*)/.test(line))
    .join("\n");
  return READS.flatMap((pattern) => [...code.matchAll(pattern)].map((m) => m[0]));
}

const WHY = {
  /** SQL text run by `query.sql`, dashboards and routines. Stage 14a rewrites it at the seam's second door. */
  sql: "door 2 (stage 14a): SQL text run by query.sql, dashboards and routines",
  /** Reads for a caller that get their scope in stage 14a: summaries, duplicates, memory. */
  later: "stage 14a: a read for a caller that takes its scope there",
  /**
   * Rows that belong to a record (emails, links, tags, affiliations), reached from a record that
   * was itself read through the seam. Stage 14a gives them their parents' scope (ADR 0244).
   */
  part: "inherited: parts of a record, reached from one already read",
  /**
   * On hold (stage 146, ADR 2060): whether a Person the host was given owes money past its date,
   * a yes or no and never the order.
   */
  owing: "on hold: whether a Person the host was given owes money past its date",
  /**
   * Parents and children (ADRs 2230 to 2234): the names, date of birth and address of a child a
   * parent added or a live link covers, read after the operation checked that link (or staff's
   * permission), and the host's own birthday jobs. A parent is never shown a match.
   */
  family: "parents and children: a Person reached through a checked family link or a host job",
  /** Scheduled and background work for the whole org, with no caller (ADR 0244: org-wide). */
  org: "org-wide: a job or check with no caller",
  /** A staff write reading what it is about to change: uniqueness, snapshots, merge, import, erase. */
  write: "staff write path: uniqueness, snapshots, merge, import, erase",
  /**
   * The host's own code for orders (ADR 0427, ADR 0428): the order it is about to move or apply
   * a payment to, and an order whose caller it has itself established (their own through the
   * seam first, or the order's token). What a caller is answered with is what a customer may
   * read of an order.
   */
  host: "host code for orders: the order it is about to change, or one the caller proved is theirs",
  /**
   * A kind of access source the seam itself asks (ADR 0477's `registerAccessSource`): which of
   * the ids `holdsAccess` was given are live records of the object, answered only to the seam.
   */
  access: "an access source the seam asks: which of the ids it was given are live records",
  /**
   * Agreements (stage 44, ADR 0642): whether a Person the host already has (the caller's own, a
   * live dependant the seam's family gave, or one staff named) is in the Trash, a minor, and
   * their display name for staff. Never a list of anyone else.
   */
  agreements: "agreements: the Trash, minor and name facts of a Person the host was given",
  /**
   * Quotes, invoices and credit notes (stage 35, ADR 0730), staff only: the issuing batch's
   * check that the document is still a draft, and which tax rate keys documents' lines use
   * (keys, never a document) when an admin changes the rates.
   */
  invoices: "invoices: host code for a document it is numbering, or the rate keys lines use",
  /**
   * Quotes, invoices and credit notes (stage 35, review of PR #460), staff only: a document is
   * first read through the seam (its `rec_*` view), then its table for the columns that view
   * leaves out by design (the bill-to as printed, notes, the business's snapshot, its version)
   * and its lines, the document's own parts; and a bill-to's affiliation with its organisation.
   */
  documents:
    "documents: what a document's rec_ view leaves out, and its lines, after the seam read it",
  /**
   * The shared inbox (stage 36, ADR 0740): a conversation's own messages and notes, its Person's
   * name, and what an erase or a sender's link moves, each read after the conversation itself
   * passed the inbox's rule (private: admins and whoever has it). Staff only.
   */
  inbox: "inbox: a conversation's own messages and its Person's name, after its own rule",
  /**
   * A person's texts (stage 98, ADR 1320), staff only: that the Person a text is to or from is
   * live, and their name, read under `texts:read` or `texts:send` (admins and members, who read
   * every Person); for a pack role, only after the looks-after limit passed in the handler. The
   * minute's step and the matching of a reply to who holds its number have no caller.
   */
  texts: "texts: the Person a text is to or from, under texts:read or texts:send, or no caller",
  /**
   * Check-in codes (stage 51 step 3, ADR 0783): whether a Person a code, card or PIN names is
   * live, and their names to compare with the name typed, answered to host code only; a member's
   * own and their dependants' given names for their own app; that a Person staff named exists.
   */
  codes:
    "check-in codes: a Person a code names is live, names compared, given names for their own app",
  /**
   * The booking system's copy (stage 65, ADR 0922): which live Persons hold an address, by its
   * folded form, to match an outside person to one by address. Answered to host code only, ids
   * only, never to a caller.
   */
  outside: "booking-system matching: the live Persons holding an address, ids only, to host code",
  /**
   * A pack role's limit (ADR 0889): which People the staff account looks after, read to narrow
   * what its role reaches, never answered to anyone.
   */
  role: "a pack role's limit (the People its holder looks after, the records naming its holder), to narrow a staff read",
  /**
   * The public-write door (stage 29, ADRs 0720 and 0721): the counts its caps and spam rule take
   * of a form's submissions, and the empty fields of a Person the host itself matched. Nothing it
   * reads is answered to the caller.
   */
  intake: "the public-write door: its counts, and a Person the host matched",
  /**
   * Finance (stage 52, ADRs 0794 and 0796): the business's own figures, read org-wide from
   * orders, their lines and the name of whose order a refund was, answered only to an account
   * holding `finance:read`, never to a customer or the public.
   */
  finance: "finance: the business's figures, org-wide, for finance:read holders only",
  /**
   * A birthday (stage 53, ADR 0803): the caller's own Person's day and month, kept in no view the
   * seam's customer fields read, for `me.birthday.get` and `me.birthday.set` only.
   */
  birthday: "a birthday: the caller's own Person's day and month, in no view the seam reads",
  /**
   * Ages (stage 144, ADRs 2040 and 2041): the first name of the Person a refusal is about (the
   * caller, someone they act for, or one staff are booking), and the birthday of the Person whose
   * date of birth is being set, after the operation settled who may. With a child (stage 167, ADR
   * 2270): the first names of the adults linked to them, once the child is settled.
   */
  ages: "ages: the name a refusal says, and the birthday a date of birth sets, of one settled Person",
  /**
   * Who can have something (stage 170, ADRs 2300 and 2301), about one settled Person: whether they
   * have a family, how many of a parent's children came before them, and the first name a refusal
   * says; and the names of whose cards wait to be checked, for `proof:check` holders only.
   */
  who: "who can have something: family facts and the name of one settled Person, and whose card waits",
  /**
   * Photos, whom to call and care details (stage 178, ADRs 2382 and 2383): after the operation
   * settled who may read one Person's, the name of who gave an answer; and, for a list a pack
   * declares, the list's own record and the People on it, to check that the one asked for is there.
   */
  care: "care: who answered for one settled Person, and who is on a pack's declared list",
  /**
   * Warnings (stage 180, ADR 2400): the given names of the caller's own Person and of a child
   * linked to them now, beside their own warnings; and for `people:hold` staff, whose words an
   * answer is and what the Person last paid, after the Person was read through the seam.
   */
  warnings:
    "warnings: whose a warning or an answer is, for them, their parent or people:hold staff",
  /**
   * The accounting outbox's runner (stage 61 step 6, ADR 1660), org-wide with no caller: an issued
   * invoice or credit note it sends to the books, its lines and its bill-to as printed, which the
   * `rec_*` views do not carry (the bill-to's own columns; lines are no object).
   */
  accounting: "accounting: the runner's read of an issued document it sends to the books",
  /**
   * Late cancels and no-shows (stage 164, ADR 2240): one Person's own bookings counted, the
   * bookings of the class a late cancel gave its place back to, the day a Person joined, and what
   * the minute step settles. The caller read the booking, or the Person, through the seam first;
   * what is answered is a number, or why one cost nothing, never anyone else's booking.
   */
  misses: "misses: a count of a settled Person's bookings, whether a place was taken, what is due",
} as const;
type Why = (typeof WHY)[keyof typeof WHY];

/**
 * Reads not yet on the seam: file → how many, and why. All of it is code only staff can reach:
 * an operation is closed to customers and the public unless it says otherwise (ADR 0402), and
 * test/audiences-isolation.test.ts proves the ones that are open read nothing of anyone else's.
 */
const REMAINING: Record<string, [reads: number, why: Why]> = {
  // Stage 36 (ADR 0740): a conversation's activities queued in one statement when it is marked
  // private or not.
  "ai/embedding.ts": [10, WHY.org],
  // Stage 36 (ADR 0740): a private mark deletes the summaries built from its conversation's
  // activities, found by the conversation in one statement.
  "ai/summaries.ts": [17, WHY.later],
  "misses/count.ts": [6, WHY.misses],
  "misses/settle.ts": [2, WHY.misses],
  "operations/misses.ts": [4, WHY.misses],
  "finance/book.ts": [9, WHY.finance],
  "accounting/documents.ts": [5, WHY.accounting],
  "accounting/readback.ts": [1, WHY.accounting],
  // Stage 32b (ADR 0493): a spend checks its Person is not in the Trash, in the write's own path.
  "ages/adults.ts": [2, WHY.ages],
  "ages/enforce.ts": [1, WHY.ages],
  "who-can/enforce.ts": [1, WHY.who],
  "who-can/facts.ts": [3, WHY.who],
  "agreements/due.ts": [2, WHY.agreements],
  // Stage 44 step 4 (ADR 0645): the signed PDF names whom it is for, and a paper copy goes to
  // the Person's own address; read only after the operation checked who may have it. A child's
  // paper copy reads the child's live guardians (ADR 0648), each then shown only if the seam lets
  // the member of staff see them (`agreement.copy.preview`); the sender checks that a guardian
  // copy's link is still live (an existence check on the link and both People, nothing read).
  // Stage 39 step 4 (ADR 0753): the copy of an acceptance of a record names the customer it was
  // for (their display name, or "erased"), as a document's copy does, after the acceptance.
  // The child who asks and the guardians linked to them (ADR 1900), for the host's own email.
  "agreements/ask.ts": [2, WHY.agreements],
  "agreements/copy.ts": [8, WHY.agreements],
  // Stage 178 (ADR 2381): that the Person a signing link was sent to is not in the Trash. The
  // caller proved the link's token; nothing of the Person is read here.
  "agreements/links.ts": [1, WHY.agreements],
  // Whether a signature is the witness's own: by their address.
  "operations/waivers.ts": [1, WHY.agreements],
  // Its own two tables, by name, when one Person is merged into another.
  "care/store.ts": [2, WHY.care],
  "operations/care.ts": [5, WHY.care],
  // Stage 39 step 4 (ADR 0753): acceptance of a record. After the operation established who may
  // act at the point (staff with its permission, the hand-over's token, the record's own
  // customer), the host reads the record and its covered children (`viewRow`, 2; the children, 2)
  // to snapshot what is shown, checks the same rows unchanged inside the accepting batch (the
  // guard, 4), and reads the customer's name (1). Never answered to a caller beyond the snapshot.
  "agreements/record.ts": [9, WHY.agreements],
  // Stage 44 step 8 (ADR 0646): erase finds a buyer's unsettled purchases by the erased Person's
  // address or id, and reads the erased Person's names (to find the paper forms that name them),
  // inside person.erase, which only an admin calls.
  "agreements/people.ts": [2, WHY.agreements],
  // Stage 44 step 6 (ADR 0649): a desk acceptance's marks read the creation time of the Person it
  // is for (a walk-in), on the Acceptances list staff already read. The desk operations read a
  // Person's names (the tablet's given name, a Person found by their exact full name or email
  // address and the one prepared for staff with agreements:desk), and the live dependants of the
  // Person a session is for.
  "agreements/desk-marks.ts": [1, WHY.agreements],
  // The child's own live guardians, read for the child who asks one (ADR 1900).
  "operations/agreement-ask.ts": [1, WHY.agreements],
  "operations/agreement-desk.ts": [6, WHY.agreements],
  // Stage 44 step 8 (ADR 0646): the erase preview finds the Person to be erased, a Person in the
  // Trash included (as person.erase does); an admin and a person only, counts only.
  "operations/agreement-retention.ts": [1, WHY.agreements],
  // Stage 182 (ADR 2422): the terms and the make-ups a cancel is judged against, for the host.
  // Which of a Person's make-ups a cancel gave, counted against the most by its write.
  "allowance/make-ups.ts": [5, WHY.write],
  // Also the times of what a pass whose days have not begun still pays for, to choose what pays
  // (ADR 2420): times only, never a record's values to a caller.
  "allowance/records.ts": [2, WHY.write],
  "assistant/memory.ts": [2, WHY.later],
  "assistant/producers.ts": [5, WHY.sql],
  "assistant/routine-backtest.ts": [1, WHY.sql],
  "assistant/routines.ts": [2, WHY.sql],
  // More than one location (stage 168, ADR 2280): the location a record is at, through the record
  // it is reached by, inside a time automation's own query of what is due.
  "automations/moments.ts": [1, WHY.org],
  "automations/records.ts": [7, WHY.org],
  // The waitlist (ADR 0520): the host's own conditions, its reads of who waits on a class and
  // of an erased booking's class and state. A waiter's place in line and the count of who waits
  // (numbers only, ADR 2252).
  // And how many wait as places come free with nobody giving one back (stage 173, ADR 2333).
  "capacity/waitlist.ts": [10, WHY.org],
  // Places offered (stage 165, ADR 2250): the minute cron's asks that ran out and who to tell (ids
  // only), and in a batch whether an ask is still open.
  "capacity/waitlist-offers.ts": [8, WHY.org],
  "dashboards/describe.ts": [5, WHY.sql],
  "dashboards/overview.ts": [12, WHY.sql],
  // Which order was a membership's first payment, as one of its orders is refunded (ADR 2302).
  "discounts/uses.ts": [1, WHY.host],
  // Whose way in may have changed: ids only, of people gone and bookings in the Trash too (ADR 2501).
  "door/changed.ts": [3, WHY.host],
  // Whether someone is in the Trash, who then opens no door (ADR 2501).
  "door/list.ts": [1, WHY.host],
  // The Person's row locked, so two signs of one arrival are taken in turn (ADR 2290).
  "door/visits.ts": [1, WHY.write],
  "duplicates/check.ts": [5, WHY.write],
  "duplicates/rules.ts": [9, WHY.write],
  "duplicates/scan.ts": [10, WHY.org],
  // Stage 32b (ADR 0493): a holder's view joins its allowance numbers (view DDL, not a read).
  "extensions/schema.ts": [1, WHY.part],
  "entitlements.ts": [2, WHY.org],
  "filter.ts": [1, WHY.part],
  "intake/person.ts": [3, WHY.intake],
  "intake/submit.ts": [2, WHY.intake],
  "integrations/outbound-check.ts": [2, WHY.org],
  // Stage 35 (the review of PR #386): whether a bill-to's contact is at the organisation, both
  // already read through the seam.
  // A credit note's row and its lines, and the lines of an invoice's issued credit notes (their
  // notes read through the seam first). Listed in the review of PR #460, for the coordinator.
  "invoices/credit.ts": [3, WHY.documents],
  // Each kind's document row (2: quote, invoice), its lines (2) and a line's document (2), and
  // the bill-to's affiliation (1). Step 2 read these through a table map the test did not see.
  "invoices/drafts.ts": [7, WHY.documents],
  // A billable record's claims with their invoice's number and status (stage 39 step 8, ADR
  // 0757): host code deciding whether a record may be taken, billed or released, after the
  // record itself was read through the seam.
  "invoices/billable.ts": [1, WHY.documents],
  "invoices/numbering.ts": [1, WHY.invoices],
  // Stage 35 step 6 (ADR 0736): the quote a revision replaces, a quote by its link's token, and
  // the sent quotes past valid-until (the minute's one indexed read, also in schedule.ts).
  // Stage 35 step 8 (ADR 1640): a quote and an invoice by a link's token, for a caller with no
  // account the seam could scope: the token decides the one document, then its own row is read.
  "invoices/links.ts": [4, WHY.documents],
  "invoices/quotes.ts": [3, WHY.documents],
  "invoices/schedule.ts": [1, WHY.documents],
  "notifications/delivery.ts": [1, WHY.org],
  "notifications/digest-content.ts": [4, WHY.org],
  // Journeys (stage 53 step 3, ADR 0800): a manual entry reads whether each Person it is about to
  // add exists, is a minor, has an erased address or is already on it, and erase deletes their
  // entries.
  "journeys/entries.ts": [2, WHY.write],
  // Measures (stage 82 step 1, ADR 1020): a counted signal tallies on the day it is about, read
  // by id from the records the write itself names (a class's startsAt), in the write's own batch.
  "journeys/measures.ts": [1, WHY.write],
  // More than one location (stage 168, ADRs 2282 to 2284): who a parent acts for and when a Person
  // joined, read by the host for the one it was asked about; and opening a location, which counts
  // who holds a plan and copies rooms, never a Person.
  "locations/home-move.ts": [1, WHY.write],
  "locations/home.ts": [1, WHY.write],
  "locations/opening.ts": [3, WHY.write],
  "notifications/routes.ts": [2, WHY.org],
  // Recipient resolution reads the record's user field, and a deleted record's title from its
  // table so the note names it (COS-62).
  "notifications/send.ts": [3, WHY.org],
  // The room calendar (stage 57 step 1, ADR 0844): each occupant's times, state and declared
  // title, by id, for the claims in a range; never a Person, a hirer or money.
  "occupancy/index.ts": [1, WHY.host],
  "operations/activity.ts": [1, WHY.part],
  "operations/affiliation.ts": [5, WHY.part],
  // and agreement.listHealthNotes: the list's own record and the People on the declared list.
  "operations/agreement-acceptance.ts": [6, WHY.agreements],
  "operations/agreement.ts": [1, WHY.agreements],
  // person.listMarks (stage 173, ADR 2334), as agreement.listHealthNotes: the People on a declared
  // list whose own record the caller read through the seam, answered as yes or no.
  "operations/who-is-here.ts": [5, WHY.agreements],
  "operations/duplicate.ts": [3, WHY.later],
  // A demo's load and Clear (an admin's): how many people it did not make, and whether one it
  // made is still there to remove.
  "operations/demo.ts": [1, WHY.write],
  "operations/invoice.ts": [2, WHY.invoices],
  "operations/erasure.ts": [2, WHY.write],
  "operations/import.ts": [8, WHY.write],
  // Health answers that hold (stage 177, ADR 2371): the names of the People whose checks a reader of
  // health answers was given, and the name on the form a person takes to their doctor.
  "operations/health.ts": [1, WHY.agreements],
  "operations/me-health.ts": [1, WHY.agreements],
  "operations/inbox.ts": [2, WHY.inbox],
  "operations/text.ts": [4, WHY.texts],
  "texts/history.ts": [3, WHY.texts],
  "texts/send.ts": [2, WHY.texts],
  // Stage 103 (ADR 1370): the minute's step has no caller. It reads that a follow-up's person is
  // live (nobody in the Trash is texted) and the first name a reply's task is titled with; and
  // `followUp.start`, a pack's own code, that the person its card names is live.
  "follow-ups/index.ts": [2, WHY.texts],
  "operations/follow-up.ts": [1, WHY.texts],
  "inbox/index.ts": [2, WHY.inbox],
  // Stage 159 (ADRs 2193 and 2194): a private chat's own messages, read by its two people alone.
  "chat/private.ts": [7, WHY.inbox],
  "operations/chat.ts": [5, WHY.inbox],
  // Stage 36 step 2 (ADR 0741): the host matches an inbound email's sender to the one Person who
  // holds the address, and finds the conversation a reply names. It answers no reader.
  "inbox/email-in.ts": [4, WHY.inbox],
  // ADR 0742: a reply goes to the Person's own address, with the conversation's Message-IDs.
  "inbox/email-out.ts": [2, WHY.inbox],
  // Stage 44 (the review of PR #280): order.setPerson reads the People an order's address is
  // theirs (and merges of them) and the order's lines for their agreement points. Stage 37
  // step 3 (ADR 0682): order.delivery.get reads the delivery line's title with the delivery.
  "operations/order.ts": [4, WHY.host],
  // Stage 30 step 3 (ADR 0673): a member's check of a number reads their own Person's phones (the
  // principal's, never one from input), to send a code only to a number on their record.
  "operations/me-phone.ts": [1, WHY.part],
  "operations/me-warnings.ts": [1, WHY.warnings],
  "operations/warning.ts": [2, WHY.warnings],
  "operations/organisation.ts": [9, WHY.write],
  // Stage 35 step 8 (ADR 1640): the deposit invoice of the quote a link opened, and the number
  // of the quote an invoice a link opened came from.
  "operations/document-link.ts": [2, WHY.documents],
  "operations/ages.ts": [2, WHY.ages],
  "operations/person.ts": [7, WHY.write],
  "operations/proof.ts": [1, WHY.who],
  // Stage 35 step 6: the deposit invoice's number and total, after an acceptance by the link.
  "operations/quote.ts": [1, WHY.documents],
  // A record coming back from the Trash (ADR 1340): its own document, read to write a deleted
  // record's replacement into it, and which of what its current published version names is in
  // the Trash (whoever may read it: a record in the Trash refuses the restore all the same), after
  // the restore's own checks of the caller.
  "operations/record-references.ts": [2, WHY.write],
  // Stage 79 step 12: a coach's basics read a note's link to its one Person, a part of the note
  // read through the seam's note scope (`visibleTable(ctx, "activity")`).
  "operations/person-basics.ts": [1, WHY.part],
  // Stage 53 step 7 (ADR 0803): the caller's own birthday (the Person the principal names).
  "operations/me.ts": [1, WHY.birthday],
  "operations/person-code.ts": [2, WHY.codes],
  // Stage 175 (ADR 2351): the name today of whoever a certificate is for, once the seam has given
  // the caller its record.
  "operations/record-certificate.ts": [1, WHY.part],
  "operations/setup.ts": [1, WHY.write],
  "operations/suggestions.ts": [6, WHY.write],
  "orders/checkout.ts": [1, WHY.host],
  // Whose a held record on the order is, to ask a code of who it is for (stage 170, ADR 2303).
  "orders/codes.ts": [1, WHY.host],
  "orders/grants.ts": [1, WHY.host],
  // Whether a Person already had something sold once each, moved out of orders/once.ts (stage 187).
  "orders/had-once.ts": [1, WHY.host],
  // The free class (ADR 2470): how many places of a class went free, and whether this Person, or
  // somebody who is the same, had theirs, by record and by what they gave. The answer to a visitor
  // never says which.
  "free-first/index.ts": [1, WHY.host],
  // Who on file could be whoever typed these details, and a Person's own addresses, numbers and name
  // as codes: for the host's own limits (a free class, ADR 2470; a guest's visits, ADR 2411). Only the
  // codes are kept, and no caller is told whose they are.
  "customers/same-person.ts": [6, WHY.host],
  // Whether a booked place is a young child's or an adult's (stage 183, ADR 2433): counted as the
  // host, and only a refusal's own words come of it.
  "orders/adults.ts": [1, WHY.host],
  // The minute cron, as the host: whether the thing somebody waits for can be had again (`ifFree`).
  "operations/timed-moves.ts": [1, WHY.host],
  // Who a place is for (stage 183, ADR 2433): the names of people on orders the caller was already
  // shown, the live Person a guest's own link is for, who booked it by first name, a child's first
  // name in a refusal, and the event's record as the host for its refund steps.
  "operations/coming.ts": [1, WHY.host],
  "orders/guest-links.ts": [1, WHY.host],
  "orders/guest-words.ts": [2, WHY.host],
  "orders/people.ts": [1, WHY.host],
  "orders/pull-outs.ts": [2, WHY.host],
  "orders/guests.ts": [1, WHY.host],
  "orders/holds.ts": [1, WHY.host],
  // A paid order's `sold` movements (stage 37, ADR 0680): the order's own lines, joined to its
  // claims in the statement that writes them, in the host's paid batch.
  "stock/index.ts": [1, WHY.host],
  // An order's line whose goods staff take back (stage 185, ADR 2451), for the staff write that puts
  // them on the shelf again.
  "operations/stock.ts": [1, WHY.write],
  // Which place at the buyer's location goods come off (stage 185, ADR 2451): the places counts are
  // kept at, joined to their counts in the host's own statements; a place is never a Person's.
  "stock/places.ts": [9, WHY.host],
  // The bookings of a class staff move, whose borrowed things move with it (stage 185, ADR 2454):
  // ids only, read by the move's own write.
  "lends/booked.ts": [2, WHY.write],
  // A paid order's stock lines, for the low-stock check of its sale (stage 37 step 2, ADR 0681).
  "stock/sold.ts": [1, WHY.host],
  // The low-stock check (ADR 0681): each touched record's reorder level and title, joined in the
  // host's own statements at the end of the write's batch.
  "stock/low.ts": [1, WHY.write],
  // stockMoves (ADR 0681): a moved record's lines (a count's), and whether the record a line is
  // added to, or restored onto, has already moved stock, read by the write that moves or changes
  // them; and the guard in the apply's batch counting its lines again at the commit.
  "stock/moves.ts": [7, WHY.write],
  // Whether an object gaining or losing `stock` has any record or counter (ADR 0680, the review
  // of #370): one row at most, read by the reconcile that would change it.
  "extensions/reconcile/data.ts": [1, WHY.write],
  // Stage 44 step 3 (ADR 0644): honouring a late payment reads the order's lines for their points.
  "orders/late.ts": [3, WHY.host],
  // Paying in the app (stage 171, ADRs 2310 and 2312): the subscription the signed-in person pays
  // for, whose card they may use, and how one they started in the app stands, once its checkout is
  // known to be theirs.
  "orders/in-app.ts": [2, WHY.host],
  // ADR 0560: a record an order moves, read as the host (its values, a twin of it for its Person, who a buyer may point at, members' unpaid holds, unsettled guest holds, a Person in the Trash; ADR 0694: whether a payment taken another way moves one).
  "orders/moves.ts": [10, WHY.host],
  // ADR 0560: an owed refund's order, read by the minute cron to settle the row.
  "orders/refund-due.ts": [1, WHY.host],
  // Stage 155 (ADRs 2150 to 2152): what an order that used credit was for, whether an order is a
  // plan's or a gift card's, the cron's stale holds and unsent confirmations, and an erased
  // guest's gift cards.
  "stored-value/history.ts": [1, WHY.host],
  "stored-value/mail.ts": [2, WHY.host],
  "stored-value/pay.ts": [1, WHY.host],
  "stored-value/people.ts": [1, WHY.write],
  "outside/match.ts": [1, WHY.outside],
  "pack-role-mine.ts": [8, WHY.role],
  // ADR 1001: which records a pack role making or changing them itself may change (its own and
  // those of the People it looks after), and `access.mine` asking it for a screen.
  "pack-role-writes.ts": [4, WHY.role],
  // What "today" is for a role held to it (ADR 0553): the start, end and zone of the record the
  // limit names, and the ids on today. Listed since stage 165, when this test learned to see it.
  // And which of the People asked about are on one of today's lists (stage 173, ADR 2334): ids only,
  // before the caller reads the person through the seam.
  "pack-role-today.ts": [5, WHY.role],
  "operations/access-mine.ts": [2, WHY.role],
  // An invoice's state, kind and customer as its order is paid, for the `invoice.paid` signal.
  "orders/orders.ts": [3, WHY.host],
  // Which lines of an order are plans paid once, upfront (stage 151, ADR 2113).
  "orders/upfront.ts": [1, WHY.host],
  "people-codes/identify.ts": [3, WHY.codes],
  // Members' photos (stage 150, ADR 2100): the daily purge's check that the record a file is on
  // has been in the Trash for a day, or is gone. No caller.
  "photos/store.ts": [1, WHY.host],
  // What holds a record out of the Trash (ADR 1340): the documents and published versions that
  // name it, whoever the caller is (what they cannot see still holds it); ids and where, and a
  // title only through the seam. And a replacement followed from a deleted record.
  "records/document-rules.ts": [6, WHY.write],
  "records/erase-log.ts": [1, WHY.write],
  // Erase (and, ADR 0590, the marks of the erased person's orders).
  "records/erase-stores.ts": [2, WHY.write],
  // And whether another Person holds a former address now (#302, ADR 0712).
  "records/erase-subject.ts": [7, WHY.write],
  "records/erase.ts": [8, WHY.write],
  "records/links.ts": [10, WHY.part],
  // A publish's guard that its record is still in a state it may be published in (ADR 0810).
  "records/publish.ts": [2, WHY.write],
  // A write's guards that its record is still in the state its rule read, and still holds the moment
  // it read (stage 185, ADR 2453): the same shape as a publish's guard above.
  "records/still-in-state.ts": [2, WHY.write],
  "records/tags.ts": [1, WHY.part],
  // The largest number of minutes set anywhere, so the minute's sweep reads no further (ADR 2330).
  "records/windows.ts": [2, WHY.org],
  // Who goes with each week's record, as the host makes it (stage 173, ADR 2335): ids only.
  "recurring/index.ts": [6, WHY.org],
  // The same class every week (stage 166, ADR 2260): the host's job finds the repeats due, the
  // classes they are for and what is already booked. Listed since stage 165, as `pack-role-today`.
  "repeats/index.ts": [8, WHY.org],
  "retention.ts": [1, WHY.org],
  // Routine mail (ADR 0590): the host reads the record it is about, its order, its person and
  // the orders an address paid itself, for a shipped pack's automation run with no caller.
  "routine-mail/recipients.ts": [3, WHY.org],
  "routine-mail/records.ts": [1, WHY.org],
  // Texts (stage 30 step 3, ADR 0673): the host reads the recipient's phones to find their
  // textable mobile, for a routine message it is preparing (no caller reads them back).
  "routine-mail/texts.ts": [1, WHY.org],
  // The roster (stage 45 step 3, ADRs 0623 and 0624): the host reads the shifts' titles, times and
  // person fields (never a booking or a Person) to answer an offer, list uncovered shifts and take
  // a leaver off their future shifts and patterns (writes are staff's, in the operation's batch).
  "staffing/due.ts": [1, WHY.host],
  "staffing/eligibility.ts": [1, WHY.host],
  "staffing/leaving.ts": [3, WHY.write],
  // The roster read (step 4, ADR 0626): every staffed object's live shifts in a range, their
  // holders' accounts and their kinds' and places' names; nothing of a booking or a Person.
  "staffing/week.ts": [3, WHY.host],
  "operations/staffing.ts": [2, WHY.host],
  "operations/staffing-screens.ts": [2, WHY.host],
  // A coach's shown certificates (stage 186, ADR 2460): from a profile's id to its account's, and
  // the names of the certificates it chose to show. Nothing of the profile is answered.
  "operations/staffing-certificates.ts": [1, WHY.host],
  // Open hours (stage 49 step 3, ADR 0762): that the kinds an entry is for exist, by id only.
  "operations/staffing-hours.ts": [1, WHY.host],
  // Free times (stage 49 step 4, ADR 0763): the qualified providers' profiles (id and account),
  // and the times of the client's own live shifts of the object (the caller's own or a live
  // dependant's for a customer); answered only as which start times are free.
  "staffing/free.ts": [2, WHY.host],
  "staffing/sets.ts": [1, WHY.host],
  // Pay periods (step 6, ADR 0627): a period's shifts (person, times, kind, title, place), their
  // holders' accounts, their kinds' names and set-up minutes, and the evidence object's marker
  // only (who took a class list, never a booking's person), for someone who handles pay.
  "staffing/pay.ts": [7, WHY.host],
  // Time entries (stage 58, ADR 0850): a workedOn record's state (or its stage's type), title and
  // Trash mark, by id, and the titles of what a person's own entries are against, by id; a
  // record's time (step 7, `forRecord`, for a holder of its readers permission): the record by
  // id through its view, and the crew places whose partOf path leads to it (ids only, each object
  // on the path through its view). Nothing of a Person.
  "staffing/time.ts": [10, WHY.host],
  // The calendar feed (ADR 0628): the token's own shifts, by id from their time claims.
  "staffing/feed.ts": [1, WHY.host],
  // Checklists (stage 45 step 4b, ADR 0650): a record's person, opening and closing times, state,
  // title and the checklist its relation names, for its run and who may tick it (never a booking
  // or a Person); the minute cron's records needing a run and open runs out of step with theirs;
  // and whether a duty carries a checklist (who may move a shift off it, or bin it).
  "checklists/index.ts": [4, WHY.host],
  "checklists/runs.ts": [3, WHY.host],
  // The host's read of a period's order by its invoice (stage 32a, ADR 0486).
  "subscriptions/periods.ts": [1, WHY.host],
  // Whether a paid invoice is the first period after a pause the host asked for (stage 32b, ADR 0531).
  "subscriptions/changes.ts": [1, WHY.host],
  // Deleting an account (stage 48 step 6, ADR 0713): the caller's own open orders, by the Person
  // the principal names, and their lines' titles, which the host then cancels as their order.cancel.
  "customers/account-delete.ts": [2, WHY.host],
  // Cooling off (stage 44 step 7, ADR 0647): the subscriptions a payer or staff asked about, the
  // payer checked by the host itself (a customer's own is the one they pay for, ADR 0487), their
  // paid orders and the refunds owed on them, and (in the end's batch and its follow-ups) the
  // bookings ahead the cooled-off membership paid for and the member's own waiting places, by the
  // host. The fifth: which of those orders is the first, whose ticked fees are kept (ADR 2214).
  "subscriptions/cooling-off.ts": [5, WHY.host],
  // Leaving (stage 161, ADR 2212): the dates of one subscription's last paid period, to work out
  // what ending its pause takes, and of those paid since notice was given. The caller's right to
  // that subscription is checked before.
  "subscriptions/leaving.ts": [2, WHY.host],
  // The names on staff's list of people who asked to leave (subscriptions:manage).
  "subscriptions/leaving-read.ts": [1, WHY.host],
  // The names on staff's list of people who asked to pause (subscriptions:manage, ADR 2224).
  "subscriptions/pause-asks.ts": [1, WHY.host],
  // A fee for a pause made an order of its own, to be charged once to the card the plan is paid with.
  "subscriptions/pausing.ts": [1, WHY.host],
  // `hasBought` (ADR 0458, #221): whose address it is, before anyone has signed in (no caller).
  // `samePeople` (ADR 0692): the ids of the People sharing a folded address with one the host
  // already has, for its own one-per-Person checks; never answered to a caller.
  "customers/accounts.ts": [2, WHY.org],
  // Changing a sign-in address (stage 48, ADR 0712): whether another Person holds the new address,
  // and the member's own emails the host is about to rewrite.
  "customers/email-change.ts": [2, WHY.write],
  // The subscription access source's `covers: "all"`: only live ids (stage 32a review, ADR 0488).
  // And whether a plan paid once, upfront still gives it: the paid order's line (ADR 2113).
  "subscriptions/access.ts": [3, WHY.access],
  // Continuation offers (stage 32a step 4, ADR 0491): the import matching an address to its one
  // live Person, and the staff report's names (subscriptions:manage); the customer's own offers
  // read only rows of their own account and Person.
  "subscriptions/offers.ts": [3, WHY.write],
  // Guests (stage 181, ADRs 2410 to 2413): the guest a member names or a link opens, matched against
  // the People held; the first name of who brings them; the guests a member brought before; and the
  // visits the minute step settles, whose bookings and charges it writes.
  "guests/bring.ts": [1, WHY.write],
  "guests/door.ts": [1, WHY.host],
  "guests/known.ts": [3, WHY.host],
  "guests/link.ts": [3, WHY.write],
  "guests/moved.ts": [4, WHY.host],
  "guests/settle.ts": [2, WHY.host],
  "guests/shown.ts": [2, WHY.host],
  "guests/target.ts": [1, WHY.host],
  // Rewards (stage 189, ADRs 2490 to 2493): whether a friend was a member before, whose first name
  // is on a link, and who reached a milestone and said yes to a shout-out. The host decides with
  // them; a member is told a first name and staff read People through the seam.
  "operations/rewards.ts": [1, WHY.host],
  "rewards/joined.ts": [3, WHY.host],
  "rewards/link.ts": [2, WHY.host],
  "rewards/milestones.ts": [4, WHY.host],
  "operations/guests.ts": [1, WHY.host],
  "family/requests.ts": [5, WHY.family],
  "family/signing.ts": [2, WHY.family],
  "family/too-old.ts": [1, WHY.family],
  "family/turning.ts": [3, WHY.family],
  "operations/family.ts": [4, WHY.family],
  // What is owed (stage 160, ADR 2203): the orders owed by the People the host was given, or by
  // everybody for the staff list, whose operation asks for `subscriptions:manage`.
  "owing/owed.ts": [3, WHY.owing],
  // The hourly notice to admins about money owed too long.
  "owing/sweep.ts": [1, WHY.org],
  // The joining fees of the plan being bought (stage 160, ADR 2200): the host prices the start.
  "subscriptions/fees.ts": [2, WHY.host],
  "sync/ingest.ts": [8, WHY.org],
};

const outside = Object.entries(sources)
  .map(([path, text]) => [path.replace("../src/", ""), text] as const)
  .filter(([path]) => !path.startsWith("visibility/"));

describe("records are read through the visibility seam only", () => {
  it("finds the source files", () => {
    expect(outside.length).toBeGreaterThan(200);
    expect(Object.keys(sources).some((p) => p.endsWith("visibility/index.ts"))).toBe(true);
  });

  it("recognises a read however it is written", () => {
    const OPEN = "$" + "{";
    expect(recordReads('db.selectFrom("rec_person").selectAll()')).toHaveLength(1);
    expect(recordReads('q.leftJoin("core_organisation as o", "o.id", "p.org")')).toHaveLength(1);
    expect(recordReads("sql`SELECT * FROM rec_x_deals_deal d JOIN core_task t`")).toHaveLength(2);
    expect(recordReads("sql`SELECT id FROM x_deals_deal`")).toHaveLength(1);
    expect(recordReads("(db as AnyDb).selectFrom(object.source)")).toHaveLength(1);
    expect(recordReads(`sql\`SELECT 1 FROM ${OPEN}sql.table(def.source)} AS r\``)).toHaveLength(2);
    expect(recordReads(`\`SELECT 1 FROM ${OPEN}ident(def.source)} r\``)).toHaveLength(1);
    // Not reads of a record: the seam itself, other tables, writes, comments.
    expect(recordReads("db.selectFrom(visibleSource(ctx, object))")).toHaveLength(0);
    expect(recordReads(`sql\`SELECT 1 FROM ${OPEN}visibleSource(ctx, object)}\``)).toHaveLength(0);
    expect(recordReads('db.selectFrom("core_person_signature")')).toHaveLength(0);
    expect(recordReads('db.selectFrom("rec_user")')).toHaveLength(0);
    expect(recordReads('db.insertInto("core_person").values(v)')).toHaveLength(0);
    expect(recordReads('// db.selectFrom("rec_person")')).toHaveLength(0);
  });

  it("no file outside the seam reads a record view or table, except the listed ones", () => {
    const found: Record<string, number> = {};
    for (const [path, text] of outside) {
      const reads = recordReads(text).length;
      if (reads) found[path] = reads;
    }
    const listed = Object.fromEntries(Object.entries(REMAINING).map(([p, [n]]) => [p, n]));
    expect(found).toEqual(listed);
  });
});
