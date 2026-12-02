// The Daily checklists pack's words (stage 86 Part H): what its screens, blocks, mail and refusals say to a
// person. A screen reads them with `useMessages("dailychecks")`, a block through the pack's `client/`,
// the host's mail through the translator with the product's glossary. Glossary terms are written
// `{term:person}`, never spelled out (`scripts/check-glossary.mjs`).
import { defineMessages } from "@composable-os/sdk";

export default defineMessages({
  "pack.label": "Daily checklists",

  // Today's checklists (the `dailychecks-today` block).
  "today.label": "Today's checklists",
  "today.loading": "Loading today's checklists…",
  "today.empty.title": "Nothing is due for you today",
  "today.empty.help": "A checklist shows here on the days it is due.",
  "today.gone.title": "This checklist is not due today",
  "today.gone.help": "Close this and look at today's list again.",
  "today.count": "{done} of {total} done",
  "today.due": "due by {time}",
  "today.pastDue": "Past due",
  "today.opensLater": "Not open yet",
  "today.finished": "Finished at {time} by {name}",
  "today.finishedLate": "Finished at {time} by {name}, after it was due",
  "today.missed": "Missed",
  "today.closedWhy": "Why: {why}",
  "today.steps": "Steps of {name}",
  "today.finish": "Finish",
  "today.finishLabel": "Finish {name} with the optional steps left",
  "today.finishHelp": "The last tick finishes it. A finished checklist does not change.",
  "today.said.finished": "Finished.",

  "step.tick": "Tick {step} done",
  "step.untick": "Clear the tick of {step}",
  "step.by": "{name}, {time}",
  "step.notDone": "Not done",
  "step.notDoneWhy": "Not done: {why}",
  "step.note": "Note: {note}",
  "step.withheld": "Note kept private",
  "step.optional": "Optional",
  "step.missed": "Missed",
  "step.markNotDone": "Not done",
  "step.markNotDoneLabel": "Mark {step} not done",
  "step.clear": "Clear",
  "step.why.label": "Why it was not done",
  "step.note.label": "A note is needed to tick this done",
  "step.save": "Save",
  "step.saveLabel": "Save {step} as not done",
  "step.saveNoteLabel": "Tick {step} done with this note",
  "step.cancel": "Cancel",

  "refusal.checklist_window": "This checklist is not open now.",
  "refusal.checklist_closed": "This checklist is finished. It does not change now.",
  "refusal.checklist_not_your_tick":
    "Someone else ticked this. Whoever manages checklists can change it.",
  "refusal.checklist_nothing_to_clear": "There is no tick to clear.",
  "refusal.checklist_too_many_ticks": "This step has been changed too many times today.",
  "refusal.checklist_note_needed": "This step needs a note to be ticked done.",
  "refusal.checklist_why": "Say why it was not done.",
  "refusal.checklist_incomplete": "Some steps still need a tick before it can be finished.",
  "refusal.checklists_manage": "Only whoever manages checklists can do that.",
  "refusal.human_only": "Only someone on the staff can tick a checklist.",
  "refusal.forbidden": "You can't do that. Ask whoever manages checklists.",
  "refusal.not_found": "That checklist is not there for you. Refresh the page.",
  "refusal.invalid": "Something entered is not right.",
  "refusal.network":
    "We could not reach the business just now. Check your connection and try again.",
  "refusal.other": "That did not work. Try again.",
});
