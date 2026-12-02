// The Shop pack's words (stage 86 Part H): what its screens, blocks, mail and refusals say to a
// person. A screen reads them with `useMessages("shop")`, a block through the pack's `client/`,
// the host's mail through the translator with the product's glossary. Glossary terms are written
// `{term:person}`, never spelled out (`scripts/check-glossary.mjs`).
import { defineMessages } from "@composable-os/sdk";

export default defineMessages({
  "pack.label": "Shop",

  // Orders to send (the staff's queue, stage 86 step 2).
  "orders.title": "Orders to send",
  "orders.count": "{count, plural, one {# order to send} other {# orders to send}}",
  "orders.oldest":
    "{days, plural, =0 {All came in today} one {The oldest has waited 1 day} other {The oldest has waited # days}}",
  "orders.empty.title": "Nothing to send",
  "orders.empty.help":
    "An order shows here as soon as it is paid, ready to pack and then post or hand over.",
  "orders.loading": "Loading the orders to send",
  "orders.error": "We could not load the orders.",
  "orders.retry": "Try again",
  // A group's heading with how many are in it: "To pack · 2".
  "orders.group.count": "{group} · {count}",
  "orders.group.pack": "To pack",
  "orders.group.packed": "Packed",
  "orders.group.ready": "Waiting to be collected",
  "orders.guest": "A guest",
  "orders.line": "{quantity, plural, one {{name}} other {# × {name}}}",
  "orders.noLines": "Open the order to see what is in it",
  "orders.kind.post": "Post",
  "orders.kind.collect": "Collect",
  "orders.kind.collectAt": "Collect at {place}",
  "orders.waited": "{days, plural, =0 {today} one {1 day} other {# days}}",
  "orders.pictures": "{count, plural, one {# picture} other {# pictures}}",
  "orders.act.pack": "Mark packed",
  "orders.act.send": "Mark sent",
  "orders.act.ready": "Ready to collect",
  "orders.act.collected": "Collected",
  "orders.act.sendWith": "With courier and tracking…",
  "orders.act.moreSend": "More ways to mark sent",
  "orders.done.pack": "{buyer}'s order is packed",
  "orders.done.send": "{buyer}'s order is marked sent",
  "orders.done.ready": "{buyer}'s order is ready to collect",
  "orders.done.collected": "{buyer}'s order is collected",
  "orders.undone": "{buyer}'s order is as it was",
  "orders.undo": "Undo",
  "orders.pending.send": "Sending in {seconds}s",
  "orders.pending.ready": "Ready in {seconds}s",
  "orders.pending.collected": "Collected in {seconds}s",
  "orders.refused.changed":
    "Someone else changed this order: it is now {state, select, to_pack {to pack} packed {packed} sent {sent} ready {ready to collect} collected {collected} void {cancelled} other {changed}}.",
  "orders.refused.failed": "That did not work. Try again.",
  "orders.sheet.close": "Close",
  "orders.sheet.expand": "Show the whole order",
  "orders.sheet.collapse": "Show less",
  "orders.sheet.section": "Order",
  "orders.sheet.courier": "Courier",
  "orders.sheet.courierHelp": "Who carries it, as the buyer will read it.",
  "orders.sheet.tracking": "Tracking number",
  "orders.sheet.buyer": "Buyer",
  "orders.sheet.delivery": "How it gets there",
  "orders.sheet.paid": "Paid",
  "orders.sheet.items": "To pack",
  "orders.sheet.quantity": "× {quantity}",
});
