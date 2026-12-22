# ADR 1320: A person's texts as one history, and the message writer

Status: accepted, 2026-12-22.

Amends [ADR 0672](0672-the-text-gatekeeper.md) (replies are read and kept; a staff member's text
is a third purpose), [ADR 0740](0740-conversations-messages-as-activities-and-private-conversations.md)
(a text conversation; a text is not an activity), [ADR 0749](0749-saved-replies-inbox-categories-and-the-inbox-screens.md)
(saved replies cover texts) and [ADR 0670](0670-routine-messages-text-and-push-on-the-routine-mail-path.md)
(a routine text is also written to the person's history). Records the design the owner approved on
2026-12-22 (`.kim/plans/2026-12-22-message-composer.md`, mock-ups in `.kim/mockups/messages/`) and
the choices he had not answered, each built as recommended and listed in
[stage 98](../stages/98-text-history-and-the-message-writer.md) for him to change.

## Context

A text is written and read in a chat window: every text to and from the person above, the new one
at the bottom. Before this ADR the host could not draw that window:

- an automatic text was a row of the routine message log (`core_routine_mail`), whose words and
  number are cleared once it is decided;
- nobody on staff could send a text (ADR 0672: "there is no operation by which a person sends
  one");
- a reply was dropped at the gatekeeper unless it was STOP, START or HELP, and those were kept
  only as a salted hash of the number.

## Decision

1. **Every text is a row of `core_text_message`, on the person.** In and out, whatever sent it.
   A row holds its direction, its words as sent or received, when, where it stands (`scheduled`,
   `sending`, `sent`, `delivered`, `failed`, `received`), why it failed, its parts and the salted
   hash of the number (never the number, except on a reply no person could be matched to).

2. **A sent text says what sent it.** `source` is one of `staff` (a staff member wrote it; their
   account is on the row), `campaign`, `follow_up` (an automation the business edits) or `program`
   (an automatic message the product ships, such as a class reminder), with a reference to the
   campaign, automation or message kind and the name the chat shows under the bubble. A received
   text has the source `person`.

3. **A text is not an activity.** The plan proposed stage 36's shape, an activity with a
   conversation. Activities are read by the timelines, search, the `rec_*` views, summaries,
   embeddings and the assistant, and each of those would need a rule to keep texts to the people
   allowed to read them. A table of its own is read by the text operations and nothing else, so a
   text reaches no bulk path by construction (the reasoning of ADRs 0830 and 1070). A person's page
   shows texts through the chat, not the timeline.

4. **The host writes the row, in the same place it decides the send.** A routine text is written
   when its claim is settled (sent, or failed after it was claimed); a staff member's text before
   it is handed to the gatekeeper. The routine log is unchanged and still clears its copy of the
   words. A text refused before it was claimed (switched off, stopped, over the month's limit,
   expired) was never written to anyone and is not in the history.

5. **Replies are read and kept (amends ADR 0672).** The gatekeeper passes every verified reply to
   the host with its words. STOP, START and HELP are applied exactly as before, at the gatekeeper
   and in the consent register, and are also kept in the history, so the chat shows why texts
   stopped.

6. **A reply is matched to a person by its number.** In order: the person most recently texted at
   that number (so a number shared by a parent and a child goes to whoever the business was
   talking to); else the only person who holds the number; else nobody. A reply matched to nobody
   is kept with its number, read and assigned to a person by admins only (`text.unmatched`,
   `text.assign`).

7. **A delivery applied twice is stored once.** Every row has a unique `external_key`: the
   provider's event id for a reply, the routine row's id for a routine text, the row's own id for
   a staff text. The gatekeeper already drops a delivery id it has seen; the key makes the host's
   at-least-once delivery safe too.

8. **Order is the time of the text, then the order it was stored.** `occurred_at` (the provider's
   time for a reply, the host's for a send), then `seq`, a counter. Two replies in one second keep
   the order the provider gave them. A provider's time given in whole seconds is read as the end of
   that second, so an answer in the same second as the text it answers reads after it.

9. **Who reads a person's texts: the strictest version, for the owner to loosen.** A new
   permission, `texts:read`, held by admins and members. Viewers, pack-role accounts (a coach, a
   technician) and customers read none; the permission is not grantable; an AI caller (the
   assistant, MCP, an automation) is refused. The plan recommends "anyone on staff who can see the
   person, and a technician for their own visit that day"; that is wider, and is question 1 of
   stage 98.

10. **A staff member sends through `text.send`, a person's own act.** A second permission,
    `texts:send` (admins and members), human callers only. The host checks, in this order: the
    number is textable (ADR 0673), the number has not replied STOP, the person has not turned
    texts off (ADR 0675), the words are plain and at most two texts long (ADR 0670), quiet hours,
    the number's day and the month's spend limit. A one-to-one text carries no business name and
    no STOP line: it is a person answering a person, not marketing.

11. **Quiet hours hold a text, they do not drop it.** A text written in quiet hours is refused with
    the time it may go, and sent as `scheduled` when the sender chooses that time. It goes at once
    only when the person texted in the last hour.

12. **The gatekeeper gains one purpose (amends ADR 0672).** `person-text`: the host's queue for a
    text `text.send` has already decided. The gatekeeper checks the number, the words, the two
    text limit and its own STOP list, records the send and gives it to the provider once per key.
    Every other caller is still refused. There is still no way for an extension, an automation's
    own call, the assistant or MCP to send a text.

13. **Erase, merge and how long.** A person's texts are deleted with the person (erase and the
    Trash purge) and move with a merge. Nothing else deletes them: the history is the point.

14. **One message writer.** A text is drawn only by the shared `Conversation` part and written
    only in the shared `MessageWriter` (`packages/ui`); a pack places the conversation block and
    never calls the gatekeeper. Details are written `{key}`.

15. **Saved messages.** Saved replies (ADR 0749) take `text` as a channel and are called saved
    messages on screen. A product ships starters; a starter can be reworded and put back, not
    deleted.

## Consequences

- The host now keeps the words of every text and of every reply until the person is erased. The
  routine log's rule (words cleared once decided) no longer describes what the host holds about a
  text. Privacy notices of a business that texts should say replies are kept.
- A text does not appear on a person's timeline, in search, or in what the assistant reads. If the
  owner wants any of those, each is a deliberate change with its own read rule.
- Campaigns (stage 36 step 7) and the text step of an automation write rows with their own source
  when they are built; nothing else about the history changes.
- A real provider is still not set up (ADR 1310 decision 36). Everything here runs against the
  stand-in provider.

## Amendment, 2026-12-22 (stage 98 steps 3 to 5, as built)

- **Decision 15, how.** A saved message is a row of `core_saved_reply` whose channels are
  `["text"]`, with three columns of its own (migration 1891): `starter_key`, the starter's
  original name and words, and `ready_when`, the moment a screen starts the box with it. It is
  read and written by `text.saved.*` (`texts:read` to list, `texts:send` to write), never by
  `savedReply.*`, which leaves it out: a saved reply is written `{{person.firstName}}` and a
  saved message `{first name}`, and the two have different permissions. A product's setup makes
  a starter with `text.saved.starter`, which does nothing when the key is there, so the
  business's wording is never overwritten. One more than two texts long, counted with each name
  twelve characters long, is refused.
- **The Inbox lists people, not conversations.** `text.people` gives everyone the business has
  texts with, the newest text first, and whether that text is a reply nobody answered. Texts are
  not a channel of `core_conversation` (ADR 0740 is not amended): a person's texts have no end,
  so no status, assignee or reply target.
- **One text for many.** `text.preview` answers, for up to 200 people, the text as each would get
  it, how long it is, who is left out and why, what was last said, and what it would cost. It
  sends nothing. A campaign's send stays stage 36 step 7.
- **`text.send` is an outbound operation.** A person's own act under every approval preset, and
  so never a builder tool, a setup call or something an AI's own approval reaches.
- **Every pack screen is given the texts hooks** (`texts`), as it is given its links, so a pack
  places the conversation block without calling the gatekeeper. The host decides each call.

## Amendment, 2026-12-22: a coach reads the texts of the people they look after

The owner answered the open question of who may read ("Yes, let coaches"). Decision 7 stands for
everyone else, and one reach is added: a pack role that reads people's basics and is limited to
the People its holder looks after (ADR 0889) reaches `text.thread` for those People. The
operation holds the limit itself, as `person.basics` does for notes: anyone else's texts are not
found. It is to read only (no box, no send, no list of people with texts, no saved message),
because that role sends nothing to a person. Viewers, other pack roles and AI callers stay out,
and `texts:read` stays ungrantable. A technician reading a customer's chat for their own visit
that day is still the plan's recommendation, for when Tradies is built.

## Amendment, 2026-12-22: what the independent review changed

- **Decision 6, narrowed.** A reply is matched only to a person who holds the number now. Of
  those, the one most recently texted at it (a text that went, not one that failed or is still
  scheduled); else the only one who holds it; else nobody. A number changes hands: the person
  who had it before is never matched, however lately they were texted at it.
- **An unmatched reply is kept 30 days** (`UNMATCHED_TEXT_KEEP_DAYS`), long enough for an admin
  to see it and give it to a person, then deleted by the minute's step, which looks once an hour. Erasing a person also
  deletes the unmatched replies from the numbers they hold.
- **A text's words live in the history and nowhere else.** `text.send` redacts its words from the
  audit log and files its audit row under the person, and a refusal the host can tell before it
  writes is recorded as a refused call. A reply's stored webhook event is emptied of its words
  and number once it is delivered.
- **A scheduled text is checked again when it goes.** It fails, and says why, if the person is in
  the Trash or its author may no longer send texts. A staff text left as sending for 10 minutes
  (`SENDING_GIVE_UP_MINUTES`) is settled as not confirmed, so nobody sends it twice unknowingly.
- **A reply's time is never after now,** and a NUL in a reply's words is dropped before it is
  stored. A webhook delivery is marked seen only once every reply in it is stored.

