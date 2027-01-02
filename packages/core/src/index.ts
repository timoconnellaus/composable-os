// @composable-os/core: the operations registry and everything an operation needs. See README.md.

export {
  DOCUMENT_EVENTS_PER_RUN,
  type QueueDocumentsInput,
  type QueueDocumentsResult,
  queueDocuments,
} from "./accounting/documents.ts";
export {
  type DepRef,
  type MapRef,
  postReference,
  type QueuePostInput,
  queuePost,
  queuePostStatement,
  SENDABLE_KINDS,
} from "./accounting/outbox.ts";
export {
  APPLIED_LOOKUP_MINUTES,
  accountingDue,
  accountingRefusal,
  CALL_DEADLINE_MS,
  DAILY_HOUR,
  DAYS_PER_RUN,
  type DayBuilder,
  LOOKUPS_PER_RUN,
  MAX_UNKNOWNS,
  PAUSE_TRIES,
  RETRY_MINUTES,
  RETRY_NOTICE_TRIES,
  type RunnerDeps,
  type RunResult,
  runAccounting,
  runAccountingDue,
  SENDS_PER_RUN,
  STALE_MS,
  UNCERTAIN_LOOKUP_MINUTES,
} from "./accounting/runner.ts";
export {
  ACCOUNTING_MAP_KINDS,
  type AccountingSettings,
  accountingVendors,
  loadAccountingSettings,
  loadMapping,
} from "./accounting/settings.ts";
export * from "./addresses/lookup.ts";
export * from "./adjudicator/agreement.ts";
export * from "./adjudicator/review.ts";
export * from "./adjudicator/reviewers.ts";
export * from "./adjudicator/run.ts";
export * from "./ages/index.ts";
export { askAbout, sendAgreementAskMail } from "./agreements/ask.ts";
export {
  type AgreementDocument,
  type CopyRun,
  copyKey,
  scrubErasedCopies,
  sendAgreementCopies,
} from "./agreements/copy.ts";
export { CODE_MS, IDLE_MS, TOTAL_MS } from "./agreements/desk.ts";
export {
  AGREEMENT_FOR,
  AGREEMENT_HOW,
  AGREEMENT_WHO,
  agreementPoints,
  versionHash,
} from "./agreements/documents.ts";
export { hostMailWaiting } from "./agreements/host-mail.ts";
export { runAgreementRetention } from "./agreements/retention.ts";
export { runAgreementsDue } from "./agreements/schedule.ts";
export { sendWaiverMail } from "./agreements/waiver-mail.ts";
export * from "./ai/cache-review.ts";
export * from "./ai/embedding.ts";
export * from "./ai/hybrid.ts";
export * from "./ai/redact.ts";
export * from "./ai/summaries.ts";
export * from "./ai/switch.ts";
export * from "./ai/usage.ts";
export * from "./ai/vectors.ts";
export * from "./allowance/index.ts";
export {
  assertSpenderDeletable,
  type SpenderOutcome,
  spenderWrite,
  storedTerms,
} from "./allowance/records.ts";
export * from "./approvals/describe.ts";
export { DRY_RUN_RUNTIMES, type DryRunRuntime } from "./approvals/dry-run.ts";
export * from "./approvals/high-risk.ts";
export { DEFAULT_APPROVAL_EXPIRY_DAYS, runSessionKey } from "./approvals/queue.ts";
export { isSimulatedRead } from "./approvals/simulation.ts";
export { loadPhraseThreshold, PHRASE_THRESHOLD_SETTING } from "./approvals/steps.ts";
export * from "./assignment/index.ts";
export * from "./assistant/agent-jobs.ts";
export * from "./assistant/agent-profiles.ts";
export * from "./assistant/events.ts";
export * from "./assistant/fake.ts";
export * from "./assistant/grants.ts";
export * from "./assistant/history.ts";
export * from "./assistant/loop.ts";
export * from "./assistant/memory.ts";
export * from "./assistant/message-store.ts";
export * from "./assistant/orchestrator.ts";
export * from "./assistant/producers.ts";
export * from "./assistant/prompt.ts";
export * from "./assistant/routine-backtest.ts";
export * from "./assistant/routines.ts";
export * from "./assistant/scrub.ts";
export * from "./assistant/skills.ts";
export * from "./assistant/threads.ts";
export * from "./audiences.ts";
export * from "./automations/bindings.ts";
export * from "./automations/cron.ts";
export * from "./automations/events.ts";
export * from "./automations/integration-source.ts";
export * from "./automations/moments.ts";
export * from "./automations/records.ts";
export * from "./automations/registry.ts";
export * from "./automations/sample.ts";
export * from "./automations/schemas.ts";
export * from "./automations/simulate.ts";
export * from "./automations/sources.ts";
export * from "./automations/summary.ts";
export * from "./automations/types.ts";
export * from "./bring/index.ts";
export * from "./build/copy.ts";
export * from "./build/draft.ts";
export * from "./build/extension.ts";
export * from "./build/fake.ts";
export * from "./build/monthly-limit.ts";
export * from "./build/preview.ts";
export * from "./build/reverse.ts";
export * from "./build/tools.ts";
export * from "./caller-address.ts";
export * from "./campaigns/index.ts";
export * from "./capacity/claimants.ts";
export * from "./capacity/holds.ts";
export * from "./capacity/index.ts";
export * from "./capacity/records.ts";
export {
  checkCarriedClock,
  onTestEnvironment,
  setDeployedTestEnvironment,
} from "./carried-clock.ts";
export * from "./client-scope.ts";
export * from "./code-mode-lease.ts";
// Consent to be contacted (stage 30 step 5, ADR 0675): the seam Journeys, the inbox and Reviews use.
export * from "./contact/index.ts";
export {
  CONTENT_CACHE_SECONDS,
  type ContentCacheStore,
  contentCacheStore,
  setContentCacheStore,
} from "./content/cache.ts";
export { type PublishDueOptions, runPublishDue, runReindexDue } from "./content/schedule.ts";
// A customer's private calendar feed (stage 62 step 1, ADR 0890), and what both feeds share.
export {
  CUSTOMER_FEED_PATH_PREFIX,
  type CustomerFeedEvent,
  customerFeedEvents,
  customerFeedPath,
  readCustomerFeed,
} from "./customers/calendar-feed.ts";
export * from "./customers/index.ts";
export { BASE_PORTAL_SECTIONS, type PortalSection } from "./customers/portal.ts";
export * from "./dashboards/cache.ts";
export * from "./dashboards/click-through.ts";
export * from "./dashboards/describe.ts";
export * from "./dashboards/overview.ts";
export * from "./dashboards/params.ts";
export * from "./dashboards/run.ts";
export * from "./dashboards/spec.ts";
export {
  DEVICE_USES,
  type DeskHost,
  type DeskRequest,
  type DeviceUse,
  GRACE_MS,
  LAPSE_MS,
  ROTATE_MS,
} from "./devices/devices.ts";
export * from "./diff.ts";
export * from "./discounts/index.ts";
export { purgeDoorEvents, remindDoorCodes } from "./door/code.ts";
export { runDoorsDue } from "./door/due.ts";
export { runDuplicateCron } from "./duplicates/cron.ts";
export * from "./duplicates/normalise.ts";
export * from "./duplicates/rules.ts";
export {
  DUPLICATE_SCAN_KEY,
  loadScanState,
  nightlyDue,
  runScan,
  type ScanState,
  scanPending,
} from "./duplicates/scan.ts";
export * from "./entitlements.ts";
export * from "./errors.ts";
export * from "./extensions/host.ts";
export * from "./extensions/install.ts";
export * from "./extensions/naming.ts";
export * from "./extensions/product-setup.ts";
export * from "./extensions/proposal.ts";
export * from "./extensions/reconciler.ts";
export * from "./extensions/schema.ts";
export * from "./extensions/seed.ts";
export * from "./extensions/shipped.ts";
export * from "./extensions/tools.ts";
export { sendFamilyMail } from "./family/mail.ts";
export { runFamilySweep } from "./family/sweep.ts";
export { reportTooYoungToSignIn } from "./family/too-young.ts";
export { FEED_MAX_EVENTS, feedWindow, newFeedToken } from "./feeds/token.ts";
export * from "./fields/field-types.ts";
export * from "./fields/index.ts";
export * from "./fields/places.ts";
export * from "./filter.ts";
export { PAYOUT_CALLS_PER_RUN } from "./finance/payout-sync.ts";
export * from "./follow-ups/index.ts";
export * from "./gate.ts";
export * from "./guesses.ts";
export { sendGuestMail } from "./guests/mail.ts";
export { sendHealthMail } from "./health/mail.ts";
export { runHealthRetention, runHealthSweep } from "./health/sweep.ts";
export * from "./http/index.ts";
export * from "./ids.ts";
// The shared inbox's writers (stage 36, ADR 0740): the host's own code writes conversations and
// their messages (the inbound hook, chat, the fake provider's development route).
export {
  type InboundEmail,
  type InboundEmailResult,
  REOPEN_WINDOW_DAYS,
  receiveInboundEmail,
  type SenderCheck,
} from "./inbox/email-in.ts";
export {
  type OutgoingReply,
  prepareReply,
  type ReplyInput,
  type SendReply,
  sendReply,
} from "./inbox/email-out.ts";
export { messageStatements, newConversationStatement } from "./inbox/index.ts";
export * from "./intake/links.ts";
export * from "./intake/runtime.ts";
export * from "./integrations/catalogue.ts";
export * from "./integrations/consent.ts";
export * from "./integrations/events.ts";
export * from "./integrations/outbound.ts";
export * from "./integrations/outbound-check.ts";
export * from "./integrations/outcome.ts";
export * from "./integrations/runtime.ts";
export * from "./integrations/sends.ts";
export * from "./invites.ts";
export { eventStatement, INVOICE_EVENTS } from "./invoices/events.ts";
export { INVOICE_LINE_OBJECT } from "./invoices/issue.ts";
export { formatNumber, numberStatements, SERIES } from "./invoices/numbering.ts";
export { runQuotesDue } from "./invoices/schedule.ts";
export { DEFAULT_INVOICE_SETTINGS, loadInvoiceSettings } from "./invoices/settings.ts";
export {
  depositShares,
  documentTotals,
  lineAmounts,
  mulDivHalfUp,
  unitPriceFromRecord,
} from "./invoices/tax.ts";
export * from "./invoke.ts";
export * from "./journeys/birthday.ts";
export * from "./journeys/signals.ts";
export * from "./judge/calibrated.ts";
export * from "./judge/index.ts";
export * from "./judge/load.ts";
export * from "./judge/questions/adjudicator-policy.ts";
export * from "./judge/questions/approval-intent.ts";
export * from "./judge/questions/authoring-intent.ts";
export * from "./judge/questions/grant-least-privilege.ts";
export * from "./judge/questions/memory-condition.ts";
export * from "./judge/questions/memory-write.ts";
export * from "./judge/questions/orchestrator-suggest.ts";
export * from "./judge/questions/outbound-message.ts";
export * from "./judge/questions/summary-statements.ts";
export * from "./judge/questions/sync-job-change.ts";
export * from "./judge/questions/widget-shape.ts";
export * from "./judge/sentences.ts";
export * from "./judge/usage.ts";
export * from "./list.ts";
// Live updates (stage 83, ADR 1030): topics, tickets and who still stands.
export * from "./live/index.ts";
export * from "./log.ts";
export * from "./mcp-oauth-store.ts";
export * from "./models.ts";
export * from "./needs/index.ts";
export { runNoticesDue } from "./notices/send.ts";
export * from "./notifications/channels.ts";
export * from "./notifications/delivery.ts";
export * from "./notifications/digest.ts";
export * from "./notifications/digest-content.ts";
export * from "./notifications/ledger.ts";
export * from "./notifications/preferences.ts";
export * from "./notifications/purge.ts";
export * from "./notifications/push.ts";
export * from "./notifications/routes.ts";
export * from "./notifications/send.ts";
export * from "./notifications/types.ts";
export { HOLIDAY_REGIONS, holidaysOf } from "./opening/holidays.ts";
export * from "./operation.ts";
export * from "./operations/a2ui.ts";
export { runAckDue } from "./operations/ack.ts";
export * from "./operations/activity.ts";
export * from "./operations/adjudicator.ts";
export * from "./operations/affiliation.ts";
export * from "./operations/ai.ts";
export * from "./operations/approval.ts";
export * from "./operations/assignment.ts";
export * from "./operations/assistant.ts";
export * from "./operations/audit.ts";
export * from "./operations/automation.ts";
export * from "./operations/build-usage.ts";
export {
  type KeepsDueOptions,
  type KeepsDueResult,
  runKeepsDue,
} from "./operations/capacity-keeps.ts";
export { runChecklistDue } from "./operations/checklist.ts";
export * from "./operations/code.ts";
export * from "./operations/connected-app.ts";
export * from "./operations/content.ts";
export * from "./operations/count.ts";
export * from "./operations/customer.ts";
export * from "./operations/dashboard.ts";
export * from "./operations/duplicate.ts";
export * from "./operations/export.ts";
export * from "./operations/extension.ts";
export * from "./operations/extension-authoring.ts";
export * from "./operations/extension-ui.ts";
export * from "./operations/field-options.ts";
export * from "./operations/file.ts";
export { runPayoutsDue } from "./operations/finance.ts";
export { type GuestsDueOptions, runGuestsDue } from "./operations/guests.ts";
export * from "./operations/import.ts";
export { coreOperations } from "./operations/index.ts";
export * from "./operations/integration.ts";
export * from "./operations/judge.ts";
export { runLendsDue } from "./operations/lends.ts";
export * from "./operations/me.ts";
export * from "./operations/me-attention.ts";
export * from "./operations/me-portal.ts";
export * from "./operations/media.ts";
export * from "./operations/media-video.ts";
export * from "./operations/memory.ts";
export { type MissesDueOptions, runMissesDue } from "./operations/misses.ts";
export * from "./operations/my.ts";
export * from "./operations/notification.ts";
export * from "./operations/notification-delivery.ts";
export * from "./operations/organisation.ts";
export * from "./operations/person.ts";
export * from "./operations/photo.ts";
export type { MyPlaces } from "./operations/places.ts";
export * from "./operations/plan.ts";
export * from "./operations/policy.ts";
export * from "./operations/query.ts";
export * from "./operations/record.ts";
export * from "./operations/record-import.ts";
export * from "./operations/record-versions.ts";
export { type RecurringDueOptions, runRecurringDue } from "./operations/recurring.ts";
export {
  type RepeatsDueOptions,
  type RepeatsDueResult,
  runRepeatsDue,
} from "./operations/repeats.ts";
export * from "./operations/retention.ts";
export * from "./operations/routine.ts";
export * from "./operations/screen-versions.ts";
export { personMayCall, setBuiltScreens } from "./operations/screens.ts";
export * from "./operations/search.ts";
export { COMMON_CURRENCIES, MAX_LOGO_LENGTH } from "./operations/settings.ts";
export * from "./operations/setup.ts";
export { runStaffingDue } from "./operations/staffing.ts";
export * from "./operations/subscription.ts";
export * from "./operations/subscription-pausing.ts";
export * from "./operations/suggestions.ts";
export * from "./operations/summary.ts";
export * from "./operations/support.ts";
export * from "./operations/task.ts";
export {
  runTimedMovesDue,
  TIMED_MOVE_LOOKBACK_DAYS,
  type TimedMovesDueOptions,
  type TimedMovesDueResult,
  timedMovesDue,
} from "./operations/timed-moves.ts";
export * from "./operations/trash.ts";
export * from "./operations/update.ts";
export * from "./operations/user.ts";
export * from "./operations/view.ts";
export * from "./operations/voice.ts";
export {
  runWaitlistDue,
  type WaitlistDueOptions,
  type WaitlistDueResult,
} from "./operations/waitlist.ts";
export * from "./orders/index.ts";
export { runOutsideListsDue } from "./outside/notices.ts";
export { finishOutsideRemoval } from "./outside/remove.ts";
export { runOwingDue, runOwingHour } from "./owing/sweep.ts";
export {
  holdRoleLooksAfter,
  type LooksAfter,
  type LooksAfterLimit,
  type LooksAfterTeam,
  looksAfterWhere,
} from "./pack-role-looks-after.ts";
export { holdRoleMine, type MineLimit, type MineReach, mineWhere } from "./pack-role-mine.ts";
export { holdRoleToday, type TodayLimit, type TodayLimits } from "./pack-role-today.ts";
export {
  changeable,
  holdRoleWrites,
  type WriteReach,
  type WritesLimit,
  writesWhere,
} from "./pack-role-writes.ts";
export * from "./pack-roles.ts";
export {
  type Identified,
  type IdentifyInput,
  identifyPerson,
} from "./people-codes/identify.ts";
export { type PersonCodeKeys, personCodeKeys } from "./people-codes/keys.ts";
export { sendPersonStopMail } from "./person-stops/mail.ts";
export { PHOTO_LINK_TTL_MS, PHOTOS_ROUTE, type PhotoLinks, photoLinks } from "./photos/links.ts";
export {
  type MadePicture,
  type PictureAnswer,
  type PictureMaker,
  setPictureMaker,
} from "./photos/maker.ts";
export {
  MEMBER_FILES_MAX_BYTES,
  MEMBER_FILES_PER_DAY,
  MEMBER_PICTURE_TRIES_PER_DAY,
  purgeMemberFiles,
} from "./photos/store.ts";
export {
  type AnyInvocationContext,
  type BatchOutcome,
  type CommitEvent,
  type DeviceInvocationContext,
  type InBatch,
  type InvocationContext,
  invokeOperation,
  type OutsideInvocationContext,
  operationObject,
  type QueuedEvent,
  readCountHour,
  redactInput,
} from "./pipeline.ts";
export { NEUTRAL_PLACE_ICONS } from "./places.ts";
export * from "./practitioners/accounts.ts";
export * from "./principals.ts";
export {
  BUILD_OFF_MESSAGE,
  currentGlossary,
  currentProduct,
  currentProductTheme,
  inProductWords,
  PRESET_VAR,
  PRODUCT_DEFINITION_VAR,
  PRODUCT_VAR,
  parseBespokeProduct,
  productDefinitionKey,
  productDefinitionOf,
  productHasBuild,
  productIdOf,
  setDeployedProduct,
} from "./product.ts";
export * from "./proof/index.ts";
export * from "./public-limits.ts";
export { runTrashPurge, type TrashPurgeOptions } from "./purge.ts";
export * from "./push/devices.ts";
export * from "./push/send.ts";
export * from "./rate-limit.ts";
export * from "./records/anyway.ts";
export { BATCH_MAX, jsonList, purgeCutoff, restorableUntil } from "./records/common.ts";
export {
  BLOB_MAX_ATTEMPTS,
  drainAllBlobDeletions,
  drainBlobDeletions,
  ERASE_LOG_PREFIX,
  type EraseLogEntry,
} from "./records/erase-log.ts";
export {
  contentDisposition,
  DEFAULT_FILES_CAP_BYTES,
  downloadName,
  FILES_PREFIX,
  prepareRecordFile,
  purgeRecordFiles,
  type RecordFile,
  STAGED_FILE_HOURS,
  stripJpeg,
  stripPng,
  stripWebp,
} from "./records/files.ts";
export { applyTransition, callerMover, type TransitionOptions } from "./records/lifecycle.ts";
export {
  assertLinkTargets,
  LINK_TARGETS,
  type LinkedRecord,
  linkedRecordSchema,
  linkKeys,
  loadLinks,
  loadRecordTitles,
  recordRefSchema,
  uniqueRefs,
} from "./records/links.ts";
export {
  MEDIA_MAX_BYTES,
  MEDIA_PREFIX,
  MEDIA_WIDTHS,
  type MediaStore,
  mediaDimensions,
  servedWidth,
  sniffMediaType,
} from "./records/media.ts";
export { type MoveHook, onRecordMove, type RecordMove } from "./records/move-hooks.ts";
export { type StageRuleDetails, StageRuleError } from "./records/stages.ts";
export {
  resolveStateRequest,
  type StateRef,
  type StateRuleDetails,
  StateRuleError,
} from "./records/states.ts";
export * from "./records/stream.ts";
export * from "./records/stream-fake.ts";
export * from "./records/tags.ts";
export {
  type Mover,
  type Position,
  type TransitionOutcome,
  type TransitionRuleBase,
  TransitionRuleError,
  transitionTimeline,
} from "./records/transitions.ts";
export { assertUnique } from "./records/unique.ts";
export * from "./records/windows.ts";
export * from "./recurring/bookkeeping.ts";
export * from "./recurring/index.ts";
export * from "./registry.ts";
export * from "./relative.ts";
export {
  type OutsideService,
  outsideServices,
  type ResidencyInput,
  STORED_IN,
} from "./residency.ts";
export * from "./retention.ts";
export { sendRewardMail } from "./rewards/mail.ts";
export { type RewardsDueOptions, type RewardsRun, runRewardsDue } from "./rewards/sweep.ts";
export * from "./routine-mail/host-kinds.ts";
export * from "./routine-mail/host-send.ts";
export * from "./routine-mail/index.ts";
export { callerMarks, givenValues, toolRunStanding } from "./routine-mail/marks.ts";
export { mobileInCountries, TEXT_COUNTRY_CODES } from "./routine-mail/numbers.ts";
export * from "./routine-mail/pushes.ts";
export * from "./routine-mail/quiet.ts";
export * from "./routine-mail/reach.ts";
export * from "./routine-mail/texts.ts";
export * from "./screen-versions/store.ts";
export {
  AI_SETTINGS,
  BASE_CURRENCY_SETTING,
  type GeneralSettings,
  loadAiSettings,
  loadApprovalPolicy,
  loadGeneralSettings,
} from "./settings.ts";
// A staff member's private calendar feed (stage 45 step 5, ADR 0628): the route reads it here.
export {
  FEED_DAYS_AHEAD,
  FEED_DAYS_BACK,
  FEED_MAX_SHIFTS,
  FEED_PATH_PREFIX,
  FEED_TOKEN_RE,
  type FeedShift,
  feedPath,
  feedTokenHash,
  readStaffFeed,
} from "./staffing/feed.ts";
export * from "./staffing/index.ts";
export * from "./stock/counted-as.ts";
export * from "./stock/index.ts";
export * from "./stock/low.ts";
export * from "./stock/moves.ts";
export {
  confirmCreditOrders,
  ordersWorkDue,
  sendGiftCards,
} from "./stored-value/mail.ts";
export { GIFT_CARD_LINE } from "./stored-value/pay.ts";
export * from "./subscriptions/index.ts";
export * from "./support.ts";
export * from "./sync/ingest.ts";
export * from "./sync/signals.ts";
export * from "./texts/blanks.ts";
export * from "./texts/history.ts";
export * from "./texts/send.ts";
export * from "./time/local.ts";
export { joinsUnit, needsApprovalInUnit, notInUnit } from "./unit-operations.ts";
export * from "./updates.ts";
export { type PrincipalLike, resolveActingUser, SYSTEM_USER } from "./users.ts";
export * from "./views/spec.ts";
export * from "./visibility/access.ts";
export * from "./visibility/capacity.ts";
export * from "./visibility/index.ts";
export { getVisible, listVisible, type VisibleRecord } from "./visibility/records.ts";
export * from "./visibility/stock.ts";
export { assertVisibleWrites } from "./visibility/writes.ts";
export { sendWarningMail } from "./warnings/mail.ts";
export { runWarningSweep } from "./warnings/sweep.ts";
export * from "./who-can/index.ts";
