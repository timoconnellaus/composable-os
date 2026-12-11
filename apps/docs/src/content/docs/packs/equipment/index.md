---
title: "Equipment"
description: "A register of what a business owns and looks after, with tags, suppliers, costs and warranties; faults reported by staff and signed-in members; items taken out of service by any staff member and put back by a manager; members see what is out of order."
sidebar:
  label: "Overview"
  order: 0
editUrl: false
---

A register of what a business owns and looks after, with tags, suppliers, costs and warranties; faults reported by staff and signed-in members; items taken out of service by any staff member and put back by a manager; members see what is out of order.


## What it is for

Equipment keeps a register of the things a business owns and must look after: a gym's treadmills,
racks, cable machines and sauna; a tradesperson's tools, test gear and vans. Each item has its
details, its location, who supplied it, what it cost and when its warranty ends. Staff report faults
from the floor, and anyone who sees something unsafe takes the machine out of service in the same
step. Only a manager puts it back. Signed-in members report problems from the app or the website,
see which listed machines are out of order, and follow their own reports.

It requires no other pack.

## Concepts

- **Item** (`equipment.item`): one thing the business looks after, with a name, category (editable;
  seeded Cardio, Strength, Free weights, Studio, Wet area, Tool, Test gear, Vehicle, Other),
  **location** (where it is: a room, an area of the floor, a van; a pick-or-add list that starts
  empty, so each location is written one way and offered next time), **tag** (the code on its sticker), make, model, serial, bought on, cost, supplier (an
  Organisation), warranty until and its notes, photo, **keeper** (the staff account who looks after
  it; empty means the managers), who has it now, a renewal date (a van's registration), whether it
  is listed for members (not listed by default) and notes.
- **States of an item**: in service, **out of service** (why, and since when) or retired (final).
- **Fault** (`equipment.fault`): a report that something is wrong with an item: what is wrong, how
  bad (safety risk, not working, worn or cosmetic), an optional photo, when it was reported and who
  reported it: a member of staff, or a signed-in member (set by the host). Its title reads
  "<item> fault" unless one is given.
- **States of a fault**: reported, acknowledged, then fixed, not a fault or a duplicate (final),
  each close with why.

## How the pieces fit

- **A location is written one way.** Where an item is is a pick-or-add list: choosing shows the
  locations the business has, and a new one is added on the spot (by an admin, from the field's
  picker, `fieldOptions.add`) and offered for every item after. `register` filters by one
  location exactly, as it does by category.
- **The tag is the host's.** No two items in or out of service share a tag
  ([unique](/reference/behaviours/#unique)), whatever its case or outer spaces: the host keeps it
  trimmed and in upper case, and the database refuses the second, from a form, the assistant, MCP
  or an import. A retired item gives its tag up, so a replacement can wear the old sticker; an item
  without a tag is not compared. Importing a register from a spreadsheet uses the admin's import;
  run again with "skip invalid rows", the rows whose tag already exists are skipped, so nothing is
  made twice, even from a copy re-exported with other case or stray spaces.
- **Every move is a tool's.** No record write, board drag or import moves an item or a fault
  ([states](/reference/behaviours/#states)); only the pack's tools do, and the host makes sure of it.
  Taking an item out of service needs why; the time it went out is set with it. Putting it back
  clears both, and so does retiring, which needs why, kept in the notes, and unlists the item for
  members.
- **What the floor trusts is the tools'.** Why an item is out, and a fault's severity and words,
  are written only by the pack's tools; a manager corrects them with `correctOutReason` and
  `correctFault`. No fault is reported on a retired item.
- **The Trash follows the moves.** An item out of service, an item with an open fault and an open
  fault are put in the Trash only by a manager in person; an item in service with no open fault,
  or a closed fault, by any member; never by the assistant or an MCP client.
- **The sticker stays put.** An item's tag is given when it is added (by hand or by the import)
  and changed afterwards only by a manager, with `correctTag`, while it is in service; a fault's
  item never changes. No retag or re-point lets a new item take the sticker of a machine that must
  not be used, or moves a safety risk off it.
- **A report is made once.** The same report again by the same person on the same item while it
  is open, or a retry with the same `requestId` on the same item, finds the fault already made. A
  `requestId` used again for a different report on that item is refused, and nothing is taken out.
  A closed fault's report is never corrected.
- **Who may do what.** Every staff member holds `equipment:report`: the register, one item,
  reporting a fault and taking an item out of service. An admin grants it to a coach or a cleaner
  on a pack role, who then reaches those and nothing else of the pack. `equipment:manage` is
  restricted: admins, and whoever an admin grants it to, put items back in service, retire them
  and triage faults.
- **What an AI may do.** The assistant and MCP clients read the register and items, and report a
  fault with `reportFaultOnly`. A report with a take-out, a take-out, retiring, triage and
  corrections they ask for wait for a person to approve, whatever the approval preset. Putting an
  item back in service is a person's own act: it is refused to them.
- **Costs** (what an item cost to buy) are read by every staff member.
- **What members see.** An item is listed for members or not (not listed by default). Every
  signed-in member reads the listed items' name, category, location, state and since when it is out
  of service, and nothing else: no cost, supplier, tag, notes, keeper, why it is out or who
  reported what. The Out of order list is the listed items out of service (`my.list` of
  `equipment.item` with `state` out of service). Once an item is added, only a manager lists or
  unlists it (`setListed`), so nobody hides a machine that must not be used from members;
  retiring unlists it.
- **A member's report.** A signed-in member reports a problem on a listed item with
  `reportFaultAsMember` (what is wrong, how bad): the host records them as the reporter, and an
  item that is not listed, retired or not there is not found. Nothing is taken out of use by it; the
  item's keeper, or the admins when it has none, is told at once, and a person decides. A member
  has one open report per item: reporting it again while staff have not closed the first answers
  with that one. Once made, nothing of it is theirs to change. My reports is their own faults
  (`my.list` of `equipment.fault`): the item, what they said, how bad, its state and when.

**In the admin's menu** the pack names no section of its own (ADR 1000): its lists, Equipment and
Faults, suggest the place `equipment`. Where they sit is the client's preset's (the gym's Equipment), each place a few tabs over the routes that exist; with no preset, the menu has one place per suggested key. Its settings and set-up lists are edited in Settings → Your business, under the same place.

## Main flows

1. **Build the register.** A manager adds items, or imports them from a spreadsheet, each with its
   tag, supplier, cost and warranty date.
2. **Report a fault.** A staff member calls `reportFaultOnly` with the item, what is wrong and how
   bad. Seeing something unsafe, they call `reportFault` with `takeOut` and why, and the item is out
   of service in the same call. The answer says whether it was taken out (and why not, if not) and
   whether the item is under warranty.
3. **Take an item out.** `takeOut`, or the item page's "Take out of service" button, with why.
4. **Triage.** A manager acknowledges the fault with `triage`, then closes it as fixed, not a fault
   or a duplicate, with why.
5. **Put it back.** Once it is safe, a manager calls `putBack`, or presses "Put back in service".
6. **Retire it.** A manager calls `retire` with why (worn out, replaced, sold, lost).
7. **A member reports a problem.** From the app or the website, a signed-in member picks a listed
   machine and calls `reportFaultAsMember`; the keeper or the admins are told; the member follows
   it in My reports while a manager triages it.
8. **Read the register.** `register` lists items with their location, state, keeper, supplier,
   warranty and open faults, out-of-service items and safety risks first, narrowed by state,
   category, location or a search; `item` shows one item with its faults
   newest first.

## What is built

Items and faults, the tag's uniqueness, the states and their tools, the two permissions, the
item's Faults tab, and the tools `register`, `item`, `reportFault`, `reportFaultOnly`, `takeOut`,
`putBack`, `retire`, `triage`, `correctFault`, `correctOutReason`, `correctTag` and `setListed`;
for members, `reportFaultAsMember`, the listed items' read and their own reports, and the notice
of a member's report.

Version 0.2.0 (2026-12-11) made an item's free-text **Place** its **Location**, a pick-or-add list,
since the menu's sections are called places. It changes what the tools take and give: `register`
takes `location` (an option's value, matched exactly) where it took `place` (any part of the
text), and `register` and `item` answer `location` where they answered `place`; members read
`location` in place of `place`. A text field does not become a list in place, so `location` is a
new field and `place` is kept, out of every form and page, until each business's places are
copied: the Gym product's setup runs `fieldOptions.carry` once (each place one location, its spaces
trimmed and its case not counted; an item that already has a location keeps it). `place` is
removed in a later version.

Not in the code yet: service plans, maintenance, inspections and their checklists; the item's
keeper triaging its faults; the notices of staff reports, overdue maintenance and warranties, the
Task per maintenance, the dashboard and views; the blocks and screens (Report a problem, Out of
order, the My reports section).


## Reference

Generated from the code:

- [Data model](/packs/equipment/data-model/)
- [Operations and tools](/packs/equipment/tools/)
- [Permissions and roles](/packs/equipment/permissions/)
- [Screens](/packs/equipment/screens/)
- [Messages](/packs/equipment/messages/)
- [Settings](/packs/equipment/settings/)
- [Decisions](/packs/equipment/decisions/)

The specification is stage 59's, [59-equipment.md](https://github.com/timoconnellaus/composable-os/blob/main/docs/stages/59-equipment.md).

This page is [equipment/docs/overview.md](https://github.com/timoconnellaus/composable-os/blob/main/packs/equipment/docs/overview.md), written by hand beside the code.
