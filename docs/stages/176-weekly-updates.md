# Stage 176: Weekly updates

Read first: [`AGENTS.md`](../../AGENTS.md), [`skills/product-gym/SKILL.md`](../../skills/product-gym/SKILL.md),
ADR [2364](../adr/2364-weekly-updates.md) (this stage's shape), ADRs
[2360](../adr/2360-a-private-record-sent-to-someone-who-may-answer.md),
[2361](../adr/2361-a-packs-automation-asks-who-is-away.md),
[2362](../adr/2362-a-crisis-line-for-the-businesss-country.md) and
[2363](../adr/2363-a-staff-members-name-and-a-settings-words-in-routine-mail.md) (what the host gained), stages
[93](93-program-building.md), [101](101-programs-for-clients-and-online.md) and
[143](143-record-your-own-workout.md); the drawing in
[`.kim/mockups/gym/weekly-updates/`](../../.kim/mockups/gym/weekly-updates/) (`mock.html#weekly-check-in`,
drawn before the name was "Weekly update"); code: `packs/programs/updates*.ts`.

Status: **spec agreed** (owner, 2026-12-25). Progress is in the Status section.

## Goal

A coach asks a client a few questions each week. The client answers in a minute, the coach replies, and
the coach is told when someone has missed a few. Only the two of them read the answers.

## What a member sees

- An alert on the morning it is due, and a card on **Training**: "Weekly update", "Due Sunday, 6:00 pm".
- One question a screen. A press on 1 to 5 or yes or no goes on to the next; the last question waits for
  **Send to Tess**. Then "Sent to Tess".
- Under the last question, always: "If you're not OK, talk to someone now", with the crisis line of the
  gym's country. Nobody is told that it was pressed.
- A late one can still be sent and says it was late. Leaving part-way keeps what was typed while the
  app stays open.
- The ones they have sent, with the coach's replies. After a change of coach, whether the new one
  may read the earlier ones.

## What a coach sees

**Weekly updates**, in the Programs menu:

- **To read**, oldest first: this week's answers beside last week's, the week's sessions, a reply box.
- **Missed several**: each client once, with a message ready to send and "Excuse this week".
- **Waiting**, and what each client is asked. Setting one up: the questions (a number, 1 to 5, yes or no,
  words, a photo, a body number), how often, the day and the time. It starts with four questions to change.
- On **Today**: each client who has missed several, and one line for the updates to read.

Someone with the whole client list also sets one for everyone on a membership plan.

## Rules

1. The answers are read by the client and the coach they were sent to, while that person is their coach. Never by
   other staff, an admin, search, an export or an assistant.
2. A new coach reads what was sent to them. The client can show them the earlier ones.
3. Changing the questions changes the next one, never what was asked or answered.
4. A week does not count while the membership is paused, the coach is on leave, or the coach excuses it. A
   client who is paused is not reminded.
5. The coach is told once however many are missed in a row. Sending one, late or not, ends the run.
6. A daily one is the same thing, with at most three questions.
7. No score, no colour and no average on how someone feels.
8. Nobody under 18 is asked, by their coach or through a plan, and the host keeps no answer or photo of theirs:
   only the coach could read it.
9. An update goes to the coach the client has when they send it. With no coach it can't be sent.

## Settings (Programs)

| Setting | Choices | Starts as |
| --- | --- | --- |
| Weekly updates | on, off | off |
| How often | every day, week, 2 weeks, month | every week |
| Due on, Due by | a day; 9 am to 10 pm | Sunday, 6:00 pm |
| Tell the coach after this many missed in a row | 1 to 10 | 2 |
| Send a notice after more are missed | on, off | off |
| Send it after this many missed in a row, and what it says | 1 to 20; your words | 4 |

## Not here

Targets for how fast a coach replies, videos, food photos, body numbers going to scans (scans aren't
built), a chat (its own piece), a coach asking someone under 18, and answers in the demo gym (staff cannot send one).

## Acceptance criteria

1. A paused client gets no reminder and no miss; nor does a client whose coach is on leave.
2. Four missed in a row gives the coach one item, not four.
3. A new coach sees updates only from when they became the coach, unless the client says yes to more.
4. Changing the questions doesn't change old answers.
5. No other member, coach or staff account, an admin or an assistant included, reads an answer, a reply
   or a photo by any tool or address.
6. A late one can be sent, is marked late, and ends the run.
7. The crisis line is the one of the business's country, or the directory of every country's.
8. A gym that changes no setting has none of this.
9. A client marked under 18, a linked child and a child on a plan are asked nothing and can send nothing; one
   already waiting is excused.
10. An update sent after the coach changed is read by the new coach and not the last one.

## Migrations and numbers

ADRs 2360 to 2369, migrations 2560 to 2569. No migration was needed: the objects are the pack's.

## Suggested build order

1. Private records sent to somebody, and the three reads the host lacked
2. The pack's objects, settings, tools and what happens by itself
3. The phone's screens
4. The coach's screens, the item on Today, and the docs

## Status

- **Step 1** — built — PR #1358 — Private records sent to a coach who may answer, who is on leave, the crisis line, a coach's name in a message

- **Step 2** — built — PR #1358 — The pack's objects, settings, tools, alerts, missed and excused

- **Step 3** — built — PR #1358 — The phone's screens; the photo and the crisis line's call are not tried on a real phone

- **Step 4** — built — PR #1358 — The coach's screens, the items on Today, the demo and the docs
