// The host's own words (stage 86 Part H): what core's errors, routine mail and notifications say
// to a person. The host renders mail and notifications with the client's product glossary
// (`currentProduct()?.glossary`), server side; the app shows an error's key in these words.
// Glossary terms are written `{term:person}`, never spelled out (`scripts/check-glossary.mjs`).
import { defineMessages } from "@composable-os/sdk/messages";

export default defineMessages({
  // Errors (packages/core/src/errors.ts and the pipeline): an operation's error carries one of
  // these keys beside its English `message`, and a screen shows these words.
  "errors.notFound": "That was not found. It may have been deleted.",
  "errors.invalidInput": "Some of what was entered is not right. Check it and try again.",
  "errors.forbidden": "You don't have permission to do that.",
  "errors.stockOpeningExists": "This already has its opening stock. Correct it with an adjustment.",
  "errors.stockMovementFixed": "A stock movement is never changed or removed.",
  "errors.conversationChanged": "The conversation changed since you read it. Read it again.",
  // Routine email's notices to the admins (src/routine-mail/).
  "routineMail.available.title": "Routine email for {label} is available, and off",
  "routineMail.available.body":
    "{label} can send its fixed emails to {term:people} (confirmations, changes, cancellations, reminders) without approval once a human admin turns it on in Settings → Routine email. Until then each one waits for approval, as before.",
  "routineMail.receiptCap.title": "Receipts reached today's limit",
  "routineMail.receiptCap.body":
    "{count} receipts went out in the last day, so the rest are not sent (Settings → Routine email sets the limit). If this is not a busy day, it may be spam.",
  "routineMail.orgCap.title": "Routine email reached today's limit",
  "routineMail.orgCap.body":
    "{count} routine emails went out in the last day. The rest wait in Approvals until they are approved (Settings → Routine email sets the limit).",
  "routineMail.textLimit.title": "Texts reached this month's limit",
  "routineMail.textLimit.body":
    "This month's texts have reached the limit set in Settings → Routine email. Texts stop until the month turns or the limit is raised; emails carry on.",
  "routineMail.text80.title": "Texts are at 80% of this month's limit",
  "routineMail.text80.body":
    "This month's texts have used 80% of the limit set in Settings → Routine email. At the limit, texts stop until the month turns; emails carry on.",

  // Notifications (src/notifications/): each type's name in a person's settings and digest.
  "notifications.type.automation.message": "Automation messages",
  "notifications.type.automation.paused": "Automation paused",
  "notifications.type.automation.failed": "Automation run failed",
  "notifications.type.approval.pending": "Approvals waiting",
  "notifications.type.approval.decided": "Approval decisions",
  "notifications.type.system.message": "Messages",
  "notifications.type.digest": "Daily digest",
  "notifications.type.inbox.assigned": "Conversations given to you",
  "notifications.type.inbox.reply": "Replies on your conversations",
  "notifications.type.inbox.mention": "Mentions in notes",
  "notifications.type.inbox.due": "Replies due",
  "notifications.reminder.title": "Reminder: {title}",
  "notifications.reminder.body": "Still waiting for your approval after {minutes} minutes.",
  "notifications.openIn": "Open in {product}: {url}",
});
