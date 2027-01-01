// Every core operation. To add an object's operations: create `<object>.ts` next to this file
// exporting `<object>Operations = [...] as const`, then add one import and one spread line below.
// One line per object so parallel changes merge cleanly.

import { syncOperations } from "../sync/ingest.ts";
import { a2uiOperations } from "./a2ui.ts";
import { accessOperations } from "./access.ts";
import { accessMineOperations } from "./access-mine.ts";
import { accountingOperations } from "./accounting.ts";
import { ackOperations } from "./ack.ts";
import { activityOperations } from "./activity.ts";
import { addressOperations } from "./address.ts";
import { adjudicatorOperations } from "./adjudicator.ts";
import { affiliationOperations } from "./affiliation.ts";
import { agentOperations } from "./agent.ts";
import { agesOperations } from "./ages.ts";
import { agreementOperations } from "./agreement.ts";
import { agreementAcceptanceOperations } from "./agreement-acceptance.ts";
import { agreementAskOperations } from "./agreement-ask.ts";
import { agreementCopyOperations } from "./agreement-copy.ts";
import { agreementDeskOperations } from "./agreement-desk.ts";
import { agreementRecordOperations } from "./agreement-record.ts";
import { agreementRetentionOperations } from "./agreement-retention.ts";
import { aiOperations } from "./ai.ts";
import { aiCacheOperations } from "./ai-cache.ts";
import { allowanceOperations } from "./allowance.ts";
import { approvalOperations } from "./approval.ts";
import { assignmentOperations } from "./assignment.ts";
import { assistantOperations } from "./assistant.ts";
import { auditOperations } from "./audit.ts";
import { automationOperations } from "./automation.ts";
import { automationBindingOperations } from "./automation-binding.ts";
import { bringOperations } from "./bring.ts";
import { buildOperations } from "./build.ts";
import { buildExtensionOperations } from "./build-extension.ts";
import { buildPreviewOperations } from "./build-preview.ts";
import { buildUsageOperations } from "./build-usage.ts";
import { campaignOperations } from "./campaign.ts";
import { capacityOperations } from "./capacity.ts";
import { capacityEntryOperations } from "./capacity-entry.ts";
import { capacityKeepsOperations } from "./capacity-keeps.ts";
import { careOperations } from "./care.ts";
import { carerOperations } from "./carer.ts";
import { chatOperations } from "./chat.ts";
import { checklistOperations } from "./checklist.ts";
import { checklistDayOperations } from "./checklist-days.ts";
import { circleOperations } from "./circle.ts";
import { codeOperations } from "./code.ts";
import { comingOperations } from "./coming.ts";
import { connectedAppOperations } from "./connected-app.ts";
import { contactOperations } from "./contact.ts";
import { contentOperations } from "./content.ts";
import { countOperations } from "./count.ts";
import { creditOperations } from "./credit.ts";
import { customerOperations } from "./customer.ts";
import { customerSettingsOperations } from "./customer-settings.ts";
import { dashboardOperations } from "./dashboard.ts";
import { demoOperations } from "./demo.ts";
import { deviceOperations } from "./device.ts";
import { deviceSessionOperations } from "./device-session.ts";
import { discountOperations } from "./discount.ts";
import { documentLinkOperations } from "./document-link.ts";
import { doorOperations } from "./door.ts";
import { linkedDoorOperations } from "./doors.ts";
import { duplicateOperations } from "./duplicate.ts";
import { eraseRequestOperations } from "./erase-request.ts";
import { erasureOperations } from "./erasure.ts";
import { exportOperations } from "./export.ts";
import { extensionOperations } from "./extension.ts";
import { extensionAuthoringOperations } from "./extension-authoring.ts";
import { extensionUiOperations } from "./extension-ui.ts";
import { familyOperations } from "./family.ts";
import { fieldOptionsOperations } from "./field-options.ts";
import { fileOperations } from "./file.ts";
import { financeOperations } from "./finance.ts";
import { followUpOperations } from "./follow-up.ts";
import { friendOperations } from "./friends.ts";
import { giftCardOperations } from "./gift-card.ts";
import { guestOperations } from "./guests.ts";
import { healthOperations } from "./health.ts";
import { homeLocationOperations } from "./home-location.ts";
import { importOperations } from "./import.ts";
import { importRecordsOperations } from "./import-records.ts";
import { inboxOperations } from "./inbox.ts";
import { inboxSettingsOperations } from "./inbox-settings.ts";
import { intakeOperations } from "./intake.ts";
import { integrationOperations } from "./integration.ts";
import { inviteOperations } from "./invite.ts";
import { invoiceOperations } from "./invoice.ts";
import { invoiceOrderOperations } from "./invoice-orders.ts";
import { journeyOperations } from "./journey.ts";
import { judgeOperations } from "./judge.ts";
import { lendOperations } from "./lends.ts";
import { locationOperations } from "./location.ts";
import { locationPriceOperations } from "./location-prices.ts";
import { locationValueOperations } from "./location-values.ts";
import { meOperations } from "./me.ts";
import { meAttentionOperations } from "./me-attention.ts";
import { meCalendarOperations } from "./me-calendar.ts";
import { meCalendarFeedOperations } from "./me-calendar-feed.ts";
import { meDocumentsOperations } from "./me-documents.ts";
import { meHealthOperations } from "./me-health.ts";
import { meNoticesOperations } from "./me-notices.ts";
import { mePhoneOperations } from "./me-phone.ts";
import { mePortalOperations } from "./me-portal.ts";
import { meWarningsOperations } from "./me-warnings.ts";
import { mediaOperations } from "./media.ts";
import { mediaVideoOperations } from "./media-video.ts";
import { memoryOperations } from "./memory.ts";
import { missesOperations } from "./misses.ts";
import { myOperations } from "./my.ts";
import { myWriteOperations } from "./my-write.ts";
import { needsOperations } from "./needs.ts";
import { noteOperations } from "./note.ts";
import { noteKindOperations } from "./note-kind.ts";
import { noticeOperations } from "./notice.ts";
import { notificationOperations } from "./notification.ts";
import { notificationDeliveryOperations } from "./notification-delivery.ts";
import { openingHoursOperations } from "./opening-hours.ts";
import { orderOperations } from "./order.ts";
import { orderOnPlan, orderPrices } from "./order-prices.ts";
import { organisationOperations } from "./organisation.ts";
import { outsideOperations } from "./outside.ts";
import { owingOperations } from "./owing.ts";
import { partyOperations } from "./party.ts";
import { peopleImportOperations } from "./people-import.ts";
import { personOperations } from "./person.ts";
import { personBasicsOperations } from "./person-basics.ts";
import { personCodeOperations } from "./person-code.ts";
import { personHoldOperations } from "./person-hold.ts";
import { personLinkOperations } from "./person-link.ts";
import { personWithRecordOperations } from "./person-with-record.ts";
import { phoneOperations } from "./phone.ts";
import { photoOperations } from "./photo.ts";
import { placeOperations } from "./places.ts";
import { planOperations } from "./plan.ts";
import { policyOperations } from "./policy.ts";
import { practitionerOperations } from "./practitioner.ts";
import { proofOperations } from "./proof.ts";
import { publicReadOperations } from "./public-read.ts";
import { queryOperations } from "./query.ts";
import { quoteOperations } from "./quote.ts";
import { recordOperations } from "./record.ts";
import { recordBriefOperations } from "./record-brief.ts";
import { recordCertificateOperations } from "./record-certificate.ts";
import { recordContactsOperations } from "./record-contacts.ts";
import { recordImportOperations } from "./record-import.ts";
import { recordVersionOperations } from "./record-versions.ts";
import { recurringOperations } from "./recurring.ts";
import { repeatOperations } from "./repeats.ts";
import { residencyOperations } from "./residency.ts";
import { restrictedOperations } from "./restricted.ts";
import { retentionOperations } from "./retention.ts";
import { rewardOperations } from "./rewards.ts";
import { roomsOperations } from "./rooms.ts";
import { routineOperations } from "./routine.ts";
import { routineMailOperations } from "./routine-mail.ts";
import { savedReplyOperations } from "./saved-reply.ts";
import { screenDeviceOperations } from "./screen.ts";
import { screenVersionOperations } from "./screen-versions.ts";
import { screenOperations } from "./screens.ts";
import { searchOperations } from "./search.ts";
import { settingsOperations } from "./settings.ts";
import { setupOperations } from "./setup.ts";
import { staffingOperations } from "./staffing.ts";
import { staffingCertificateOperations } from "./staffing-certificates.ts";
import { staffingFeedOperations } from "./staffing-feed.ts";
import { staffingFitOperations } from "./staffing-fit.ts";
import { staffingFreeOperations } from "./staffing-free.ts";
import { staffingHoursOperations } from "./staffing-hours.ts";
import { staffingLeaveOperations } from "./staffing-leave.ts";
import { staffingPayOperations } from "./staffing-pay.ts";
import { staffingScreenOperations } from "./staffing-screens.ts";
import { staffingTimeOperations } from "./staffing-time.ts";
import { staffingTimeApproveOperations } from "./staffing-time-approve.ts";
import { stateResolveOperations } from "./state-resolve.ts";
import { stockOperations } from "./stock.ts";
import { subscriptionOperations } from "./subscription.ts";
import { subscriptionOfferOperations } from "./subscription-offer.ts";
import { suggestionOperations } from "./suggestions.ts";
import { summaryOperations } from "./summary.ts";
import { supportOperations } from "./support.ts";
import { tallyOperations } from "./tally.ts";
import { taskOperations } from "./task.ts";
import { textOperations } from "./text.ts";
import { textBlanksOperations } from "./text-blanks.ts";
import { textSavedOperations } from "./text-saved.ts";
import { timedMoveOperations } from "./timed-moves.ts";
import { todayOperations } from "./today.ts";
import { trashOperations } from "./trash.ts";
import { updateOperations } from "./update.ts";
import { userOperations } from "./user.ts";
import { userEmailOperations } from "./user-email.ts";
import { userPlaceOperations } from "./user-places.ts";
import { viewOperations } from "./view.ts";
import { voiceOperations } from "./voice.ts";
import { waitlistOperations } from "./waitlist.ts";
import { waitlistOfferOperations } from "./waitlist-offers.ts";
import { waiverOperations } from "./waivers.ts";
import { warningOperations } from "./warning.ts";
import { warningBackOperations } from "./warning-back.ts";
import { warningGiveOperations } from "./warning-give.ts";
import { whoIsHereOperations } from "./who-is-here.ts";

// biome-ignore format: one spread per line keeps parallel additions conflict-free.
export const coreOperations = [
  ...personOperations,
  ...personWithRecordOperations,
  ...policyOperations,
  ...organisationOperations,
  ...affiliationOperations,
  ...trashOperations,
  ...userOperations,
  ...userPlaceOperations,
  ...inviteOperations,
  ...practitionerOperations,
  ...userEmailOperations,
  ...activityOperations,
  ...taskOperations,
  ...viewOperations,
  ...auditOperations,
  ...searchOperations,
  ...queryOperations,
  ...importOperations,
  ...importRecordsOperations,
  ...inboxOperations,
  ...inboxSettingsOperations,
  ...savedReplyOperations,
  ...textOperations,
  ...textBlanksOperations,
  ...followUpOperations,
  ...campaignOperations,
  ...textSavedOperations,
  ...exportOperations,
  ...recordOperations,
  ...recordVersionOperations,
  ...contentOperations,
  ...ackOperations,
  ...locationOperations,
  ...locationValueOperations,
  ...locationPriceOperations,
  ...homeLocationOperations,
  ...openingHoursOperations,
  ...mediaOperations,
  ...mediaVideoOperations,
  ...recordImportOperations,
  ...peopleImportOperations,
  ...extensionOperations,
  ...extensionAuthoringOperations,
  ...codeOperations,
  ...approvalOperations,
  ...connectedAppOperations,
  ...retentionOperations,
  ...countOperations,
  ...integrationOperations,
  ...syncOperations,
  ...suggestionOperations,
  ...settingsOperations,
  ...dashboardOperations,
  ...extensionUiOperations,
  ...updateOperations,
  ...setupOperations,
  ...demoOperations,
  ...buildOperations,
  ...buildPreviewOperations,
  ...buildExtensionOperations,
  ...aiOperations,
  ...buildUsageOperations,
  ...adjudicatorOperations,
  ...agentOperations,
  ...summaryOperations,
  ...automationOperations,
  ...automationBindingOperations,
  ...myWriteOperations,
  ...chatOperations,
  ...circleOperations,
  ...tallyOperations,
  ...restrictedOperations,
  ...publicReadOperations,
  ...accessOperations,
  ...intakeOperations,
  ...stateResolveOperations,
  ...timedMoveOperations,
  ...missesOperations,
  ...notificationOperations,
  ...notificationDeliveryOperations,
  ...assistantOperations,
  ...voiceOperations,
  ...a2uiOperations,
  ...memoryOperations,
  ...routineOperations,
  ...aiCacheOperations,
  ...planOperations,
  ...supportOperations,
  ...erasureOperations,
  ...eraseRequestOperations,
  ...judgeOperations,
  ...duplicateOperations,
  ...assignmentOperations,
  ...fieldOptionsOperations,
  ...customerSettingsOperations,
  ...routineMailOperations,
  ...deviceOperations,
  ...screenDeviceOperations,
  ...deviceSessionOperations,
  ...customerOperations,
  ...meOperations,
  ...mePhoneOperations,
  ...phoneOperations,
  ...contactOperations,
  ...meAttentionOperations,
  ...meDocumentsOperations,
  ...mePortalOperations,
  ...agesOperations,
  ...needsOperations,
  ...recordCertificateOperations,
  ...personLinkOperations,
  ...familyOperations,
  ...whoIsHereOperations,
  ...waiverOperations,
  ...guestOperations,
  ...rewardOperations,
  ...friendOperations,
  ...careOperations,
  ...owingOperations,
  ...noticeOperations,
  ...meNoticesOperations,
  ...personHoldOperations,
  ...warningOperations,
  ...warningGiveOperations,
  ...warningBackOperations,
  ...meWarningsOperations,
  ...healthOperations,
  ...meHealthOperations,
  ...proofOperations,
  ...doorOperations,
  ...linkedDoorOperations,
  ...noteOperations,
  ...partyOperations,
  ...noteKindOperations,
  ...fileOperations,
  ...photoOperations,
  ...carerOperations,
  ...comingOperations,
  ...personCodeOperations,
  ...orderOperations,
  ...creditOperations,
  ...giftCardOperations,
  ...discountOperations,
  orderPrices,
  orderOnPlan,
  ...addressOperations,
  ...subscriptionOperations,
  ...subscriptionOfferOperations,
  ...myOperations,
  ...capacityOperations,
  ...capacityKeepsOperations,
  ...capacityEntryOperations,
  ...stockOperations,
  ...recurringOperations,
  ...residencyOperations,
  ...staffingOperations,
  ...roomsOperations,
  ...staffingFeedOperations,
  ...meCalendarOperations,
  ...meCalendarFeedOperations,
  ...staffingHoursOperations,
  ...staffingFitOperations,
  ...staffingCertificateOperations,
  ...staffingFreeOperations,
  ...staffingLeaveOperations,
  ...staffingPayOperations,
  ...staffingTimeOperations,
  ...staffingTimeApproveOperations,
  ...staffingScreenOperations,
  ...screenOperations,
  ...placeOperations,
  ...personBasicsOperations,
  ...recordBriefOperations,
  ...recordContactsOperations,
  ...accessMineOperations,
  ...screenVersionOperations,
  ...todayOperations,
  ...checklistOperations,
  ...checklistDayOperations,
  ...financeOperations,
  ...outsideOperations,
  ...allowanceOperations,
  ...bringOperations,
  ...lendOperations,
  ...waitlistOperations,
  ...waitlistOfferOperations,
  ...repeatOperations,
  ...agreementOperations,
  ...agreementAcceptanceOperations,
  ...agreementAskOperations,
  ...agreementCopyOperations,
  ...agreementDeskOperations,
  ...agreementRecordOperations,
  ...agreementRetentionOperations,
  ...invoiceOperations,
  ...invoiceOrderOperations,
  ...quoteOperations,
  ...documentLinkOperations,
  ...accountingOperations,
  ...journeyOperations,
] as const;
